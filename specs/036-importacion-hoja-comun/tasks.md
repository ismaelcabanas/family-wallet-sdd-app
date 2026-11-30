---

description: "Task list for feature 036 implementation"
---

# Tasks: Importación de la hoja mensual de la cuenta común

**Branch**: `feature/036-importacion-hoja-comun` | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

**Input**: Design documents from `/specs/036-importacion-hoja-comun/`

**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/sheet-structures.md ✅, contracts/import-sheet-action.md ✅, quickstart.md ✅

**Tests**: REQUERIDOS por FR-011 (unitarios de parseo y mapeo con fixtures derivados de la muestra real, casos de uso con dobles, action mockeada, componente jsdom en regresión, e2e propia y re-anclaje de las de 028; constitución III). Co-localizados junto al SUT (`*.test.ts(x)`, AGENTS.md «Tests»).

**Organization**: Una única user story pequeña (US1, P1 — constitución II, sin excepción): subir el CSV de la hoja mensual de la cuenta común, previsualizar y confirmar. Superficie de cambio (plan «Project Structure»): **amend del módulo 028, sin ficheros de código nuevos salvo la e2e propia** — parser parametrizado (`PERSONAL_SHEET_COLUMNS`/`COMMON_SHEET_COLUMNS` + `sheetColumnsForAccountType`), `PlanInput.variant: AccountType` en el núcleo puro, derivación de la variante en `BuildSheetImportPreview`/`ConfirmSheetImport` (firmas sin cambios), resolución de cuenta antes de parsear en `importSheetAction`, re-anclaje de `e2e/importacion-excel.spec.ts` y e2e nueva `importacion-hoja-comun.spec.ts`. Dominio, esquema, migraciones, seed, puerto, adaptador Drizzle, DTOs, página y wizard: **intactos** (FR-008).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Paralelizable (ficheros distintos, sin dependencias de tareas incompletas)
- **[Story]**: US1 (única historia de la feature)
- Todas las tareas incluyen ruta exacta de fichero

## Path Conventions

- Monolito Next.js (App Router): `src/` en la raíz del repositorio; e2e en `e2e/`; docs vivos en `docs/architecture/`; roadmap maestro en `specs/001-family-wallet/spec.md`.

---

## Phase 1: Setup (Línea base)

**Purpose**: Confirmar línea base verde y la rama feature antes de tocar código (paridad 028 T001–T002).

- [ ] T001 Verificar línea base verde ejecutando `npm run lint && npm run typecheck && npm run test` (todo debe pasar antes de cualquier cambio; las suites de 028 están en verde)
- [ ] T002 Confirmar la rama `feature/036-importacion-hoja-comun` activa y el árbol limpio (creada por la extensión git de Spec Kit)

**Checkpoint**: Repositorio en verde y rama feature activa; se puede empezar la implementación.

---

## Phase 2: Foundational (Motor por variante — bloquea toda la US)

**Purpose**: Los dos amend del motor compartido por previsualizar y confirmar: el **parser parametrizado** (dos estructuras congeladas, selección por tipo de cuenta — FR-002) y el **núcleo puro con `variant`** (mapeo, dialecto `D/M/YYYY`, exclusiones y política de importe vacío — FR-003/FR-004/FR-005). Cada tarea deja el árbol compilando: la llamada vigente de la action se puentea con la estructura personal hasta T006, y los casos de uso derivan `variant` en el mismo cambio que el núcleo lo exige.

- [ ] T003 [P] Parametrizar el parser en `src/infrastructure/primary/actions/sheet-csv.ts`: renombrar `SHEET_COLUMNS` → `PERSONAL_SHEET_COLUMNS` (13 columnas de 028, intactas) y añadir `COMMON_SHEET_COLUMNS` congelada con la muestra real de 2026-11-30 (7 primeras idénticas + `Gastos Alimentación`, `Recibos Hogar`, `Gastos Hipoteca`, `Gastos Colegio`, `Gastos Coche`, `Otros Gastos`), el selector `sheetColumnsForAccountType(accountType: AccountType): readonly string[]` (import de `src/domain/account/AccountType.ts`) y `parseSheetCsv(text: string, expectedColumns: readonly string[])` — la cabecera se valida con coincidencia exacta (trim por celda, 13 columnas) contra `expectedColumns`; el estado máquina RFC 4180, BOM, filas vacías y numeración quedan intactos. Sustituir el mensaje de estructura por «La estructura del fichero no coincide con la esperada para la cuenta seleccionada (cabecera de 13 columnas de la hoja mensual).» (amend del contrato 028, único para ambas variantes, contracts/sheet-structures.md §3). Actualizar la única llamada vigente en `src/infrastructure/primary/actions/import-sheet.action.ts` a `parseSheetCsv(await input.file.text(), sheetColumnsForAccountType("personal"))` (comportamiento 028 conservado hasta T006) y el ripple de `src/infrastructure/primary/actions/import-sheet.action.test.ts` (import `PERSONAL_SHEET_COLUMNS` + nueva aserción del mensaje de estructura). Ampliar `src/infrastructure/primary/actions/sheet-csv.test.ts`: cabecera personal esperada → ok; cabecera común esperada → ok; **rechazo cruzado en ambas direcciones** (hoja común con `personal` y hoja personal con `shared` → nuevo mensaje de estructura); cabecera renombrada → error; regresión RFC 4180 de 028 (comillas escapadas, comas embebidas, CRLF/LF, BOM, filas vacías descartadas, filas con ≠13 celdas pasan al núcleo, cero filas → «El fichero no contiene movimientos.»)
- [ ] T004 [P] Ampliar el núcleo puro con la variante en `src/application/import/sheet-import-plan.ts`: `PlanInput.variant: AccountType` **requerido, sin default** (import de `src/domain/account/AccountType.ts`; el compilador obliga a cada llamada a declarar el dialecto) y constantes por variante congeladas: `SHARED_TYPE_MAPPING` (`Gasto` → `{type: "expense", nature: "shared"}`, `Ingreso` → `{type: "income", nature: null}`; cualquier otro valor → error de fila «El tipo de transacción "{type}" no se reconoce.») y patrón de fecha `^(\d{1,2})/(\d{1,2})/(\d{4})$` → ISO con zero-padding + pertenencia al mes. La clasificación por fila bifurca en los 4 puntos congelados (data-model §2.2–§2.3): **común** — nº columnas → **importe vacío (tras trim, con o sin fecha) → `ignored` «gasto previsto sin importe»** → mapeo `Gasto`/`Ingreso` → fecha `D/M/YYYY` (guion/ISO/texto → «La fecha "{raw}" no tiene el formato esperado (día/mes/año, p. ej. 15/11/2026).»; otro mes → «La fecha "{raw}" no pertenece al mes seleccionado.»; vacía → `${month}-01`) → importe → nota → etiqueta → `Movement.create`; **personal** — dialecto ISO, tabla de 4 tipos, exclusiones «Aportación Común»/«Ahorro» e importe vacío → error de fila, **intactos** (regresión 028). Actualizar en el mismo cambio `src/application/import/BuildSheetImportPreview.ts` y `src/application/import/ConfirmSheetImport.ts` para pasar `variant: account.type` a `buildSheetImportPlan` (firmas de entrada y DTOs sin cambios; mantiene el typecheck verde). Ampliar `src/application/import/sheet-import-plan.test.ts` con la suite de la variante `"shared"` (fixtures derivados de la muestra real, research §10): `Gasto` → shared / `Ingreso` → ingreso / tipos no reconocidos (`Gasto Común`, `Gasto Fijo`, `Ahorro`) → error; fecha `D/M/YYYY` con 2 y 1 dígitos, vacía → día 1, **guion e ISO → error de dialecto**, otro mes → error, `31/2/2026` → error de dominio (calendario real); **importe vacío → ignorada** («gasto previsto sin importe», con y sin fecha, no bloquea); importe con céntimos («138.67» → 13867); etiqueta activa case-insensitive / desactivada → error / nueva en la genérica con dedupe; totales (gastos → `sharedExpenseCents`, `personalExpenseCents` a 0); y la regresión de la variante `"personal"` (suite 028 + `variant: "personal"` en todos los inputs)
- [ ] T005 Ampliar los tests de los casos de uso con la variante compartida: `src/application/import/BuildSheetImportPreview.test.ts` (los dobles de cuenta ya exponen `type` — data-model §2.5) — con la cuenta `type: "shared"` la variante fluye al DTO: gastos detectados con `nature: "shared"`, filas sin importe como `ignored` con reason «gasto previsto sin importe», `totals.personalExpenseCents` a 0; y `src/application/ConfirmSheetImport.test.ts` — cuenta shared → `persist` recibe los movimientos con naturaleza compartida y `{status: "imported"}`; plan con errores o 0 movimientos → `{status: "invalid"}` sin llamar `persist` (regresión 028)

**Checkpoint**: Motor por variante en verde (parser, núcleo y casos de uso); `DrizzleSheetImportRepository` intacto (variante-agnóstico, consume `PlannedMovement` resueltos — sin tarea propia, cubierto por T008/T011). La frontera y las e2e pueden empezar.

---

## Phase 3: User Story 1 - Importar la hoja mensual de gastos de la cuenta común (Priority: P1) 🎯 MVP

**Goal**: La action resuelve la cuenta en servidor antes de parsear y valida la cabecera contra la estructura esperada por tipo de cuenta (rechazo cruzado, FR-002); la variante llega al núcleo desde los casos de uso; la UI no cambia — los literales nuevos («estructura para la cuenta seleccionada», «gasto previsto sin importe», naturaleza «Compartido») son datos que el wizard ya renderiza genéricamente.

**Independent Test** (spec US1): exportar una hoja real de un mes de la cuenta común con fechas normalizadas a `D/M/YYYY`, subirla desde `/import` con «Cuenta común» y el mes, confirmar y verificar en `/accounts/3?month={mes}` los movimientos con fecha, nota, importe, naturaleza compartida y etiqueta correctas, y los totales coincidentes al céntimo con las filas importables de la hoja (SC-001/SC-002); rechazo cruzado y todo-o-nada según esc. 3–4 (SC-003).

- [ ] T006 [US1] Ampliar `src/infrastructure/primary/actions/import-sheet.action.ts` (contracts/import-sheet-action.md §2): tras los guards de Zod/fichero, **resolver la cuenta antes de parsear** — `new DrizzleAccountRepository(db).findById(AccountId(Number(parsed.data.accountId)))` (import `AccountId` de `src/domain/account/AccountId.ts`); `null` → `{ status: "error", message: "Selecciona una cuenta." }` (mismo literal que el mapeo vigente de `AccountNotFoundError`, que se conserva); parsear con `parseSheetCsv(await input.file.text(), sheetColumnsForAccountType(account.type))` — el tipo se resuelve en servidor, nunca llega del cliente (research §7); dispatch preview/confirm, estados, mapeo de errores y `revalidatePath("/", "layout")` solo en éxito: intactos. Ampliar `src/infrastructure/primary/actions/import-sheet.action.test.ts`: mock de `DrizzleAccountRepository` con `findById` (null → «Selecciona una cuenta.» antes de parsear; `{type: "shared"}` → parsea con cabecera común; `{type: "personal"}` → cabecera personal) y **rechazo cruzado** en ambas direcciones con el mensaje de estructura por cuenta; regresión de guards de Zod/fichero y estados preview/imported/invalid
- [ ] T007 [P] [US1] Ampliar `src/infrastructure/primary/ui/import-sheet-wizard.test.tsx` (jsdom, `importSheetAction` mockeada): DTO de previsualización con una fila `ignored` de reason «gasto previsto sin importe» y un gasto con `nature: "shared"` → región «Filas ignoradas» muestra «Fila {n}: gasto previsto sin importe» por el camino genérico, la tabla de detectados muestra naturaleza «Compartido» y «Confirmar importación (N movimientos)» habilitado con 0 errores — sin cambios en `import-sheet-wizard.tsx` ni en `src/app/import/page.tsx` (data-model §6.3, constitución VII)
- [ ] T008 [US1] Ejecutar `npm run lint && npm run typecheck && npm run test` y verificar todo en verde, incluida la regresión completa: dominio, casos de uso, `DrizzleSheetImportRepository` (intacto, variante-agnóstico), actions, wizard y las suites de 028 (SC-004 parcial; las e2e llegan en Phase 4)

**Checkpoint**: US1 funcional por la vía existente: hoja de la común → previsualización informada (ignoradas, fecha a día 1, naturaleza compartida, etiquetas nuevas anunciadas) → confirmación transaccional → movimientos visibles/editables en la página de cuenta (esc. 1–5).

---

## Phase 4: E2E del flujo crítico y re-anclaje de 028 (FR-011, constitución III)

**Purpose**: E2e propia en la combinación verificada libre **Cuenta común · abril 2027** (ranura exclusiva de este spec, corre tras `importacion-excel` por orden alfabético con `workers: 1`, sin lectores de 2027 después — research §9) y re-anclaje de las I1–I3 de 028 a **Cuenta de Miembro A (cuenta 1) · marzo 2027**, que hoy usan «Cuenta común» con hoja personal y tras 036 son rechazo cruzado.

- [ ] T009 [P] [US1] Crear `e2e/importacion-hoja-comun.spec.ts` (serial en el fichero; helpers espejo de `e2e/importacion-excel.spec.ts`, const local de la cabecera común congelada, fichero en buffer por `page.setInputFiles`, **solo categorías del seed** — Hogar, Alimentación, Ocio, Hipoteca, Coche…: sin etiquetas nuevas, no contamina el catálogo global que `jerarquia-etiquetas.spec.ts` verifica después): **H1** happy path — `/import` → Cuenta común + Abril de 2027 → CSV con un `Gasto` fechado en `D/M/YYYY` (p. ej. `2/4/2027`), un gasto sin fecha con importe (→ día 1 del mes), un `Ingreso` y una fila sin importe (→ ignorada) → previsualizar: «{N} movimientos para Cuenta común · Abril de 2027», «Filas ignoradas» con «Fila {n}: gasto previsto sin importe», naturaleza «Compartido» en los gastos detectados, totales → confirmar → «Importación completada» → enlace → `/accounts/3?month=2027-04` con fecha/nota fusionada/importe/naturaleza/etiqueta correctos en el listado agrupado; **H2** fila con fecha en dialecto inválido (guion `11-4-2027` o ISO) → «Filas con error» con «Fila {n}: La fecha "…" no tiene el formato esperado (día/mes/año, p. ej. 15/11/2026).», confirmar deshabilitado y **nada creado** (verificar el listado del mes); **H3** rechazo cruzado — hoja con cabecera personal subida con «Cuenta común» → `role="alert"` «La estructura del fichero no coincide con la esperada para la cuenta seleccionada…», sin previsualización ni altas
- [ ] T010 [P] [US1] Re-anclar `e2e/importacion-excel.spec.ts` a **Cuenta de Miembro A × marzo 2027** (research §9): `selectAccountAndMonth` elige la opción «Cuenta de Miembro A» (nombre derivado, ADR 0020); fixtures personales intactos (sus tipos/naturalezas son válidos en una cuenta personal; `Gasto Común` = gasto compartido pagado desde la personal, semántica 001/002); ajustar aserciones de resumen («{N} movimientos para Cuenta de Miembro A · Marzo de 2027»), nombre del enlace («Ver los movimientos en Cuenta de Miembro A · Marzo de 2027»), URL `/accounts/1?month=2027-03` y las verificaciones de listado de I2/I3 (`/accounts/1?month=2027-03`)
- [ ] T011 [US1] Ejecutar `npm run test:e2e` completo y verificar todas las specs en verde (SC-004): la nueva `importacion-hoja-comun`, la re-anclada `importacion-excel` y el resto **sin cambios esperados** (ajustar solo si un literal afectado lo exigiese)

**Checkpoint**: Flujo crítico de la variante común cubierto end-to-end y flujo 028 re-validado en su nueva combinación (SC-001/SC-003/SC-004).

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Documentación viva en el mismo cambio (FR-012, constitución III DoD). **Sin ADR nuevo** — amend de datos del patrón congelado de 028 (research §11); la familia ADR 0015 de la action ya está aceptada y documentada.

- [ ] T012 [P] Amendar `docs/architecture/diagrams/importacion-hoja-secuencia.md` con la resolución de cuenta y estructura esperada previa al parseo (base: el diagrama de secuencia de plan.md «Diagramas de diseño»; FR-012)
- [ ] T013 [P] Amendar `AGENTS.md` — bloque «Importación de hoja mensual (028)»: dos estructuras congeladas esperadas por tipo de cuenta (`PERSONAL_SHEET_COLUMNS`/`COMMON_SHEET_COLUMNS` + `sheetColumnsForAccountType`, rechazo cruzado), `PlanInput.variant` derivado por los casos de uso (nunca la frontera), dialecto `D/M/YYYY` y filas sin importe ignoradas de la variante común, re-anclaje e2e de 028 y e2e propia de 036 (FR-012)
- [ ] T014 [P] Marcar la fila `036-importacion-hoja-comun` como **Completada** en el roadmap maestro `specs/001-family-wallet/spec.md` con nota de cierre (la importación masiva del histórico sigue siendo feature futura) (FR-012)
- [ ] T015 Validar manualmente los escenarios Q1–Q5 de `specs/036-importacion-hoja-comun/quickstart.md` con `npm run db:migrate && npm run db:seed && npm run dev` (Q1 con la muestra real «Balance 2026.xlsx - Noviembre Común (1).csv» con fechas normalizadas a `D/M/YYYY`; Q2–Q4 con copias editadas; Q5 sobre agregados); dejar el estado limpio al terminar (meses importados de prueba eliminados si procede)
- [ ] T016 Ejecutar los gates completos `npm run lint && npm run typecheck && npm run test && npm run test:e2e` y verificar todo en verde (SC-004, DoD)

**Checkpoint**: Diagramas, AGENTS.md, roadmap y quickstart sincronizados con la implementación; feature entregada.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Sin dependencias — empezar inmediatamente.
- **Foundational (Phase 2)**: Depende de Phase 1. T003 ∥ T004 (ficheros distintos: parser+action-puente vs núcleo+casos de uso); T005 después de T004. **Bloquea toda la US**: action, e2e y re-anclaje dependen del motor por variante.
- **US1 (Phase 3)**: Depende de Phase 2. T006 depende de T003 (firma del parser + selector); T007 depende solo de Phase 2 (DTOs de datos, UI intacta) y es paralelo con T006; T08 tras T003–T007.
- **E2E (Phase 4)**: Depende de Phase 3 completa (T006 imprescindible: estructura esperada por tipo de cuenta). T009 ∥ T010 (ficheros distintos); T011 después de ambas.
- **Polish (Phase 5)**: Depende de todas las anteriores (docs y roadmap reflejan lo implementado).

### User Story Dependencies

- **US1 (P1, única)**: Sin dependencias entre historias (constitución II: una sola US). Independientemente testable vía quickstart Q1–Q5 y las suites por capa; el MVP de la feature es la propia US1 completa (Phase 1–4).

### Within User Story 1

- Motor: T003 ∥ T004 → T005 (la expansión de tests de casos de uso necesita la variante fluyendo).
- Frontera: T006 tras T003; T007 paralelo (test-only, sin cambios de UI).
- E2E: T009 ∥ T010 tras T006; T011 al final de la fase.
- T008 (gate unitario/integración) antes de abrir Phase 4; T016 (gates totales) cierra.

### Parallel Opportunities

- T003 ∥ T004 (motor: parser vs núcleo — sin ficheros compartidos)
- T005 ∥ T006 (tests de casos de uso vs action, ficheros distintos)
- T009 ∥ T010 (e2e nueva vs re-anclaje de 028, ficheros distintos)
- T012 ∥ T013 ∥ T014 (documentación)

---

## Parallel Example: User Story 1

```bash
# Motor — en paralelo (ficheros distintos):
Task: "T003 Parser parametrizado + dos estructuras en src/infrastructure/primary/actions/sheet-csv.ts"
Task: "T004 PlanInput.variant + bifurcaciones del núcleo en src/application/import/sheet-import-plan.ts"

# Frontera y tests — en paralelo (ficheros distintos):
Task: "T006 Action resuelve cuenta antes de parsear en src/infrastructure/primary/actions/import-sheet.action.ts"
Task: "T007 Wizard jsdom con el motivo «gasto previsto sin importe» en src/infrastructure/primary/ui/import-sheet-wizard.test.tsx"

# E2E — en paralelo (ficheros distintos):
Task: "T009 e2e/importacion-hoja-comun.spec.ts (Cuenta común × abril 2027)"
Task: "T010 re-anclaje de e2e/importacion-excel.spec.ts (Cuenta de Miembro A × marzo 2027)"

# Docs — en paralelo (ficheros distintos):
Task: "T012 Diagrama de secuencia importacion-hoja-secuencia.md"
Task: "T013 AGENTS.md (amend del bloque de importación)"
Task: "T014 Roadmap maestro: fila 036 Completada"
```

---

## Implementation Strategy

### MVP First (US1 = feature completa)

1. Phase 1: línea base verde y rama feature
2. Phase 2: motor por variante (parser + núcleo + casos de uso)
3. Phase 3: frontera (action resuelve cuenta) + gate unitario
4. **STOP and VALIDATE**: Independent Test de la US — hoja de la común real previsualizada, confirmada y listada (SC-001/SC-002)
5. Phase 4: e2e propia + re-anclaje de 028 + suite e2e completa (SC-004)
6. Phase 5: diagramas, AGENTS.md, roadmap, quickstart Q1–Q5 y gates totales

### Incremental Delivery

- Feature de una sola US (constitución II): el valor de usuario llega al terminar T006 — la hoja de la cuenta común pasa la validación de estructura, se previsualiza con sus reglas y se importa por la vía 028; Phase 4 asegura el flujo crítico end-to-end y Phase 5 cierra el DoD.

### Parallel Team Strategy

- Para 1 desarrollador (real): secuencial por bloques con los [P] internos como confirmaciones atómicas. Con varios: T003 ∥ T004 en el motor; T005 ∥ T006 en la frontera; T009 ∥ T010 en las e2e — las cadenas no se parten.

---

## Notes

- [P] tasks = ficheros distintos, sin dependencias de tareas incompletas
- **Árbol siempre compilando**: la action puentea con `sheetColumnsForAccountType("personal")` entre T003 y T006 (comportamiento 028 exacto), y los casos de uso derivan `variant: account.type` en el mismo cambio en que el núcleo lo exige (T004) — sin periodos rojos de typecheck
- **La variante nunca la dicta la frontera** (research §3/§7): la action usa el tipo de cuenta solo para elegir la estructura esperada (vía puerto, resuelto en servidor); los casos de uso derivan `variant` de la cuenta que ya resuelven — doble lectura local trivial (SQLite), cada capa autosuficiente
- **Dominio, esquema, migraciones, seed, puerto y adaptador outbound intactos** (FR-008): `Movement.create` sigue siendo la única vía de validación/escritura (con `TagId(-1)` centinela en el núcleo y autoritativa dentro de la tx); `DrizzleSheetImportRepository` consume `PlannedMovement` resueltos, variante-agnóstico
- **UI sin cambios** (data-model §6.3): página `/import` y wizard intactos — los literales nuevos son datos del DTO/resultado que la UI renderiza genéricamente (constitución VII)
- **Sin deduplicación entre importaciones** (FR-010, PoC heredado): la previsualización con totales es la comprobación previa del usuario
- E2E: ficheros propios en buffer, combinaciones exclusivas por spec (028 → Cuenta de Miembro A · 2027-03; 036 → Cuenta común · 2027-04) sobre `e2e.sqlite` determinista con `workers: 1` (orden alfabético, `importacion-excel` antes que `importacion-hoja-comun`); solo categorías del seed para no contaminar el catálogo global
- Commit after each task or logical group (Conventional Commits, en español el enunciado cuando aporte claridad)
