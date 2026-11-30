# Implementation Plan: Importación de la hoja mensual de la cuenta común

**Branch**: `feature/036-importacion-hoja-comun` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/036-importacion-hoja-comun/spec.md`

## Summary

Amend de datos de la vía validada por 028 para importar la **hoja mensual de la cuenta común**: la segunda estructura de 13 columnas congelada a partir de la muestra real («Balance 2026.xlsx - Noviembre Común (1).csv», 2026-11-30) — las 7 primeras idénticas a la personal y 6 derivadas propias que se ignoran siempre. La **estructura esperada la fija el tipo de la cuenta seleccionada** (resuelta en servidor antes de parsear): la cabecera debe coincidir exactamente o el fichero se rechaza (rechazo cruzado personal↔común, amend del contrato 028 de estructura única). La variante llega al núcleo puro como `PlanInput.variant: AccountType` (derivada por los casos de uso de la cuenta que ya resuelven) y bifurca cuatro puntos congelados: mapeo (`Gasto`→gasto **compartido**, `Ingreso`→ingreso, cualquier otro → error de fila), dialecto de fecha (**solo `D/M/YYYY`** o vacía→día 1 del mes; la personal conserva ISO), exclusiones de configuración (ninguna en la común) y política de importe vacío (**fila ignorada** «gasto previsto sin importe»). Flujo, página, asistente, DTOs, puerto transaccional, dominio, esquema, migraciones, seed, materializaciones y agregados: **intactos** (FR-001/FR-007..FR-010). Re-anclaje de las e2e de 028 (usaban Cuenta común con hoja personal) y e2e propia en Cuenta común × abril 2027 (FR-011). Decisiones de diseño cerradas en [research.md](./research.md) contra código y muestra real.

## Technical Context

**Language/Version**: TypeScript estricto (Node.js LTS), Next.js ^16 App Router, React 19.

**Primary Dependencies**: solo las existentes — Drizzle ORM + libSQL, Zod v4 (frontera), Tailwind + shadcn/ui, radix-ui, sonner. **Ninguna dependencia nueva** (el parser RFC 4180 propio de 028 se reutiliza; solo se parametriza su cabecera esperada).

**Storage**: SQLite/Turso vía Drizzle — **sin cambios de esquema, migraciones ni seed** (FR-008); la importación escribe en `movements` y `tags` existentes.

**Testing**: Vitest con `test.projects` (`node`: dominio/aplicación/db/actions; `ui` jsdom: componentes) + Playwright e2e (`workers: 1`, BD determinista `e2e.sqlite`). Matriz de cobertura por nivel en research §10.

**Target Platform**: monolito Next.js (local `npm run dev` + Vercel/Turso); sin estado en filesystem serverless.

**Project Type**: web-app familiar de uso individual (adaptadores inbound: página + server action existentes).

**Performance Goals**: hoja común ~30–50 filas importada en < 1 min incl. revisión (SC-001); la bifurcación por variante es O(1) por fila.

**Constraints**: fichero ≤ 512 KB (guard vigente); importe exacto al céntimo (string→céntimos, ADR 0007); estructura esperada decidida **en servidor** (nunca datos del cliente); sin deduplicación entre importaciones (fuera de alcance, FR-010).

**Scale/Scope**: 3 cuentas, un único usuario; una hoja por importación; dos dialectos congelados de la misma vía.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principio | Estado pre-diseño | Notas |
|---|---|---|---|
| I | Simplicidad Primero | ✅ PASS | Monolito único, cero dependencias nuevas, cero ficheros de código nuevos: amend del módulo 028 (parser parametrizado + `variant` en el núcleo). Sin proyectos/paquetes/abstracciones nuevos (research §3: estrategia de dialectos desechada por sobre-abstracción). |
| II | Spec-Driven Development | ✅ PASS | Este plan deriva de `specs/036-importacion-hoja-comun/spec.md` (clarify 2026-11-30 con decisiones cerradas; checklist aprobado). Una única US pequeña (granularidad ✓). `/speckit.tasks` a continuación. |
| III | Calidad Verificada | ✅ PASS | Gates CI vigentes; lógica nueva (parseo por estructura, mapeo variante común, dialecto `D/M/YYYY`, filas sin importe) con unitarios contra fixtures derivados de la muestra real (FR-011); integración transaccional existente en regresión; flujo crítico con e2e propia (Cuenta común × 2027-04) **y e2e de 028 re-ancladas** (SC-004, FR-011). |
| IV | TypeScript Estricto End-to-End | ✅ PASS | `variant: AccountType` requerido en `PlanInput` (sin default silencioso: el compilador fuerza la derivación); `parseSheetCsv(text, expectedColumns: readonly string[])` estricto; sin `any`; Zod vigente en la action sin cambios. |
| V | Persistencia SQLite con Drizzle | ✅ PASS | Persistencia exclusivamente vía `SheetImportRepository` → `DrizzleSheetImportRepository` (intactos, variante-agnósticos); sin SQL directo; **sin migraciones** (FR-008). |
| VI | Producto en español, código en inglés | ✅ PASS | Literales nuevos congelados en contratos («…para la cuenta seleccionada…», «gasto previsto sin importe», «La fecha "{raw}" no tiene el formato esperado (día/mes/año, p. ej. 15/11/2026).»); identificadores en inglés (`COMMON_SHEET_COLUMNS`, `sheetColumnsForAccountType`, `variant`); cabeceras del CSV congeladas como datos y documentadas en el glosario (data-model §9). |
| VII | Arquitectura Hexagonal + DDD Táctico | ✅ PASS | Dominio **intacto** (reutiliza `Movement.create`/`Money`/`AccountType` — FR-008); la variante es un parámetro del núcleo puro de aplicación derivado de puertos existentes; parser y action como adaptadores inbound (la action resuelve la cuenta por puerto antes de parsear — research §7); Drizzle outbound intacto; la UI sin cambios y sin lógica. Sin eventos/CQRS/EDA nuevos. |

## Project Structure

### Documentation (this feature)

```text
specs/036-importacion-hoja-comun/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/
│   ├── sheet-structures.md      # Estructuras congeladas por tipo de cuenta + dialectos de fila (amend FR-002)
│   └── import-sheet-action.md   # Amend del contrato de la action: resolución de cuenta + estructura esperada
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── application/import/                      # AMEND del módulo 028 (sin ficheros nuevos)
│   ├── sheet-import-plan.ts                 # +variant en PlanInput; constantes y bifurcación por variante
│   │                                        #  (mapeo común, D/M/YYYY, sin exclusiones, importe vacío→ignored)
│   ├── sheet-import-plan.test.ts            # +suite variante "shared" (muestra real); "personal" en regresión (+variant)
│   ├── BuildSheetImportPreview.ts           # pasa variant: account.type al plan (firma de entrada sin cambios)
│   ├── BuildSheetImportPreview.test.ts      # +cuenta shared → variante fluye al DTO
│   ├── ConfirmSheetImport.ts                # idem (re-validación fresca simétrica, FR-006)
│   ├── ConfirmSheetImport.test.ts           # +variante shared
│   ├── dto.ts                               # INTACTO
│   └── SheetImportRepository.ts             # INTACTO
├── infrastructure/
│   ├── db/
│   │   └── DrizzleSheetImportRepository.ts  # INTACTO (+test en regresión, variante-agnóstico)
│   └── primary/
│       └── actions/
│           ├── sheet-csv.ts                 # SHEET_COLUMNS→PERSONAL_SHEET_COLUMNS + COMMON_SHEET_COLUMNS +
│           │                                #  sheetColumnsForAccountType + parseSheetCsv(text, expectedColumns)
│           ├── sheet-csv.test.ts            # +cabecera común esperada y rechazo cruzado en ambas direcciones
│           └── import-sheet.action.ts       # +resolución de cuenta (findById) antes de parsear
│           └── import-sheet.action.test.ts  # +mock findById (null/shared/personal) y rechazo cruzado
├── app/import/page.tsx                      # INTACTO
├── infrastructure/primary/ui/import-sheet-wizard.tsx  # INTACTO (+test jsdom en regresión)
└── domain/                                  # INTACTO (referencia: AccountType, Movement.create, Money, deriveTagSlug)
e2e/
├── importacion-excel.spec.ts               # RE-ANCLADA: Cuenta de Miembro A · marzo 2027 (hoja personal, fixtures intactos)
└── importacion-hoja-comun.spec.ts          # NUEVO: Cuenta común · abril 2027 — happy path, fila inválida, rechazo cruzado
docs/
└── architecture/diagrams/importacion-hoja-secuencia.md  # AMEND: resolución de cuenta/estructura previa al parseo (FR-012)
AGENTS.md                                    # AMEND del bloque de importación 028 (FR-012)
specs/001-family-wallet/spec.md              # AMEND: fila 036 Completada (FR-012)
```

**Structure Decision**: estructura vigente del monolito hexagonal (AGENTS.md); **ningún fichero de código nuevo salvo la e2e propia** — la feature es un amend de datos del módulo 028 (parser, núcleo puro, action y casos de uso existentes). El parser sigue en `src/infrastructure/primary/actions/` (decisión 028: proyecto Vitest `node` sin tocar `vitest.config.mts`); la e2e nueva respeta el aislamiento cuenta/mes con combinación propia (Cuenta común × 2027-04, research §9).

## Diagramas de diseño

### Componentes que intervienen

```mermaid
flowchart TB
    subgraph Primary["Adaptadores inbound"]
        Page["/import page.tsx (INTACTO: GlobalNav + ListAccounts)"]
        Wizard["ImportSheetWizard (INTACTO: File en estado, useTransition)"]
        Action["importSheetAction (resuelve cuenta → estructura esperada → parseo → dispatch)"]
        Parser["parseSheetCsv + PERSONAL/COMMON_SHEET_COLUMNS + sheetColumnsForAccountType"]
    end

    subgraph Application["Aplicación (pura)"]
        Preview["BuildSheetImportPreview (deriva variant)"]
        Confirm["ConfirmSheetImport (deriva variant, re-valida fresco)"]
        Core["buildSheetImportPlan (núcleo puro único: mapeo/dialecto/exclusiones/importe vacío por variante)"]
        Port["SheetImportRepository (puerto, INTACTO)"]
        AccRepo["AccountRepository (puerto existente: findById + findAll)"]
        TagRepo["TagRepository (puerto existente)"]
        CatRepo["CategoryRepository (puerto existente)"]
    end

    subgraph Domain["Dominio (intacto)"]
        Movement["Movement.create (validación única)"]
        Money["Money (céntimos)"]
        AccountType["AccountType (personal | shared)"]
        Slug["deriveTagSlug / DEFAULT_CATEGORY_SLUG"]
    end

    subgraph Outbound["Adaptador outbound"]
        Drizzle["DrizzleSheetImportRepository (INTACTO: db.transaction tags + movimientos)"]
    end

    Page --> Wizard
    Wizard -->|"intent=preview/confirm + File"| Action
    Action -->|"findById → type"| AccRepo
    Action -->|"text + sheetColumnsForAccountType(type)"| Parser
    Action --> Preview
    Action --> Confirm
    Preview --> Core
    Confirm --> Core
    Preview --> AccRepo & TagRepo & CatRepo
    Confirm --> AccRepo & TagRepo & CatRepo
    Confirm --> Port
    Port -.->|implementa| Drizzle
    Core --> Movement & Money & AccountType
    Drizzle --> Movement
    Drizzle --> Slug
```

> Dependencias siempre hacia el dominio (constitución VII). La variante nunca la dicta la frontera: la action la usa solo para elegir la estructura esperada (vía puerto); los casos de uso la derivan de la cuenta que ya resuelven. La UI sigue sin mapear ni calcular: renderiza `SheetImportPreviewDTO`. Dominio, puerto y adaptador outbound intactos (FR-008).

### Secuencia — happy path (hoja de la cuenta común)

```mermaid
sequenceDiagram
    actor U as Usuario
    participant W as ImportSheetWizard (client)
    participant A as importSheetAction
    participant AR as AccountRepository (Drizzle)
    participant P as parseSheetCsv
    participant Prev as BuildSheetImportPreview
    participant C as buildSheetImportPlan
    participant Conf as ConfirmSheetImport
    participant R as DrizzleSheetImportRepository (tx)
    participant M as Movement (dominio)

    U->>W: Cuenta común, mes, fichero CSV → «Previsualizar importación» (intent=preview)
    W->>A: importSheetAction({accountId, month, intent, file})
    A->>A: Zod + guards (≤512 KB, .csv)
    A->>AR: findById(accountId)
    AR-->>A: Account { type: "shared" } (null → «Selecciona una cuenta.»)
    A->>P: parseSheetCsv(text, sheetColumnsForAccountType("shared"))
    P-->>A: rows (cabecera común exacta; rechazo cruzado si no)
    A->>Prev: {accountId, month, rows}
    Prev->>AR: findAll → cuenta (nombre + type)
    Prev->>C: catálogo + genérica + rows + variant="shared"
    C->>C: por fila: importe vacío→ignored · Gasto→shared · D/M/YYYY→ISO · nota · etiqueta
    C->>M: Movement.create por fila (TagId centinela en etiquetas nuevas)
    M-->>C: validación (nota, importe, fecha, naturaleza, etiqueta)
    C-->>Prev: ImportPlan (ok/ignored/error + totales + tagsToCreate)
    Prev-->>A: SheetImportPreviewDTO
    A-->>W: {status:"preview"} (sin escribir nada)

    U->>W: revisa totales/ignoradas/errores → «Confirmar importación» (intent=confirm, mismo File)
    W->>A: importSheetAction({accountId, month, intent, file})
    A->>AR: findById → type ("shared")
    A->>P: re-parseo con estructura esperada
    A->>Conf: {accountId, month, rows (re-parseado y re-validado fresco)}
    Conf->>C: recalcula el plan (variant="shared", catálogo fresco)
    alt plan con errores o 0 movimientos
        Conf-->>A: {status:"invalid"}
        A-->>W: error «La previsualización ya no es válida…» (vuelve al paso 1)
    else plan válido
        Conf->>R: persist(plan) — TODO-O-NADA (FR-007)
        R->>R: tx: INSERT tags nuevas (slug único, genérica) RETURNING ids
        R->>M: Movement.create por movimiento (naturaleza shared, tagId resuelto)
        M-->>R: validación autoritativa
        R->>R: INSERT movimientos (rollback total ante cualquier error)
        R-->>Conf: {movementsCreated, tagsCreated}
        Conf-->>A: imported
        A->>A: revalidatePath("/", "layout")
        A-->>W: {status:"imported", …} → «Importación completada» + enlace a /accounts/3?month=
    end
```

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

Sin violaciones: no se introducen proyectos, paquetes, librerías ni patrones nuevos. La única excepción vigente aplicada es la familia ADR 0015 (acción directa con `useTransition` y `File` en estado), ya aceptada en 028 y reutilizada sin cambios. El renombre `SHEET_COLUMNS` → `PERSONAL_SHEET_COLUMNS` es interno al módulo del parser y sus tests (la e2e de 028 duplica su propia constante — verificado, research §2).

## Constitution Check (post-diseño, tras Phase 1)

| # | Principio | Estado post-diseño | Notas |
|---|---|---|---|
| I | Simplicidad Primero | ✅ PASS | Confirmado en el diseño: cero dependencias nuevas, cero ficheros de código nuevos (salvo e2e); `variant` como unión de dominio reutilizada en vez de tipos/estrategias nuevos; bifurcaciones por variante acotadas a 4 puntos de un único módulo. |
| II | Spec-Driven Development | ✅ PASS | research/data-model/contracts/quickstart trazan FR-001..FR-012, escenarios 1–5 y Edge Cases (glosario y matrices); el amend del contrato 028 (FR-002) y el re-anclaje e2e (FR-011) quedan explícitos en contracts y research §9; `/speckit.tasks` pendiente (siguiente paso del flujo). |
| III | Calidad Verificada | ✅ PASS | Matriz de cobertura por nivel (research §10): parser (rechazo cruzado ambas direcciones), núcleo (tabla completa variante común + regresión personal), casos de uso (variante fluye), action (resolución de cuenta), e2e nueva en combinación propia **y** e2e 028 re-ancladas — SC-003/SC-004 verificables. |
| IV | TypeScript estricto + Zod | ✅ PASS | `variant` requerido sin default (fallo de compilación si un caso de uso olvida derivarlo); `expectedColumns: readonly string[]` inmutable; cabeceras congeladas con `Object.freeze`; sin `any`; céntimos por manipulación de strings (sin `parseFloat`). |
| V | Drizzle/SQLite | ✅ PASS | Sin cambios de persistencia: `DrizzleSheetImportRepository` intacto (consume `PlannedMovement` resueltos, variante-agnóstico); sin migraciones ni seed (FR-008). |
| VI | Español / inglés | ✅ PASS | Literales nuevos congelados en contracts; glosario ampliado con variante/estructura esperada/fila prevista/dialecto `D/M/YYYY` (data-model §9). |
| VII | Hexagonal + DDD táctico | ✅ PASS | Dirección de dependencias verificada en los diagramas: la action consulta el puerto `AccountRepository` (nunca el SQL) para elegir la estructura; los casos de uso derivan la variante de puertos; núcleo puro único compartido por previsualizar/confirmar (FR-006 por construcción); UI sin lógica de negocio; dominio, puerto y adaptador outbound intactos (Diagrama de clases en data-model §8). |
