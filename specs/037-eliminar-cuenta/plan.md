# Implementation Plan: Eliminación de cuentas

**Branch**: `feature/037-eliminar-cuenta` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/037-eliminar-cuenta/spec.md`

## Summary

Eliminar una cuenta existente desde el menú ⋮ de su tarjeta del panel (patrón 008/020) con **confirmación explícita informada** (AlertDialog con texto estático, sin recuentos ni tecleo del nombre — clarify 2026-12-06) y **borrado físico en cascada, atómico e irreversible**: en una única `db.transaction` del adaptador Drizzle desaparecen la cuenta, todos sus movimientos (todos los meses y años), sus configs (ingreso regular, aportación, ahorro) con sus registros de meses y, en personales, su miembro atribuido — deletes explícitos ordenados, **sin migración ni cambio de dominio** (ninguna FK hacia `accounts` cascada hoy; la semántica de orden vive en el nuevo método de puerto `AccountRepository.deleteCascade(account)`, paridad `retagMovements` 029). El caso de uso `DeleteAccount` (existencia → delegación, sin guardas por FR-004) y la action `deleteAccount` (Zod + `revalidatePath("/", "layout")` en éxito y en «ya eliminada», paridad delete-movement) completan la vía. Los agregados recalculan sin los movimientos **por construcción** (vistas derivadas) y la URL de cuenta eliminada hace 404 por el `notFound()` vigente. La e2e nueva usa una **cuenta sacrificial creada por SQL dentro de la spec** (con teardown idempotente): cero cambios de seed y las 26 specs existentes siguen en verde sin re-anclaje. Excepción consciente al precedente «el histórico siempre se conserva» (008/004) registrada como **ADR 0026** (FR-009).

## Technical Context

**Language/Version**: TypeScript estricto (Node.js LTS), Next.js ^16 App Router, React 19.

**Primary Dependencies**: solo las existentes — Drizzle ORM + libSQL, Zod v4 (frontera), Tailwind + shadcn/ui (`AlertDialog`, `DropdownMenuItem variant="destructive"`, `DropdownMenuSeparator` ya versionados), radix-ui, sonner. **Ninguna dependencia nueva**.

**Storage**: SQLite/Turso vía Drizzle — **sin cambios de esquema, migraciones ni seed** (la cascada son deletes ordenados en una tx; no existe `0010`). Tablas afectadas en runtime: `movements`, `regular_income_months`+`regular_incomes`, `common_contribution_months`+`common_contributions`, `savings_allocation_months`+`savings_allocations`, `accounts`, `members`.

**Testing**: Vitest con `test.projects` (`node`: dominio/aplicación/db/actions; `ui` jsdom: componentes) + Playwright e2e (`workers: 1`, BD determinista `e2e.sqlite`). Matriz de cobertura por nivel en research §9.

**Target Platform**: monolito Next.js (local `npm run dev` + Vercel/Turso); sin estado en filesystem serverless.

**Project Type**: web-app familiar de uso individual (adaptadores inbound: panel existente + server action nueva).

**Performance Goals**: eliminar una cuenta toma < 30 s desde el panel incl. confirmación (SC-001); la cascada es un nº constante de DELETEs por cuenta (≤ 10 sentencias en una tx).

**Constraints**: borrado todo-o-nada (sin estados intermedios, Edge Case «Atomicidad»); irreversibilidad sin papelera; sin guardas de negocio (FR-004, decisión del propietario); panel sin lecturas de datos por tarjeta (texto estático, paridad 012); e2e con aislamiento cuenta/mes sobre BD determinista compartida (FR-008).

**Scale/Scope**: 3 cuentas, un único usuario; una eliminación por envío; blast radius del puerto: ~10 fakes de `AccountRepository` en tests de aplicación (mecánico, garantizado por typecheck — research §7).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principio | Estado pre-diseño | Notas |
|---|---|---|---|
| I | Simplicidad Primero | ✅ PASS | Monolito único, cero dependencias nuevas, sin migraciones. Ficheros nuevos: 1 caso de uso, 1 action, 1 diálogo, 1 e2e (+tests co-localizados); el resto son amends puntuales (puerto +repo, grid, ADR, docs). Sin proyectos/paquetes/abstracciones nuevos: la cascada es un método del puerto existente (research §2), no un puerto ni servicio nuevo. |
| II | Spec-Driven Development | ✅ PASS | Este plan deriva de `specs/037-eliminar-cuenta/spec.md` (clarify 2026-12-06 con las tres decisiones cerradas: cascada física, alcance sin guardas, texto estático). Una única US pequeña con valor propio (granularidad ✓). `/speckit.tasks` a continuación. |
| III | Calidad Verificada | ✅ PASS | Gates CI vigentes; lógica de la eliminación (existencia, cascada, atomicidad, aislamiento) cubierta por tests de aplicación e integración libsql `:memory:`; flujo crítico con e2e nueva (FR-008) sin romper las 26 existentes (research §6). SC-001..SC-005 verificables. |
| IV | TypeScript Estricto End-to-End | ✅ PASS | `deleteCascade(account: Account): Promise<void>` tipado con la entidad; `DeleteAccountState` unión discriminada; Zod en la action; sin `any`; blast radius de fakes cubierto por el compilador (research §7). |
| V | Persistencia SQLite con Drizzle | ✅ PASS | Persistencia exclusivamente vía `AccountRepository` → `DrizzleAccountRepository` (tx de deletes Drizzle); sin SQL directo salvo en la e2e (fixture, no producción — el `@libsql/client` de e2e es setup/teardown de pruebas, como `wipeAccount1State` 033); **sin migraciones**: el esquema no cambia. |
| VI | Producto en español, código en inglés | ✅ PASS | Literales congelados en contracts («Eliminar cuenta…», «Cuenta eliminada», «No se ha podido eliminar la cuenta. Inténtalo de nuevo.», textos estáticos del diálogo, «No queda ninguna cuenta por gestionar.»); identificadores en inglés (`DeleteAccount`, `deleteCascade`, `DeleteAccountDialog`); glosario en data-model §8. |
| VII | Arquitectura Hexagonal + DDD Táctico | ✅ PASS | Dominio **intacto** (sin `Account.delete()`: no hay invariantes, FR-004 ungated — research §3); `DeleteAccount` orquesta en aplicación sobre el puerto ampliado; la action es adaptador fino (Zod → use case → revalidate); el orden SQL vive en el adaptador outbound; la UI sin lógica de negocio (texto estático, toast del estado). Sin eventos/CQRS/EDA. La decisión de FR-003 (excepción al precedente de conservación del histórico) es de producto y se registra como ADR 0026, no como patrón técnico nuevo. |

## Project Structure

### Documentation (this feature)

```text
specs/037-eliminar-cuenta/
├── plan.md                      # This file (/speckit.plan command output)
├── research.md                  # Phase 0 output (/speckit.plan command)
├── data-model.md                # Phase 1 output (/speckit.plan command)
├── quickstart.md                # Phase 1 output (/speckit.plan command)
├── contracts/
│   ├── ui-contract.md           # Menús ⋮, diálogo de confirmación estático, estado vacío (FR-001/FR-002/FR-007)
│   └── delete-account-action.md # Contrato de la action: estados, mensajes, revalidación (FR-006)
└── tasks.md                     # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── application/account/
│   ├── DeleteAccount.ts                      # NUEVO: execute(id) → findById → deleteCascade (sin guardas)
│   ├── DeleteAccount.test.ts                 # NUEVO: not found / personal / shared
│   └── AccountRepository.ts                  # AMEND: +deleteCascade(account): Promise<void>
├── infrastructure/
│   ├── db/
│   │   ├── DrizzleAccountRepository.ts       # AMEND: +deleteCascade — db.transaction con deletes ordenados
│   │   │                                    #  (movements → *_months → configs → account → member; research §1)
│   │   └── DrizzleAccountRepository.test.ts  # AMEND/EXT: cascada completa + aislamiento + shared (libsql :memory:)
│   └── primary/
│       ├── actions/
│       │   ├── delete-account.action.ts      # NUEVO: Zod + use case + revalidatePath layout (success y not-found)
│       │   └── delete-account.action.test.ts # NUEVO: éxito/revalidación, Zod, AccountNotFoundError, error genérico
│       └── ui/
│           ├── delete-account-dialog.tsx     # NUEVO: AlertDialog estático + useActionState + toasts
│           ├── delete-account-dialog.test.tsx # NUEVO (jsdom): textos, cancelar, submit, toasts, pending
│           ├── account-card-grid.tsx         # AMEND: ítem «Eliminar cuenta…» + separador en ambos menús,
│           │                                #  montaje del diálogo en la tarjeta, estado vacío accounts=[]
│           └── account-card-grid.test.tsx    # AMEND: ítems congelados + diálogo + estado vacío
├── app/                                      # INTACTO: /, /accounts/[accountId] (notFound vigente), /import,
│                                             #  /summary, /annual, /reports — sin cambios (FR-006 por construcción)
└── domain/                                   # INTACTO (research §3: el borrado no añade invariantes)
e2e/
└── eliminar-cuenta.spec.ts                   # NUEVO: cuenta sacrificial SQL (Miembro C, 2027-08) + teardown
                                              #  idempotente; flujo ⋮ → confirmar → desaparición, 404, integridad
docs/
└── architecture/
    ├── adr/0026-eliminacion-cuenta-fisica-cascada.md  # NUEVO (FR-009): excepción consciente al precedente
    │                                                  #  «el histórico siempre se conserva» (008/004)
    └── diagrams/panel-cuentas-sequence.md    # AMEND en implementación: rama de eliminación (base: diagramas del plan)
AGENTS.md                                     # AMEND: bloque de convención «Eliminación de cuentas (037)»
specs/001-family-wallet/spec.md               # AMEND: fila 037 → Completada con nota de cierre (FR-009)
```

**Structure Decision**: estructura vigente del monolito hexagonal (AGENTS.md). Cuatro ficheros productivos nuevos (uso de uso, action, diálogo, e2e) y tres amends (puerto+repo, grid, ADR/docs); páginas, dominio, esquema, migraciones y seed **intactos**. La e2e crea su cuenta sacrificial por SQL dentro de la spec (research §6) — el seed del repo no cambia y las 26 specs existentes no se re-anclan.

## Diagramas de diseño

### Componentes que intervienen

```mermaid
flowchart TB
    subgraph Primary["Adaptadores inbound"]
        Grid["AccountCardGrid (AMEND: ítem «Eliminar cuenta…» en ambos menús ⋮ + estado vacío)"]
        Dialog["DeleteAccountDialog (NUEVO: AlertDialog estático por tipo, useActionState)"]
        Action["deleteAccount action (NUEVO: Zod → use case → revalidatePath layout)"]
    end

    subgraph Application["Aplicación (pura)"]
        UC["DeleteAccount (NUEVO: findById → deleteCascade, sin guardas)"]
        Port["AccountRepository (puerto, AMEND: +deleteCascade(account))"]
    end

    subgraph Domain["Dominio (intacto)"]
        Account["Account (entidad resuelta: id + memberId)"]
        Errors["AccountNotFoundError"]
    end

    subgraph Outbound["Adaptador outbound"]
        Drizzle["DrizzleAccountRepository (AMEND: db.transaction con deletes ordenados)"]
    end

    Grid -->|"⋮ «Eliminar cuenta…» + account DTO"| Dialog
    Dialog -->|"form + hidden accountId"| Action
    Action -->|"execute(AccountId)"| UC
    UC -->|"findById / deleteCascade(account)"| Port
    Port -.->|implementa| Drizzle
    UC -.->|lanza si no existe| Errors
    Drizzle -->|"consume id/memberId"| Account
```

> Dependencias siempre hacia el dominio (constitución VII). El orden SQL de la cascada vive en el adaptador outbound; la aplicación solo conoce el contrato del puerto («elimina esta cuenta y todo lo que cuelga de ella, atómicamente»); la UI no lee datos nuevos (texto estático, paridad 012). El dominio queda intacto: la eliminación no añade invariantes (FR-004 ungated).

### Secuencia — happy path (eliminar una cuenta personal con movimientos y configs)

```mermaid
sequenceDiagram
    actor U as Usuario
    participant G as AccountCardGrid (client)
    participant D as DeleteAccountDialog (AlertDialog)
    participant A as deleteAccount action
    participant UC as DeleteAccount (aplicación)
    participant P as AccountRepository (puerto)
    participant R as DrizzleAccountRepository (tx)

    U->>G: ⋮ de la tarjeta → «Eliminar cuenta…»
    G->>D: monta instancia fresca (account: AccountDTO)
    D->>D: muestra texto estático por account.type (movimientos, configs, miembro, irreversibilidad)
    U->>D: «Eliminar» (submit del form, hidden accountId)
    D->>A: deleteAccount(prevState, formData)
    A->>A: Zod accountId (falla → error, sin tocar nada)
    A->>UC: execute(AccountId)
    UC->>P: findById(id)
    P-->>UC: Account (null → AccountNotFoundError → error + revalidación)
    UC->>P: deleteCascade(account)
    P->>R: deleteCascade(account)
    R->>R: db.transaction (todo-o-nada):
        R->>R: DELETE movements (account_id)
        R->>R: DELETE regular_income_months → regular_incomes
        R->>R: DELETE common_contribution_months → common_contributions
        R->>R: DELETE savings_allocation_months → savings_allocations
        R->>R: DELETE accounts (id)
        R->>R: DELETE members (memberId — solo personal)
    R-->>P: void
    UC-->>A: void
    A->>A: revalidatePath("/", "layout")
    A-->>D: {status: "success", message: "Cuenta eliminada"}
    D->>D: onClose() + toast.success
    Note over G: la tarjeta desaparece del panel sin recarga (revalidación);<br/>la URL directa hace notFound() → 404; /import y agregados reflejan el borrado
```

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

Sin violaciones. Notas de complejidad asumidas (no excepciones constitucionales): el borrado físico en cascada e irreversible es una **decisión de producto del propietario** (spec, clarify 2026-12-06) que contradice el *precedente* de 008/004 («el histórico siempre se conserva») — precedente de roadmap/spec, no principio constitucional — y se documenta como ADR 0026 (FR-009). El SQL directo de la e2e es fixture de prueba (setup/teardown), no vía de persistencia de producción (constitución V intacta; precedente `wipeAccount1State` de 033).

## Constitution Check (post-diseño, tras Phase 1)

| # | Principio | Estado post-diseño | Notas |
|---|---|---|---|
| I | Simplicidad Primero | ✅ PASS | Confirmado en el diseño: deletes explícitos ordenados en una tx existente en vez de migración recreando 7 tablas (research §1); un método de puerto en vez de un puerto nuevo (research §2); el 404, la desaparición del selector de `/import` y el recálculo de agregados son gratis por las vistas derivadas. |
| II | Spec-Driven Development | ✅ PASS | research/data-model/contracts/quickstart trazan FR-001..FR-009, escenarios 1–7 y Edge Cases (matriz research §9, glosario data-model §8); las tres decisiones de clarify quedan congeladas en contratos; `/speckit.tasks` pendiente (siguiente paso del flujo). |
| III | Calidad Verificada | ✅ PASS | Cobertura por nivel (research §9): aplicación (existencia/sin guardas), integración libsql `:memory:` (cascada completa, aislamiento, enlaces blandos), action (revalidación en éxito y not-found), componentes (diálogo estático, menús, estado vacío), e2e con cuenta sacrificial SQL + teardown idempotente — y las 26 specs existentes intactas (research §6). |
| IV | TypeScript estricto + Zod | ✅ PASS | `deleteCascade(account: Account)` con entidad resuelta; `DeleteAccountState` unión discriminada sin `values`; Zod coerce-int-positive en la action; fakes del puerto actualizados por el compilador. |
| V | Drizzle/SQLite | ✅ PASS | Sin migraciones ni seed: el esquema no cambia; la cascada son DELETEs Drizzle en `db.transaction` dentro del adaptador del puerto; SQL directo solo como fixture e2e (setup/teardown). |
| VI | Español / inglés | ✅ PASS | Literales nuevos congelados en contracts (menú, diálogo por tipo, toasts, estado vacío); glosario ES↔EN ampliado (cuenta sacrificial, doble envío, alcance sin guardas — data-model §8). |
| VII | Hexagonal + DDD táctico | ✅ PASS | Dirección de dependencias verificada en los diagramas: action → use case → puerto → adaptador; dominio intacto y sin conocimiento de la eliminación (no añade invariantes); la UI renderiza texto estático y toasts del estado (sin lógica); orden SQL en el adaptador outbound. Diagrama de clases congelado en data-model §7. |
