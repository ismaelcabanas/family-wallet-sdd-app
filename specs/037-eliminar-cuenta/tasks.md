---

description: "Task list for feature 037 implementation"
---

# Tasks: Eliminación de cuentas

**Branch**: `feature/037-eliminar-cuenta` | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

**Input**: Design documents from `/specs/037-eliminar-cuenta/`

**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/ui-contract.md ✅, contracts/delete-account-action.md ✅, quickstart.md ✅

**Tests**: REQUERIDOS por FR-008/SC-005 (caso de uso con dobles, integración del repositorio contra libsql `:memory:` con las migraciones de `drizzle/`, action con el caso de uso mockeado, componentes jsdom con la action mockeada, e2e propia del flujo crítico — matriz de cobertura research §9; constitución III). Co-localizados junto al SUT (`*.test.ts(x)`, AGENTS.md «Tests»).

**Organization**: Una única user story pequeña (US1, P1 — constitución II, sin excepción de agrupación): eliminar una cuenta desde el menú ⋮ de su tarjeta y verla desaparecer del panel. Superficie de cambio (plan «Project Structure»): **4 ficheros productivos nuevos** (caso de uso, action, diálogo, e2e) + **amends** (puerto `AccountRepository`, `DrizzleAccountRepository`, `account-card-grid.tsx`, ADR, diagrama, AGENTS.md, roadmap). Dominio, esquema, migraciones, seed, páginas (`/`, `/accounts/[accountId]`, `/import`, `/summary`, `/annual`, `/reports`): **intactos** (FR-006 por construcción; no existe migración `0010`).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Paralelizable (ficheros distintos, sin dependencias de tareas incompletas)
- **[Story]**: US1 (única historia de la feature)
- Todas las tareas incluyen ruta exacta de fichero

## Path Conventions

- Monolito Next.js (App Router): `src/` en la raíz del repositorio; e2e en `e2e/`; docs vivos en `docs/architecture/`; roadmap maestro en `specs/001-family-wallet/spec.md`.

---

## Phase 1: Setup (Línea base)

**Purpose**: Confirmar línea base verde y la rama feature antes de tocar código (paridad 036 T001–T002).

- [X] T001 Verificar línea base verde ejecutando `npm run lint && npm run typecheck && npm run test` (todo debe pasar antes de cualquier cambio; la suite e2e completa se valida en Phase 4)
- [X] T002 Confirmar la rama `feature/037-eliminar-cuenta` activa y el árbol limpio (creada por la extensión git de Spec Kit; sin migraciones, cambios de esquema ni de seed en esta feature)

**Checkpoint**: Repositorio en verde y rama feature activa; se puede empezar la implementación.

---

## Phase 2: Foundational (Puerto `deleteCascade` + cascada Drizzle — bloquea toda la US)

**Purpose**: El contrato del puerto y su implementación transaccional: **un único método** `deleteCascade(account: Account)` cuya semántica es «elimina esta cuenta y todo lo que cuelga de ella, atómicamente» (data-model §3), con el **orden SQL congelado en el adaptador** (research §1). Para mantener el árbol siempre compilando, T003–T007 aterrizan como **un mismo grupo lógico (un commit)**: el amend de la interfaz y sus 11 implementaciones (1 Drizzle + 10 dobles de tests de aplicación) — cambio mecánico garantizado por el typecheck (research §7).

- [X] T003 [P] Amendar el puerto en `src/application/account/AccountRepository.ts`: añadir `deleteCascade(account: Account): Promise<void>` con el contrato congelado (data-model §3) — elimina la cuenta, todos sus movimientos (todos los meses y años), sus configs (ingreso regular, aportación, ahorro), sus registros de meses y, si es personal, su miembro atribuido, en una única transacción todo-o-nada (FR-003/FR-005); recibe la **entidad ya resuelta** (el caso de uso validó existencia; el adaptador consume `account.id` y `account.memberId`); lanza `RangeError` si `account.id === null` (paridad `update`); el orden SQL vive en el adaptador, no aquí
- [X] T004 [P] Implementar `DrizzleAccountRepository.deleteCascade` en `src/infrastructure/db/DrizzleAccountRepository.ts`: una única `db.transaction` (paridad `DrizzleSheetImportRepository.persist`) con deletes explícitos ordenados y congelados (data-model §3.1): 1) `movements` por `account_id`; 2) `regular_income_months` → `regular_incomes` por config de la cuenta; 3) `common_contribution_months` → `common_contributions`; 4) `savings_allocation_months` → `savings_allocations`; 5) `accounts` por `id`; 6) `members` por `account.memberId` **solo si `memberId !== null`**. Los `*_months` se borran explícitamente ANTES que su config (no se confía en la FK `ON DELETE cascade` nunca ejercitada en runtime ni en el `PRAGMA foreign_keys` del driver — research §1); todas las condiciones acotan por `account_id`/`id` (aislamiento FR-004: las demás cuentas no se tocan); guarda `RangeError` si `account.id === null` (paridad `update` de `DrizzleAccountRepository.ts`)
- [X] T005 [P] Añadir el stub `deleteCascade` a los dobles de `AccountRepository` de los tests de cuenta/importación (mecánico, garantizado por typecheck — research §7): `src/application/account/RenameAccount.test.ts`, `src/application/import/BuildSheetImportPreview.test.ts`, `src/application/import/ConfirmSheetImport.test.ts`
- [X] T006 [P] Ídem en los tests de ingreso regular/ahorro: `src/application/regular-income/ConfigureRegularIncome.test.ts`, `src/application/savings/ConfigureSavingsAllocation.test.ts`, `src/application/savings/RegisterManualSavings.test.ts`
- [X] T007 [P] Ídem en los tests de aportación/movimientos: `src/application/common-contribution/ConfigureCommonContribution.test.ts`, `src/application/common-contribution/RegisterManualContribution.test.ts`, `src/application/common-contribution/MaterializeCommonContributions.test.ts`, `src/application/movement/UpdateMovement.test.ts`
- [X] T008 Crear `src/infrastructure/db/DrizzleAccountRepository.test.ts` (nuevo, espejo de `DrizzleSavingsAllocationRepository.test.ts`: `createTestDb()` libsql `:memory:` + migraciones de `drizzle/`, fixtures por tablas de `src/infrastructure/db/schema/`) con la cascada congelada (research §9): **personal completa** — cuenta con movimientos en 2 meses + las 3 configs + sus registros de meses (con enlaces blandos `movement_id` en aportación/ahorro) + su miembro → tras `deleteCascade` desaparece todo, incluidos los enlaces blandos con sus filas de registro (sin huérfanos, FR-006); **shared** — la cuenta común desaparece con sus movimientos y **ningún miembro se toca**; **aislamiento** — otra cuenta personal con movimientos/configs/registros queda 100 % íntegra tras eliminar la primera (FR-004/SC-002); **guarda** — `RangeError` con entidad `id === null`; la atomicidad todo-o-nada vive en la `db.transaction` (paridad `DrizzleSheetImportRepository.test.ts:136`)

**Checkpoint**: Puerto + cascada verificados en integración; typecheck verde con el grupo lógico T003–T007 completo. La frontera y la UI pueden empezar.

---

## Phase 3: User Story 1 - Eliminar una cuenta para dejar de gestionarla (Priority: P1) 🎯 MVP

**Goal**: La vía completa de usuario: ⋮ de la tarjeta del panel → diálogo de confirmación estático informado (FR-002) → action → `DeleteAccount` → cascada → la tarjeta desaparece sin recarga manual con `revalidatePath("/", "layout")` (FR-006), con el resto de cuentas íntegro (FR-004/FR-005).

**Independent Test** (spec US1): elegir «Eliminar cuenta» en el menú ⋮ de una tarjeta del panel, confirmar el diálogo y verificar que la tarjeta desaparece sin recarga manual, que las demás cuentas conservan movimientos, configs y KPIs intactos, y que las vistas restantes (panel, importación, agregados) quedan coherentes con el borrado en cascada de FR-003 (quickstart Q1–Q3).

- [ ] T009 [US1] Crear el caso de uso `src/application/account/DeleteAccount.ts` con su test co-localizado `src/application/account/DeleteAccount.test.ts` (node, doble del puerto). `execute(id: AccountId): Promise<void>` (data-model §2): `accounts.findById(id)` → `null` ⇒ lanza `AccountNotFoundError` → `accounts.deleteCascade(account)` con la entidad resuelta; **sin guardas** de negocio (FR-004: cualquier cuenta, incluida la común); espejo de forma de `src/application/account/RenameAccount.ts`. Tests: cuenta inexistente → `AccountNotFoundError` y `deleteCascade` nunca llamado; personal existente → `deleteCascade` recibe la entidad hidratada; shared existente → ídem (congela el alcance sin guardas)
- [ ] T010 [US1] Crear la action `src/infrastructure/primary/actions/delete-account.action.ts` con su test co-localizado `src/infrastructure/primary/actions/delete-account.action.test.ts` (patrón `delete-movement.action.test.ts`: `vi.hoisted` + `vi.mock("@/application/account/DeleteAccount")` + `vi.mock("next/cache")` + `vi.mock("@/infrastructure/db/client")`). `"use server"`; `DeleteAccountState = { status: "idle" } | { status: "success"; message: string } | { status: "error"; message: string }` (sin `values`: no hay campos visibles); Zod `z.object({ accountId: z.coerce.number().int().positive() })` sobre `formData.get("accountId")`; instancia del caso de uso a nivel de módulo (paridad rename); efectos congelados (contracts/delete-account-action.md §2): éxito → `revalidatePath("/", "layout")` + `{ status: "success", message: "Cuenta eliminada" }`; `AccountNotFoundError` → **revalida también** (doble envío idempotente) + `{ status: "error", message: "La cuenta seleccionada no existe." }`; Zod/error genérico → «No se ha podido eliminar la cuenta. Inténtalo de nuevo.» sin revalidar y sin fuga de detalles. Tests: éxito + revalidación exacta; `accountId` inválido («abc», «0», «-1», «») sin ejecutar el caso de uso ni revalidar; `AccountNotFoundError` → revalida + mensaje del dominio; error inesperado → mensaje genérico sin fuga
- [ ] T011 [US1] Crear el diálogo `src/infrastructure/primary/ui/delete-account-dialog.tsx` con su test co-localizado `src/infrastructure/primary/ui/delete-account-dialog.test.tsx` (jsdom; patrón `delete-movement-dialog.test.tsx`: `vi.mock("../actions/delete-account.action")` + mocks de los toasts de `sonner`). `AlertDialog` de la familia destructiva (plantilla canónica `delete-movement-dialog.tsx`): `AlertDialogTitle` «Eliminar cuenta»; descripción estática **solo condicional por `account.type`** con los textos exactos congelados del ui-contract §2.2 (personal: movimientos de todos los meses y años + configs de ingreso/aportación/ahorro + su miembro; común: solo movimientos; ambas: recálculo de los resúmenes e irreversibilidad) con `<ul>`/`<li>` semánticos e interpolación del nombre mostrado del DTO; pie: `AlertDialogCancel` «Cancelar» (`disabled={isPending}`) + `<form action={formAction}>` con `<input type="hidden" name="accountId" value={account.id} />` y `Button type="submit" variant="destructive"` «Eliminar» / «Eliminando…» en pending (`disabled`); `useActionState(deleteAccount, { status: "idle" })` (FR-007); efecto de resultado: éxito → `onClose()` + `toast.success`; error → `onClose()` + `toast.error` (sin error inline — familia delete-movement: el desenlace correcto es cerrar con la tarjeta ya revalidada). Tests: textos estáticos por tipo; cancelar/Escape/clic fuera → `onClose` sin submit de la action; submit envía el `FormData` con `accountId`; éxito → cierre + `toast.success` «Cuenta eliminada»; error → cierre + `toast.error` con el mensaje; pending → «Eliminando…» y botones deshabilitados
- [ ] T012 [US1] Amendar `src/infrastructure/primary/ui/account-card-grid.tsx` con su test `src/infrastructure/primary/ui/account-card-grid.test.tsx` (jsdom): ítems congelados (ui-contract §1.1) — `DropdownMenuSeparator` + `DropdownMenuItem variant="destructive"` «Eliminar cuenta…» como **último ítem** de AMBOS menús ⋮ (`AccountSettingsMenu` personal y `CommonAccountMenu` común), `onSelect={() => setDeleteOpen(true)}` (cierra el menú y abre el diálogo; el trigger ⋮ `relative z-10` sobre el stretched-link sigue sin navegar jamás); montaje condicional `{deleteOpen ? <DeleteAccountDialog account={account} onClose={() => setDeleteOpen(false)} /> : null}` **dentro de la tarjeta** (excepción documentada 020/008 de «diálogos por fila»: la tarjeta es catálogo estable; instancia fresca por apertura); **estado vacío**: con `accounts.length === 0` renderizar `<p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">No queda ninguna cuenta por gestionar.</p>` en lugar del `<ul aria-label="Cuentas">` (ui-contract §3; `src/app/page.tsx` intacto). Tests: arrays de ítems por texto exacto en ambos menús (regresión de los ítems existentes de 008/020); el ítem abre el diálogo; estado vacío con `accounts=[]`
- [ ] T013 [US1] Ejecutar `npm run lint && npm run typecheck && npm run test` y verificar todo en verde (SC-005 parcial), incluida la regresión completa: casos de uso de cuenta, actions, diálogos y grid existentes, y las suites de las features previas (las e2e llegan en Phase 4)

**Checkpoint**: US1 funcional de extremo a extremo por la vía local: ⋮ → confirmación → cascada → tarjeta desaparecida y URL directa 404 (esc. 1–5; quickstart Q1–Q3 con `npm run dev`).

---

## Phase 4: E2E del flujo crítico (FR-008, constitución III)

**Purpose**: E2e propia con **cuenta sacrificial creada por SQL dentro de la spec** (research §6) — cero cambios de seed y las 26 specs existentes **sin re-anclaje**: las 9 previas nunca la ven (solo existe durante la spec nueva, posición alfabética entre `edicion-movimientos` y `etiquetas-inactivas`), y las 16 posteriores la ven ya eliminada (`panel-cuentas.spec.ts` N1 `toHaveCount(3)` y `renombrado-cuentas-miembros.spec.ts` R5 siguen en verde).

- [ ] T014 [P] [US1] Crear `e2e/eliminar-cuenta.spec.ts` (serial dentro del fichero; SQL directo con `@libsql/client` sobre `file:./e2e.sqlite`, precedente `wipeAccount1State` de `e2e/ahorro-movimiento.spec.ts:78`): **beforeAll** crea la cuenta sacrificial — miembro «Miembro C», su cuenta personal, 2 movimientos en `2027-08` (combinación libre de la BD determinista) y 1 config de ingreso regular con su registro de mes; **E1 happy path** — `/` muestra 4 tarjetas → ⋮ de «Cuenta de Miembro C» → «Eliminar cuenta…» → diálogo con el texto estático (alcance + irreversibilidad) → «Eliminar» → toast «Cuenta eliminada» y la tarjeta desaparece **sin recarga manual** (vuelta a 3 tarjetas); **E2** — la URL directa `/accounts/{id}` de la cuenta eliminada muestra el 404 «cuenta no encontrada» (paridad de literal con `pagina-cuenta.spec.ts` P6); **E3 integridad** — las 3 tarjetas del seed siguen en el panel y el selector de `/import` ya no ofrece «Cuenta de Miembro C» (esc. 3/5); **afterAll teardown idempotente** por claves naturales (miembro «Miembro C», su cuenta y todo lo colgante) aunque el test falle a mitad
- [ ] T015 [US1] Ejecutar `npm run test:e2e` completo y verificar las 27 specs en verde (SC-005): la nueva `eliminar-cuenta` y las 26 existentes **sin cambios esperados** (ajustar solo si un literal afectado lo exigiese)

**Checkpoint**: Flujo crítico cubierto end-to-end sobre BD determinista con aislamiento por cuenta sacrificial (SC-001/SC-003/SC-004).

---

## Phase 5: Polish & Cross-Cutting Concerns (FR-009, DoD constitución III)

**Purpose**: Documentación viva en el mismo cambio: ADR de la excepción consciente, convención en AGENTS.md, roadmap y diagrama de secuencia; validación manual del quickstart y gates totales.

- [ ] T016 [P] Crear `docs/architecture/adr/0026-eliminacion-cuenta-fisica-cascada.md` (siguiente número monotónico — máximo existente 0025, el hueco 0021 histórico no se rellena; research §8): excepción consciente y documentada al precedente «el histórico siempre se conserva» (008/004), decidida por el propietario el 2026-12-06; cascada física atómica en una `db.transaction` vía método de puerto (`deleteCascade`, paridad `retagMovements` 029 / `CategoryRepository.delete` 026); alcance sin guardas (FR-004)
- [ ] T017 [P] Amendar `docs/architecture/diagrams/panel-cuentas-sequence.md` con la rama de eliminación (base: el diagrama de secuencia de plan.md «Diagramas de diseño», reutilizado como base — convención del repo)
- [ ] T018 [P] Amendar `AGENTS.md` — bloque de convención «Eliminación de cuentas (037)»: ítem ⋮ con separador y `variant="destructive"` como último ítem de ambos menús, `AlertDialog` estático por tipo montado dentro de la tarjeta, `DeleteAccount` → `deleteCascade` (tx de deletes ordenados, orden congelado data-model §3.1), revalidación layout en éxito y en not-found, cuenta sacrificial SQL en e2e con teardown idempotente y referencia al ADR 0026
- [ ] T019 [P] Marcar la fila `037-eliminar-cuenta` como **Completada** en el roadmap maestro `specs/001-family-wallet/spec.md` con nota de cierre (FR-009)
- [ ] T020 Validar manualmente los escenarios Q1–Q5 de `specs/037-eliminar-cuenta/quickstart.md` con `npm run db:migrate && npm run db:seed && npm run dev` (**advertencia**: la eliminación es física e irreversible sobre la BD usada — sacrificar datos prescindibles o respaldar `db.sqlite` antes, quickstart §Prerrequisitos); dejar el estado limpio al terminar
- [ ] T021 Ejecutar los gates completos `npm run lint && npm run typecheck && npm run test && npm run test:e2e` y verificar todo en verde (SC-005, DoD)

**Checkpoint**: ADR, AGENTS.md, roadmap, diagrama y quickstart sincronizados con la implementación; feature entregada.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Sin dependencias — empezar inmediatamente.
- **Foundational (Phase 2)**: Depende de Phase 1. **Bloquea toda la US** (T009 consume el puerto ampliado). T003–T007 forman un grupo lógico atómico (un commit, árbol siempre compilando: interfaz + sus 11 implementaciones); T008 después de T004.
- **US1 (Phase 3)**: Depende de Phase 2. T009 → T010 → T011 → T012 (cadena de imports: caso de uso → action → diálogo → grid; cada tarea aterriza con el árbol en verde); T013 cierra la fase.
- **E2E (Phase 4)**: Depende de Phase 3 completa (T012 imprescindible: vía ⋮ + diálogo en el grid).
- **Polish (Phase 5)**: T016–T019 (docs) paralelizables con Phase 4 (ficheros distintos); T020–T021 al final.

### User Story Dependencies

- **US1 (P1, única)**: Sin dependencias entre historias (constitución II: una sola US). Independientemente testable por capas (matriz research §9) y vía quickstart Q1–Q5; el MVP de la feature es la propia US1 completa (Phase 1–4).

### Within User Story 1

- Puerto y cascada (Phase 2): T003 ∥ T004 ∥ T005 ∥ T006 ∥ T007 (grupo atómico) → T008.
- Cadena de frontera (Phase 3): T009 → T010 → T011 → T012 (cada paso compila) → T013.
- E2E (Phase 4): T014 → T015.
- Gates: T013 antes de abrir Phase 4; T015/T021 cierran.

### Parallel Opportunities

- T003 ∥ T004 ∥ T005 ∥ T006 ∥ T007 (ficheros distintos, contrato congelado — un mismo commit)
- T014 (e2e nueva) ∥ T016 ∥ T017 ∥ T018 ∥ T019 (docs, ficheros distintos)
- T016 ∥ T017 ∥ T018 ∥ T019 (documentación)

---

## Parallel Example: User Story 1

```bash
# Foundational — en paralelo, un mismo commit (ficheros distintos, contrato congelado):
Task: "T003 deleteCascade en src/application/account/AccountRepository.ts"
Task: "T004 Cascada transaccional en src/infrastructure/db/DrizzleAccountRepository.ts"
Task: "T005/T006/T007 stubs en los dobles de AccountRepository de src/application/**"

# E2E + docs — en paralelo (ficheros distintos):
Task: "T014 e2e/eliminar-cuenta.spec.ts (cuenta sacrificial SQL × 2027-08)"
Task: "T016 ADR 0026 en docs/architecture/adr/"
Task: "T018 AGENTS.md (bloque Eliminación de cuentas 037)"

# Docs — en paralelo (ficheros distintos):
Task: "T017 Diagrama panel-cuentas-sequence.md"
Task: "T019 Roadmap: fila 037 Completada"
```

---

## Implementation Strategy

### MVP First (US1 = feature completa)

1. Phase 1: línea base verde y rama feature
2. Phase 2: puerto + cascada Drizzle + dobles (grupo atómico) + tests de integración
3. Phase 3: caso de uso → action → diálogo → grid (cadena en verde) + gate unitario
4. **STOP and VALIDATE**: Independent Test de la US con `npm run dev` (quickstart Q1–Q3: eliminación con cascada, cancelación sin efecto, integridad del resto)
5. Phase 4: e2e con cuenta sacrificial + suite e2e completa (27 specs)
6. Phase 5: ADR/AGENTS/roadmap/diagrama + quickstart Q1–Q5 + gates totales

### Incremental Delivery

- Feature de una sola US (constitución II): el valor de usuario llega al terminar T012 — la tarjeta se elimina desde el panel con confirmación informada y el resto queda íntegro; Phase 4 asegura el flujo crítico end-to-end y Phase 5 cierra el DoD.

### Parallel Team Strategy

- Para 1 desarrollador (real): secuencial por bloques con los [P] internos como confirmaciones atómicas. Con varios: el grupo T003–T007 se reparte por ficheros (un commit conjunto); las docs T016–T019 en paralelo con la e2e de Phase 4.

---

## Notes

- [P] tasks = ficheros distintos, sin dependencias de tareas incompletas
- **Árbol siempre compilando**: T003–T007 aterrizan como un mismo grupo lógico (interfaz + sus 11 implementaciones, cambio mecánico garantizado por el typecheck); la cadena T009 → T012 añade cada capa sobre la anterior sin periodos rojos
- **Dominio, esquema, migraciones, seed y páginas intactos**: no existe migración `0010`; el 404 de la URL directa (`notFound()` vigente), la desaparición del selector de `/import` y el recálculo de `/summary`, `/annual` e informe son gratis por construcción al desaparecer los movimientos (FR-006, data-model §5); las etiquetas son globales y jamás se tocan
- **Sin guardas por diseño** (FR-004, decisión del propietario): la única validación es la existencia (`AccountNotFoundError`, re-validada en cada envío — doble envío idempotente vía revalidación en el camino de error)
- **e2e sin re-anclaje**: la cuenta sacrificial solo existe durante `eliminar-cuenta.spec.ts` (research §6); `workers: 1` con orden alfabético sobre `e2e.sqlite` determinista; combinación exclusiva Miembro C × 2027-08
- Commit after each task or logical group (Conventional Commits, en español el enunciado cuando aporte claridad)
