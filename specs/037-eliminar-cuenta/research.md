# Research — Eliminación de cuentas (037)

**Feature**: 037-eliminar-cuenta | **Fecha**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

Fase 0 del plan: resolución de las dudas técnicas contra el código real (ramas de exploración con referencias a ficheros y líneas). Formato por decisión: **Decisión / Rationale / Alternativas descartadas**.

## 1. Estrategia de cascada física: deletes explícitos ordenados en UNA transacción (sin migración)

**Decisión**: implementar la cascada como **borrados explícitos ordenados dentro de una única `db.transaction`** en el adaptador Drizzle, **sin cambios de esquema ni migración** (no existe `0010`). Orden congelado:

1. `movements` (por `account_id`) — primero, o el `DELETE accounts` viola la FK.
2. `regular_income_months` → `regular_incomes`, `common_contribution_months` → `common_contributions`, `savings_allocation_months` → `savings_allocations` (por config de la cuenta; los `*_months` se borran **explícitamente**, no confiando en la FK `ON DELETE cascade` de sus configs).
3. `accounts` (por `id`).
4. `members` (por `account.memberId`, solo personales) — al final, porque `accounts.member_id` es `ON DELETE no action`.

**Rationale**: ninguna FK apunta hoy hacia `accounts` con cascada (`movements.account_id`, `regular_incomes.account_id`, `common_contributions.account_id`, `savings_allocations.account_id`: todas `no action` — `src/infrastructure/db/schema/*.ts`). La atomicidad todo-o-nada (FR-003, Edge Case «Atomicidad») ya tiene precedente exacto en `db.transaction` de un único método de repositorio (`DrizzleSheetImportRepository.persist`, `withdrawMaterializationForMovement`, `DrizzleCommonContributionRepository.ts:245`). Los `*_months` se borran explícitamente porque su FK `cascade` hacia la config **nunca se ha ejercitado en runtime** (no existe hoy vía de borrado de una config) y el driver `@libsql/client` no garantiza el `PRAGMA foreign_keys` por conexión (`src/infrastructure/db/client.ts`): los deletes explícitos hacen la cascada **determinista e independiente del pragma**. Los enlaces blandos `movement_id` (sin FK, migraciones 0005/0009) quedan cubiertos: sus filas desaparecen con su registro de mes antes de tocar la cuenta. Las etiquetas NO se tocan (`movements.tag_id` restrict es ortogonal: se borran filas de movimientos, no tags).

**Alternativas descartadas**:
- *Migración 0010 recreando tablas con `ON DELETE CASCADE`* (patrón 0007/0008 con `PRAGMA foreign_keys=OFF`): riesgo alto de recreación de 7 tablas para una necesidad puntual, cambia semántica global del esquema y sigue dependiendo del pragma en runtime. Rechazada por constitución I (simplicidad) y V (migraciones solo como vía de evolución *necesaria* del esquema).
- *Orquestar la cascada en el caso de uso con varios métodos de repositorio*: rompe la atomicidad (no hay tx compartida entre repos) o exige pasar `tx` por puerto (abstracción nueva). Rechazada; el precedente del repo es «tx dentro de un único método de puerto».

## 2. Puerto: `AccountRepository.deleteCascade(account)` (método de propósito específico)

**Decisión**: ampliar el puerto existente `AccountRepository` (`src/application/account/AccountRepository.ts`) con un único método:

```ts
deleteCascade(account: Account): Promise<void>   // borra cuenta + todo lo que cuelga de ella, atómicamente
```

El caso de uso `DeleteAccount` resuelve antes la entidad (`findById` → `AccountNotFoundError`) y delega en el método; el contrato del puerto es «elimina esta cuenta y todo lo que cuelga de ella, todo-o-nada», y el **orden SQL vive en el adaptador** (infraestructura), no en la aplicación.

**Rationale**: paridad con el precedente 029 (`MovementRepository.retagMovements`: «método de puerto específico», ADR 0023) y con `CategoryRepository.delete` (026). La cascada es el ciclo de vida del agregado cuenta: un solo puerto por agregado (cohesión), firma tipada con la entidad ya resuelta (el adaptador necesita `id` y `memberId`). `deleteCascade` recibe la **entidad** (no el id) para no re-leer y para que el `RangeError` de id nulo siga el patrón de `update()` (`DrizzleAccountRepository.ts:52`). Contrapartida asumida y acotada: los ~10 dobles de prueba inline que implementan `AccountRepository` (`ConfigureRegularIncome.test.ts`, `MaterializeCommonContributions.test.ts`, `UpdateMovement.test.ts`, etc.) deben añadir el método — cambio mecánico que el typecheck garantiza.

**Alternativas descartadas**:
- *Puerto dedicado `AccountDeletionRepository`* (estilo `SheetImportRepository`): cero onda expansiva en fakes existentes, pero fragmenta el ciclo de vida de la cuenta en dos puertos del mismo agregado y añade una indirección que la constitución VII no exige. Se descarta por cohesión (un agregado, un puerto) salvo que el typecheck revele un coste real mayor al estimado.
- *Borrado lógico/estado `AccountStatus`*: explícitamente descartado por la spec (FR-003: físico, irreversible; decisión del propietario 2026-12-06).

## 3. Dominio: INTACTO (el borrado no añade invariantes)

**Decisión**: **cero cambios de dominio**. No se añade `Account.delete()` ni `AccountStatus`: la eliminación es ungated por diseño (FR-004 «sin guardas»), no hay invariantes que validar (nada impide borrar ninguna cuenta, incluida la común) y la irreversibilidad es una propiedad de la operación de persistencia, no del entidad. La única regla es la re-validación de existencia en servidor (`AccountNotFoundError`, ya existe en `src/domain/account/AccountErrors.ts`).

**Rationale**: `Account`/`Member`/`Movement` no ganan comportamiento; un método `delete()` en una entidad frozen sin reglas sería ceremonia DDD sin sustancia (constitución I/VII: patrones al servicio de reglas reales). Precedente inverso: `DeleteCategory` (026) sí necesitaba guardas de dominio (`ProtectedCategoryError`, `CategoryNotEmptyError`) porque ahí había reglas; aquí la spec las excluye deliberadamente.

**Alternativas descartadas**: *método `Account.delete()` + evento de dominio «AccountDeleted»*: sin consumidores reales; EDA exige justificación (constitución VII) que aquí no existe.

## 4. Caso de uso y action: espejo de `RenameAccount` / `deleteMovement`

**Decisión**:
- `src/application/account/DeleteAccount.ts`: `execute(id: AccountId): Promise<void>` → `accounts.findById(id)` → `null` ⇒ `AccountNotFoundError` → `accounts.deleteCascade(account)`. Sin más lógica (paridad de forma con `RenameAccount.ts:10-28`).
- `src/infrastructure/primary/actions/delete-account.action.ts`: `"use server"`; Zod `z.coerce.number().int().positive()` (patrón `delete-movement.action.ts:18-20`); estado `{ status: "idle" } | { status: "success"; message } | { status: "error"; message }` (sin `values`: no hay campos visibles); `revalidatePath("/", "layout")` **en éxito y en el camino `AccountNotFoundError`** (paridad `delete-movement.action.ts:47-51`: revalida contra doble envío — la tarjeta puede estar obsoleta); mensajes congelados en [contracts/delete-account-action.md](./contracts/delete-account-action.md).

**Rationale**: la action es un adaptador fino que valida (Zod) y delega (constitución VII); la revalidación a nivel layout es el precedente de renombrado de cuenta (actualiza panel y selector de `/import` — FR-006) y cubre `/summary`/`/annual` por ser páginas anidadas del layout. Revalidar en `AccountNotFoundError` hace el doble envío idempotente: la tarjeta obsoleta desaparece aunque la action «falle».

**Alternativas descartadas**: *`revalidatePath` granular por página*: redundante con la variante layout ya usada por rename; *action directa con `useTransition`* (familia ADR 0015): descartada por FR-007, que exige `useActionState` + diálogo de confirmación (el botón afirmativo es submit del form).

## 5. UI: `AlertDialog` de confirmación + ítem ⋮ en ambos menús + estado vacío del panel

**Decisión** (contrato congelado en [contracts/ui-contract.md](./contracts/ui-contract.md)):
- Ítem **«Eliminar cuenta…»** como **último ítem** de AMBOS menús ⋮ (`AccountSettingsMenu` personal y `CommonAccountMenu` común, `account-card-grid.tsx:128-156/205-207`), precedido de `DropdownMenuSeparator` y con `variant="destructive"` (prop ya existente y hasta ahora sin usar en `components/ui/dropdown-menu.tsx:49-61`).
- Diálogo **`DeleteAccountDialog`** (nuevo, `src/infrastructure/primary/ui/delete-account-dialog.tsx`) sobre `AlertDialog` (familia destructiva: `delete-movement-dialog.tsx` es la plantilla canónica), montado **dentro de la tarjeta** (excepción documentada 020/008, FR-007) con estado `deleteOpen` e instancia fresca por apertura; `useActionState` + toast de resultado; **texto estático** por tipo de cuenta (la condicional es el `type` del DTO, no una lectura de datos — paridad 012).
- **Estado vacío del panel**: `AccountCardGrid` renderiza, cuando `accounts.length === 0`, un `<p>` dashed «No queda ninguna cuenta por gestionar.» **dentro del propio componente** (convención del listado de movimientos: nunca como swap condicional en `page.tsx` — Edge Case «Eliminar todas las cuentas»).
- `/` (page.tsx), `/accounts/[accountId]/page.tsx` y `/import` **sin cambios**: `notFound()` ya cubre la URL de cuenta eliminada (esc. 4 gratis, `page.tsx:65-67`), el selector de importación relee por render y la action de importación re-resuelve en servidor.

**Rationale**: los tres precedentes de confirmación destructiva del repo (`delete-movement-dialog` 003, `deactivate-tag-dialog` 004, `delete-category-dialog` 026) usan `AlertDialog` con `variant="destructive"` y form + `useActionState` — nunca `AlertDialogAction` (no enlaza con el estado de la action). En error el diálogo **cierra y tuesta** (paridad delete-movement, no la variante inline de delete-category: el error esperable es «cuenta ya eliminada» y cerrar con la tarjeta ya revalidada es el desenlace correcto). El foco, Escape=cancelar y `role="alertdialog"` los da Radix.

**Alternativas descartadas**: *`Dialog` normal*: rompe la familia destructiva; *confirmación reforzada tecleando el nombre*: explícitamente descartada en clarify (texto estático); *montar el diálogo a nivel del grid*: permitido pero innecesario — la tarjeta es catálogo estable (misma razón que 020/008); *icono en el ítem del menú*: los ítems existentes no llevan icono; se mantiene la consistencia (la iconografía del ítem queda: sin icono).

## 6. Aislamiento e2e: cuenta sacrificial creada por SQL dentro de la spec (cero cambios de seed)

**Decisión**: la e2e nueva (`e2e/eliminar-cuenta.spec.ts`, posición alfabética 10 de 26, entre `edicion-movimientos` y `etiquetas-inactivas`) **crea su cuenta sacrificial por SQL directo** (`@libsql/client` sobre `file:./e2e.sqlite`, precedente `wipeAccount1State` de `ahorro-movimiento.spec.ts:78`): miembro «Miembro C» + cuenta personal + 2 movimientos (p. ej. `2027-08`, combinación libre de la BD determinista) + 1 config de ingreso regular con su registro de mes. El flujo UI (⋮ → diálogo → confirmar) la elimina; un **teardown idempotente en `afterAll`** (SQL por claves naturales: miembro «Miembro C», su cuenta y todo lo colgante) garantiza la limpieza aunque un test falle a mitad.

**Rationale**: es la única estrategia que satisface las tres condiciones a la vez:
1. **Las 26 specs existentes no cambian**: las 9 previas (a–d…) nunca ven la cuenta (solo existe durante la spec nueva); las 16 posteriores la ven ya eliminada. `panel-cuentas.spec.ts` N1 (`toHaveCount(3)`, única spec que congela el contenido exacto del panel) y `renombrado-cuentas-miembros.spec.ts` R5 siguen en verde **sin re-anclaje**.
2. **El seed del repo no cambia**: `SEED_ACCOUNTS`/`SEED_MEMBERS` siguen siendo las 3 cuentas reales de la unidad familiar (`seed-data.ts`) — una cuenta extra sembrada contaminaría la BD **de desarrollo real** del propietario (el «ruido» que esta feature elimina) y forzaría el re-anclaje del panel.
3. **La cascada se prueba con datos reales en BD**: movimientos + config + registro de mes colgando de la cuenta, borrados por la vía de producción (UI), con verificación de 404 en URL directa e integridad de las demás cuentas (FR-008).

**Alternativas descartadas**:
- *4.ª cuenta sembrada dedicada* (la que la spec Edge Case anticipaba): rompe N1 (re-anchor a 4) y contamina dev/prod con una cuenta de pruebas permanente; además obliga a auditar `resumen-global` (`memberRows` derivan de movimientos — seguro —, pero exige verificación) y a cada lector agregado futuro. Descartada: el SQL efímero es estrictamente superior.
- *Ordenar la spec al final del run* (vía nombre `zz-…`): frágil (el orden alfabético es una convención implícita, no un contrato), renombra la spec fuera de la convención de nombres y sigue tocando el seed. Descartada (la propia spec ya la tildaba de «frágil»).
- *Eliminar una cuenta del seed (1, 2 o 3)*: destruye el estado global para todas las specs posteriores (borrado global de la cuenta, todos los meses). Imposible con BD compartida determinista.

**Detalles verificados para la e2e**: `pretest:e2e` recrea la BD desde cero (migraciones + seed) en cada run; el panel `/` es dinámico por render (`connection()`), así que la fila SQL es visible en la siguiente navegación; la spec trabaja en `2027-08` (libre: las specs existentes usan 2024-01/03, 2025-*, 2026-*, 2027-01/03/04/06/07 y meses en curso); el 404 de URL directa ya se asserts en `pagina-cuenta.spec.ts` P6 para ids inválidos (paridad de literal).

## 7. Blast radius del puerto extendido y de los ⋮ (verificado)

- **Fakes de `AccountRepository` en tests de aplicación** (10 ficheros, `grep AccountRepository *.test.ts`): añaden `deleteCascade` stub — mecánico, garantizado por typecheck (proyecto `node` de Vitest).
- **`account-card-grid.test.tsx`** (jsdom): congela el array de ítems de ambos menús (`getAllByRole("menuitem")` a texto exacto) → gana «Eliminar cuenta…» al final; la fixture local de 3 cuentas no depende del seed.
- **`DrizzleAccountRepository`**: único adaptador del puerto (una sola implementación productiva).
- **Consumidores de solo lectura** (`/`, `/import`, `/accounts/[id]`, `/summary`, `/annual`, informe): sin cambios — leen por puertos existentes y recalculan por construcción al desaparecer los movimientos (FR-006 «gratis»: agregados derivados).
- **Materializadores** (018/019/021/023/033): solo se disparan desde la página de cuenta; con la cuenta eliminada no vuelven a ejecutarse sobre ella (ADR 0016/0017). Las configs de aportación de OTRAS cuentas no se tocan al eliminar la común (FR-004): el materializador escribe en la cuenta personal de cada config, no en la común.

## 8. Documentación y ADR (FR-009)

- **ADR nuevo**: `docs/architecture/adr/0026-eliminacion-cuenta-fisica-cascada.md` — siguiente número monotónico (máximo existente 0025; el hueco 0021 es histórico y no se rellena). Registra: excepción consciente al precedente «el histórico siempre se conserva» (008/004), cascada atómica en una tx vía método de puerto, alcance sin guardas.
- **AGENTS.md**: bloque de convención «Eliminación de cuentas (037)» (⋮ + AlertDialog estático + cascada en tx + cuenta sacrificial SQL en e2e).
- **Roadmap** (`specs/001-family-wallet/spec.md`): fila 037 → Completada con nota de cierre (ya existe como «En curso (spec Draft)»).
- **`docs/architecture/diagrams/`**: la implementación extiende los diagramas de diseño del plan reutilizándolos como base (convención del repo; p. ej. amend de `panel-cuentas-sequence.md`).

## 9. Matriz de cobertura de tests (FR-008 / SC-005)

| Nivel | Fichero | Qué congela |
|---|---|---|
| Aplicación (node) | `src/application/account/DeleteAccount.test.ts` | `AccountNotFoundError` si no existe; `deleteCascade(entity)` si existe (personal y shared); sin guardas |
| Infra (node, libsql `:memory:` + migraciones) | `DrizzleAccountRepository.test.ts` (extensión) | cascada completa: movimientos + 3 configs + `*_months` + cuenta + miembro desaparecen; la otra cuenta íntegra; shared no toca miembros; enlaces blandos `movement_id` limpiados con su registro |
| Action (node) | `src/infrastructure/primary/actions/delete-account.action.test.ts` | éxito + `revalidatePath("/", "layout")`; Zod; `AccountNotFoundError` → revalida + mensaje; error genérico sin fuga |
| Componente (ui, jsdom) | `delete-account-dialog.test.tsx` | textos estáticos por tipo; cancelar/Escape sin action; FormData `accountId`; éxito → close + toast; error → close + toast; «Eliminando…» disabled |
| Componente (ui, jsdom) | `account-card-grid.test.tsx` (extensión) | ítem «Eliminar cuenta…» último + separador en ambos menús; abre el diálogo; estado vacío con `accounts=[]` |
| E2E (Playwright) | `e2e/eliminar-cuenta.spec.ts` | flujo crítico completo con cuenta sacrificial SQL + teardown idempotente (§6) |

## 10. Puntos NEEDS CLARIFICATION — resueltos

Ninguno queda abierto: el Technical Context del plan arranca sin desconocidos (stack, patrones, precedentes y riesgos verificados contra código en §1–§9). Las decisiones de la spec (cascada física, sin guardas, texto estático) llegan cerradas de clarify (2026-12-06) y este research las traduce a diseño sin abrir nuevas dudas.
