---

description: "Task list for feature 038 implementation"
---

# Tasks: Categoría visible en el chip de etiqueta del listado de movimientos

**Branch**: `feature/038-categoria-en-listado` | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

**Input**: Design documents from `/specs/038-categoria-en-listado/`

**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/ui-contract.md ✅, quickstart.md ✅

**Tests**: REQUERIDOS por FR-006/SC-006 (repositorio contra libsql `:memory:` con las migraciones de `drizzle/`, componente jsdom, actions con revalidación mockeada, e2e propia del recorrido completo — mapa de cobertura research R6; constitución III). Co-localizados junto al SUT (`*.test.ts(x)`, AGENTS.md «Tests»).

**Organization**: Una única user story pequeña (US1, P1 — constitución II, sin excepción de agrupación): ver la categoría de cada movimiento del mes en el chip de su etiqueta. Feature de **lectura pura** (FR-003): sin cambios de dominio, casos de uso, puertos, esquema, migraciones, seed, formularios ni agregados. Superficie de cambio (plan «Project Structure»): **1 fichero productivo nuevo** (e2e) + **amends** (DTO de lectura, mapper y SELECT del repositorio, componente del listado, dos actions solo en revalidación, AGENTS.md, roadmap). La página de cuenta (`src/app/accounts/[accountId]/page.tsx`) NO se toca: la misma lectura sirve el dato nuevo.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Paralelizable (ficheros distintos, sin dependencias de tareas incompletas)
- **[Story]**: US1 (única historia de la feature)
- Todas las tareas incluyen ruta exacta de fichero

## Path Conventions

- Monolito Next.js (App Router): `src/` en la raíz del repositorio; e2e en `e2e/`; roadmap maestro en `specs/001-family-wallet/spec.md`.

---

## Phase 1: Setup (Línea base)

**Purpose**: Confirmar línea base verde y la rama feature antes de tocar código (paridad 037 T001–T002). Sin inicialización de proyecto: el monolito ya existe y la feature no crea estructura nueva.

- [X] T001 Verificar línea base verde ejecutando `npm run lint && npm run typecheck && npm run test` (todo debe pasar antes de cualquier cambio; la suite e2e completa se valida en Phase 4)
- [X] T002 Confirmar la rama `feature/038-categoria-en-listado` activa y el árbol limpio (creada por la extensión git de Spec Kit) y que la feature NO requiere migraciones, cambios de esquema ni de seed (`tag_categories` y `tags.category_id` existen desde la migración `0008`; FR-003)

**Checkpoint**: Repositorio en verde y rama feature activa; se puede empezar la implementación.

---

## Phase 2: Foundational (Amend del DTO + lectura del mes — bloquea toda la US)

**Purpose**: Hacer que la categoría de la etiqueta **viaje con la lectura del mes** (FR-003) hasta `MovementDTO.tag.category` — el prerrequisito de todo lo demás. Para mantener el árbol siempre compilando, T003–T006 aterrizan como **un mismo grupo lógico (un commit)**: `category` es campo obligatorio del DTO, así que el amend de la interfaz, su composición en el mapper, el join del repositorio y la actualización mecánica de los fixtures (~10 ficheros señalados por el typecheck) caen juntos (paridad del grupo lógico de 037; research R1/R6). T007 verifica el comportamiento en integración.

- [X] T003 [P] Amendar `src/application/movement/dto.ts`: añadir la interfaz exportada `MovementTagCategoryDTO { name: string; isDefault: boolean }` (junto a `MovementTagDTO`) y el campo `category: MovementTagCategoryDTO | null` en `MovementTagDTO` — segundo amend consciente del congelamiento de 027 (precedente: `status` en 034; data-model «Entidades y cambios»); semántica en paridad con `CategoryDTO` de `src/application/tag-category/dto.ts` (`isDefault` computado, nunca el slug crudo); `MovementDTO` intacto en forma; nada más cambia en el fichero
- [X] T004 [P] Amendar `src/infrastructure/db/mappers/movement.mapper.ts`: `MovementJoinedRow` gana `tagCategoryName: string | null` y `tagCategorySlug: string | null`; `mapJoinedRowToMovementDTO` compone, dentro de la rama `hasTag` existente, `category: tagCategoryName !== null && tagCategorySlug !== null ? { name: tagCategoryName, isDefault: isDefaultCategorySlug(tagCategorySlug) } : null` (paridad de la lógica de nulidad `hasTag`; `null` = join degradado, imposible por FK `RESTRICT` → degradación silenciosa a «sin prefijo», nunca error) importando `isDefaultCategorySlug` de `src/domain/tag-category/DefaultCategory.ts` (dependencia del adaptador hacia el dominio, constitución VII); el cálculo de `isDefault` vive en este ÚNICO punto
- [X] T005 [P] Amendar `src/infrastructure/db/DrizzleMovementRepository.ts`: en `selectMonthRows()` añadir al SELECT `tagCategoryName: tagCategories.name` y `tagCategorySlug: tagCategories.slug`, y encadenar un segundo `.leftJoin(tagCategories, eq(tagCategories.id, tags.categoryId))` tras el `leftJoin(tags, …)` existente (import `tagCategories` de `./schema/tag-categories`); las cuatro lecturas del builder (`listByMonthAndAccount`, `listByMonth`, `listByYear`, `listByYearAndAccount`) sirven la categoría sin cambiar firmas (data-model «Cobertura»); sin queries nuevas — misma query, dos columnas y un join sobre una tabla de una fila por categoría
- [X] T006 [P] Actualizar mecánicamente los fixtures que construyen `MovementTagDTO` (los señala el typecheck — research R6; default `category: { name: "General", isDefault: true }`, `null` para corruptos): `src/application/movement/ListMovements.test.ts`, `src/application/movement/GetMonthlyClosure.test.ts`, `src/application/movement/GetGlobalMonthlySummary.test.ts`, `src/application/movement/GetAnnualIncomeStatement.test.ts`, `src/application/movement/GetAnnualCategoryExpenseReport.test.ts`, `src/application/movement/GetAnnualAccumulatedSavings.test.ts`, `src/infrastructure/primary/ui/delete-movement-dialog.test.tsx`, `src/infrastructure/primary/ui/edit-movement-dialog.test.tsx`, `src/infrastructure/primary/ui/grouped-movement-list.test.tsx` (solo el default en los fixtures — el describe 038 llega en T008) y los `toEqual` existentes sobre `movement.tag` en `src/infrastructure/db/DrizzleMovementRepository.test.ts` (el `categoryId: 1` sembrado en sus fixtures es la genérica de la migración `0008` → `category: { name: "General", isDefault: true }`)
- [X] T007 Ampliar `src/infrastructure/db/DrizzleMovementRepository.test.ts` (tras el grupo T003–T006) con la cobertura de `tag.category` servido (research R6): etiqueta en **categoría real** (sembrar una fila `tag_categories` propia + etiqueta con su `categoryId`) → `tag.category = { name, isDefault: false }`; etiqueta en la **genérica** → `{ name: "General", isDefault: true }`; **genérica renombrada** (`db.update(tagCategories).set({ name: "Otros" })`, slug intacto) → sigue `isDefault: true` (FR-002 por condición, no por nombre — escenario 8); **sin etiqueta** → `tag === null`; paridad del builder: asertar en `listByMonthAndAccount` y en al menos una lectura más de `listByMonth`/`listByYear`/`listByYearAndAccount`

**Checkpoint**: La categoría viaja en la lectura del mes y está verificada en integración; typecheck y suites en verde con el grupo lógico completo. La UI y las actions pueden empezar.

---

## Phase 3: User Story 1 - Ver la categoría de cada movimiento en el listado (Priority: P1) 🎯 MVP

**Goal**: Presentar el chip compuesto «{Categoría} · {Etiqueta}» en cada fila del listado (FR-001/FR-002, ambos tratamientos de chip y modo selección) y garantizar el refresco tras cambios de categoría en `/tags` ampliando la revalidación de `moveTagToCategory`/`renameCategory` a layout (FR-004/SC-004).

**Independent Test** (spec US1): con una etiqueta de una categoría real (no la genérica) usada por movimientos de un mes, abrir la página de la cuenta de ese mes → las filas con esa etiqueta muestran «{Categoría} · {Etiqueta}» en un único chip; las filas con etiquetas de la genérica y los movimientos sin etiqueta se muestran exactamente como hoy; los agregados no cambian (quickstart E1–E5).

- [X] T008 [US1] Amendar `src/infrastructure/primary/ui/grouped-movement-list.tsx` y su test co-localizado `src/infrastructure/primary/ui/grouped-movement-list.test.tsx` (jsdom). Regla única de presentación (ui-contract §1.1): `showPrefix = movement.tag.category !== null && !movement.tag.category.isDefault` — aplica a ambos tratamientos de chip y con el modo selección activo (el chip vive en la celda de contenido, ajena al checkbox). **Chip activo** (§1.2): dentro del `<span>` existente `rounded-full bg-secondary …`, prefijo `<span className="text-muted-foreground/80">{category.name}<span aria-hidden="true"> · </span></span>` antes de `{movement.tag.name}` — nombre accesible «{Categoría} {Etiqueta}» (el «·» es aria-hidden), sin `title` ni atributos data nuevos, pixel-idéntico a hoy con `showPrefix` falso. **Chip inactivo (034)** (§1.3): mismo prefijo dentro del tratamiento desaturado; `title="{Categoría} · {Etiqueta} (inactiva)"` (compuesto solo con prefijo), `data-inactive="true"` y sufijo `<span className="sr-only"> (inactiva)</span>` al final — intactos de 034. Sin `truncate`/`whitespace-nowrap` (SC-005: nombre largo envuelve); chip informativo sin handlers ni navegación (FR-005). Tests (describe 038, research R6/§5): chip activo compuesto (texto exacto «Restaurantes · Comida fuera de casa», prefijo con `text-muted-foreground/80`, sin `title`, sin `data-inactive`); chip inactivo compuesto (title compuesto + `data-inactive` + orden del sr-only); genérica oculta y **genérica renombrada** (`category: { name: "Otros", isDefault: true }` → chip como hoy, sin prefijo ni separador — escenario 8); fila sin etiqueta sin chip; chip compuesto visible en modo selección con la fila seleccionable (checkbox presente — escenario 5); protegida movida a categoría real (`slug: "aportacion-comun"` con `category` real → muestra prefijo y sigue sin checkbox — edge case); nombre largo conservando el texto completo (sin `truncate`)
- [X] T009 [P] [US1] Amendar `src/infrastructure/primary/actions/move-tag-to-category.action.ts` y su test co-localizado `src/infrastructure/primary/actions/move-tag-to-category.action.test.ts`: sustituir `revalidatePath("/tags")` (línea 52) por `revalidatePath("/", "layout")` (FR-004, research R3 — paridad con las operations de etiquetas de 027) y actualizar la aserción `toHaveBeenCalledWith("/tags")` (línea 50) a `toHaveBeenCalledWith("/", "layout")`; Zod, mensajes y estados sin cambios; `delete-category.action.ts` NO se toca (solo elimina categorías vacías — ninguna fila puede referenciarla)
- [X] T010 [P] [US1] Amendar `src/infrastructure/primary/actions/rename-category.action.ts` y su test co-localizado `src/infrastructure/primary/actions/rename-category.action.test.ts`: sustituir `revalidatePath("/tags")` (línea 54) por `revalidatePath("/", "layout")` y la aserción `toHaveBeenCalledWith("/tags")` (línea 44) a `toHaveBeenCalledWith("/", "layout")`; el resto sin cambios
- [X] T011 [US1] Ejecutar `npm run lint && npm run typecheck && npm run test` y verificar todo en verde (SC-006 parcial), incluida la regresión completa: chips de 034 (inactivas), modo selección de 029, Select agrupado de 027 y todas las suites de features previas (las e2e llegan en Phase 4)

**Checkpoint**: US1 funcional de extremo a extremo por la vía local: chip compuesto en el listado (escenarios 1–6/8–10), refresco tras mover/renombrar categorías (escenario 7) y cero cambios de cálculo (escenario 11; quickstart E1–E5 con `npm run dev`).

---

## Phase 4: E2E del flujo crítico (FR-006, constitución III)

**Purpose**: E2e propia del recorrido completo con **combinación cuenta/mes exclusiva** (cuenta 2 × 2026-11) y **posición alfabética última** del fichero (`ver-…` corre tras `retag-masivo.spec.ts`, el último hoy — research R5): ningún spec corre después, el residuo queda sin limpieza (deliberado) y los cardinales exactos de los specs de catálogo (`categorias-tags`, `jerarquia-etiquetas`) nunca ven los residuos propios. Depende de Phase 3 completa (T009/T010 imprescindibles: el refresco del chip tras mover la etiqueta viaja por la revalidación de layout).

- [ ] T012 [US1] Crear `e2e/ver-categoria-en-listado.spec.ts` (serial dentro del fichero — convención AGENTS.md «E2E»): **recorrido** (research R5, quickstart E1–E4): 1) `/tags` → «Nueva etiqueta» nombre «Restaurantes» **sin categoría padre** → crea la categoría (027) → de nuevo «Nueva etiqueta» nombre «Comida fuera de casa» con padre «Restaurantes»; 2) `/accounts/2?month=2026-11` → registrar un gasto con esa etiqueta (nota propia inequívoca, p. ej. «Gasto e2e categoría»); 3) la fila muestra el chip exacto «Restaurantes · Comida fuera de casa» y una fila con etiqueta del seed (genérica) muestra el chip **sin prefijo**; 4) `/tags` → menú ⋮ de «Comida fuera de casa» → «Mover a categoría…» → una segunda categoría real (creada igual en el paso 1 o aquí) → «Mover»; 5) volver a la página de la cuenta → el chip muestra la categoría nueva (FR-004/SC-004: 0 filas obsoletas). **Robustez**: al abrir cuenta 2 × 2026-11 los materializadores pueden crear filas ajenas (ingreso regular/aportación/ahorro) — verificarlas inofensivas (sin chip o chip de genérica sin prefijo) y asertar siempre filtrando por nota propia o texto exacto del chip compuesto; **sin teardown** (residuo deliberado: movimiento, etiqueta y categorías quedan en cuenta 2 × 2026-11; `pretest:e2e` recrea la BD en cada tanda)
- [ ] T013 [US1] Ejecutar `npm run test:e2e` completo y verificar las **27 specs en verde** (26 existentes + la nueva) sin cambios esperados en las existentes (auditoría R5: todas las etiquetas del seed viven en la genérica → chips pixel-idénticos; las aserciones de fila de otros specs usan `toContainText` sobre el nombre — el prefijo no las rompe; `etiquetas-inactivas` usa etiquetas de la genérica con title sin prefijo — intacto; ajustar solo si un literal afectado lo exigiese)

**Checkpoint**: Flujo crítico cubierto end-to-end sobre BD determinista con aislamiento por combinación propia y posición última (SC-001/SC-004/FR-006).

---

## Phase 5: Polish & Cross-Cutting Concerns (FR-007, DoD constitución III)

**Purpose**: Documentación viva en el mismo cambio (sin ADR: el plan deja el Complexity Tracking vacío — el amend del DTO está justificado en research/data-model y no es decisión arquitectónica nueva), convención en AGENTS.md, roadmap y validación manual del quickstart.

- [ ] T014 [P] Amendar `AGENTS.md` — bloque de convención «Categoría en el chip del listado (038)»: chip compuesto «{Categoría} · {Etiqueta}» con prefijo `text-muted-foreground/80` y «·» aria-hidden en ambos tratamientos (activo e inactivo 034, title compuesto solo en el inactivo), genérica oculta por condición (`category.isDefault` computado del slug en el mapper — nunca el nombre visible), `MovementTagDTO.category` como segundo amend del congelamiento 027 (precedente 034), revalidación de layout en `move-tag-to-category`/`rename-category` (amend del alcance de 026; `delete-category` intacto) y referencia al e2e con posición alfabética última
- [ ] T015 [P] Marcar la fila `038-categoria-en-listado` como **Completada** en el roadmap maestro `specs/001-family-wallet/spec.md` con nota de cierre (FR-007)
- [ ] T016 Validar manualmente los escenarios E1–E6 de `specs/038-categoria-en-listado/quickstart.md` con `npm run dev` (sin migraciones nuevas — no hay cambios de esquema; crear categoría/etiqueta propias como en E1 para ver el chip compuesto); verificar SC-001–SC-005 y dejar el estado razonable al terminar
- [ ] T017 Ejecutar los gates completos `npm run lint && npm run typecheck && npm run test && npm run test:e2e` y verificar todo en verde (SC-006, DoD)

**Checkpoint**: AGENTS.md y roadmap sincronizados con la implementación; quickstart verificado manualmente; feature entregada.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Sin dependencias — empezar inmediatamente.
- **Foundational (Phase 2)**: Depende de Phase 1. **Bloquea toda la US** (el chip de T008 consume `tag.category`). T003 ∥ T004 ∥ T005 ∥ T006 forman un grupo lógico atómico (un commit: interfaz + mapper + join + fixtures — el typecheck garantiza que no queda ninguno fuera); T007 después del grupo.
- **US1 (Phase 3)**: Depende de Phase 2. T008 (chip) depende del grupo de Phase 2; T009 ∥ T010 son independientes de T008 (ficheros distintos); T011 cierra la fase.
- **E2E (Phase 4)**: Depende de Phase 3 **completa** (T008 para el chip visible y T009/T010 para el refresco por revalidación de layout que verifica el paso «mover y volver»).
- **Polish (Phase 5)**: T014 ∥ T015 paralelizables con Phase 4 (ficheros distintos); T016–T017 al final.

### User Story Dependencies

- **US1 (P1, única)**: Sin dependencias entre historias (constitución II: una sola US). Independientemente testable por capas (matriz research R6) y vía quickstart E1–E6; el MVP de la feature es la propia US1 completa (Phase 1–4).

### Within User Story 1

- Lectura (Phase 2): T003 ∥ T004 ∥ T005 ∥ T006 (grupo atómico, un commit) → T007.
- Presentación + refresco (Phase 3): T008 tras Phase 2; T009 ∥ T010 en paralelo; T011 cierra.
- E2E (Phase 4): T012 → T013.
- Gates: T011 antes de abrir Phase 4; T013/T017 cierran.

### Parallel Opportunities

- T003 ∥ T004 ∥ T005 ∥ T006 (ficheros distintos, contrato congelado — un mismo commit)
- T009 ∥ T010 (actions distintas, sin dependencia mutua)
- T012 (e2e nueva) ∥ T014 ∥ T015 (docs, ficheros distintos)
- T014 ∥ T015 (documentación)

---

## Parallel Example: User Story 1

```bash
# Foundational — en paralelo, un mismo commit (ficheros distintos, contrato congelado):
Task: "T003 MovementTagCategoryDTO + category en src/application/movement/dto.ts"
Task: "T004 tag.category en src/infrastructure/db/mappers/movement.mapper.ts"
Task: "T005 leftJoin tagCategories en src/infrastructure/db/DrizzleMovementRepository.ts"
Task: "T006 fixtures (~10 ficheros de tests, guiados por el typecheck)"

# Refresco — en paralelo (actions distintas):
Task: "T009 move-tag-to-category.action.ts → revalidatePath('/', 'layout')"
Task: "T010 rename-category.action.ts → revalidatePath('/', 'layout')"

# E2E + docs — en paralelo (ficheros distintos):
Task: "T012 e2e/ver-categoria-en-listado.spec.ts (cuenta 2 × 2026-11)"
Task: "T014 AGENTS.md (bloque Categoría en el chip del listado 038)"
Task: "T015 Roadmap: fila 038 Completada"
```

---

## Implementation Strategy

### MVP First (US1 = feature completa)

1. Phase 1: línea base verde y rama feature
2. Phase 2: DTO + mapper + join + fixtures (grupo atómico) + test de integración del repositorio
3. Phase 3: chip compuesto → revalidación de las dos actions → gate unitario
4. **STOP and VALIDATE**: Independent Test de la US con `npm run dev` (quickstart E1–E5: chip compuesto, genérica oculta, refresco tras mover/renombrar, cero cambios de cálculo)
5. Phase 4: e2e con combinación propia + suite e2e completa (27 specs)
6. Phase 5: AGENTS.md/roadmap + quickstart E1–E6 + gates totales

### Incremental Delivery

- Feature de una sola US (constitución II): el valor de usuario llega al terminar T008 — el listado muestra la categoría de cada movimiento; T009/T010 completan el refresco (escenario 7) y Phase 4 asegura el flujo end-to-end; Phase 5 cierra el DoD.

### Parallel Team Strategy

- Para 1 desarrollador (real): secuencial por bloques con los [P] internos como confirmaciones atómicas. Con varios: el grupo T003–T006 se reparte por ficheros (un commit conjunto); T009/T010 en paralelo; las docs T014/T015 en paralelo con la e2e de Phase 4.

---

## Notes

- [P] tasks = ficheros distintos, sin dependencias de tareas incompletas
- **Árbol siempre compilando**: T003–T006 aterrizan como un mismo grupo lógico (interfaz + composición + join + fixtures; el typecheck señala cada fixture pendiente); T008/T009/T010 añaden cada capa sobre la anterior sin periodos rojos
- **Dominio, casos de uso, puertos, esquema, migraciones, seed, página de cuenta, formularios y agregados intactos** (FR-003/FR-005): la categoría viaja en la lectura existente (`selectMonthRows` + un join), la UI solo presenta (`showPrefix`) y los agregados reciben `tag.category` y lo ignoran — cero cambios de cálculo (SC-003)
- **Genérica por condición, no por nombre** (FR-002): `isDefault` se computa del slug en el mapper (`isDefaultCategorySlug`); renombrar «General» no la hace visible (escenario 8) — revertir la ocultación del propietario es quitar la guarda `showPrefix` en un solo sitio
- **e2e sin re-anclaje**: posición alfabética última (`ver-…` tras `retag-masivo`) + combinación exclusiva cuenta 2 × 2026-11 (research R5); `workers: 1` con orden alfabético sobre `e2e.sqlite` determinista; residuo propio sin limpieza (ningún spec corre después)
- Commit after each task or logical group (Conventional Commits, en español el enunciado cuando aporte claridad)
