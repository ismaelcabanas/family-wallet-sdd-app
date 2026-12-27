---

description: "Task list for feature 030 implementation"
---

# Tasks: Eliminación de etiquetas sin uso

**Branch**: `feature/030-eliminacion-etiquetas` | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

**Input**: Design documents from `/specs/030-eliminacion-etiquetas/`

**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/delete-tag-action.md ✅, contracts/ui-contract.md ✅, quickstart.md ✅

**Tests**: REQUERIDOS por FR-008/SC-005 (matriz de cobertura research §10): dominio (matriz del bloqueante), aplicación (re-validación sin escribir, carrera, `isDeletable`), repositorio contra libsql `:memory:` con las migraciones de `drizzle/`, action con `revalidatePath` mockeada, componentes jsdom (diálogo y menús por fila) y e2e propia del flujo crítico (constitución III). Co-localizados junto al SUT (`*.test.ts(x)`, AGENTS.md «Tests»).

**Organization**: Una única user story pequeña (US1, P1 — constitución II, sin excepción de agrupación): eliminar etiquetas inactivas sin uso y verlas desaparecer del catálogo. Superficie de cambio (plan «Project Structure»): **4 ficheros productivos nuevos** (caso de uso, action, diálogo, e2e) + **amends** (entidad y errores de dominio, puerto y adaptador Drizzle, DTO y catálogo, `tag-catalog.tsx`, dobles de test, docs). **Sin migraciones, sin cambios de esquema ni de seed**; `src/app/tags/page.tsx` intacto (`ListTagCatalog` conserva la firma).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Paralelizable (ficheros distintos, sin dependencias de tareas incompletas)
- **[Story]**: US1 (única historia de la feature)
- Todas las tareas incluyen ruta exacta de fichero

## Path Conventions

- Monolito Next.js (App Router): `src/` en la raíz del repositorio; e2e en `e2e/`; roadmap maestro en `specs/001-family-wallet/spec.md`.

---

## Phase 1: Setup (Línea base)

**Purpose**: Confirmar línea base verde y la rama feature antes de tocar código (paridad 037/038). Sin inicialización de proyecto: el monolito ya existe y la feature no crea estructura nueva.

- [X] T001 Verificar línea base verde ejecutando `npm run lint && npm run typecheck && npm run test` (todo debe pasar antes de cualquier cambio; la suite e2e completa se valida en Phase 4)
- [X] T002 Confirmar la rama `feature/030-eliminacion-etiquetas` activa y el árbol limpio (creada por la extensión git de Spec Kit) y que la feature NO requiere migraciones, cambios de esquema ni de seed (`movements.tag_id ON DELETE RESTRICT` existe desde ADR 0014, `idx_movements_tag_id` cubre la lectura agregada; FK e índice como auditoría, no como guarda primaria — research §3)

**Checkpoint**: Repositorio en verde y rama feature activa; se puede empezar la implementación.

---

## Phase 2: Foundational (Regla de dominio + puerto + affordance — bloquea toda la US)

**Purpose**: Materializar la regla «eliminable ⇔ no protegida ∧ inactiva ∧ sin uso» en **un único punto del dominio** (`Tag.deletionBlocker`, research §1), ampliar el puerto con la lectura del uso y el borrado condicionado (§2–§3) y hacer que el affordance `CatalogTagDTO.isDeletable` viaje con el catálogo (§5). Para mantener el árbol siempre compilando, T004 (puerto + 9 dobles) y T006 (DTO + 5 ficheros UI de fixtures) aterrizan como **grupos lógicos atómicos (un commit cada uno)**: los nuevos miembros del puerto y el campo obligatorio del DTO los señala el typecheck (censo exhaustivo research §7, garantizado por el compilador).

- [X] T003 [P] Amendar `src/domain/tag/Tag.ts`, `src/domain/tag/TagErrors.ts` y extender `src/domain/tag/Tag.test.ts`. **Entidad**: método `deletionBlocker(movementCount: number): DomainError | null` — consulta pura que no muta la entidad congelada; el conteo llega como parámetro (dato relacional). Evaluación en este orden exacto (data-model §1): `isProtectedTagSlug(slug)` → `new ProtectedTagError(name)` (FR-003, primera aunque esté inactiva y sin uso); `status !== "inactive"` → `new TagNotInactiveError()` (FR-001, la desactivación es la antesala); `movementCount > 0` → `new TagInUseError(name)` (FR-002, guarda dura de histórico); ninguna → `null`. **Errores nuevos** en `TagErrors.ts` (paridad de forma de `ProtectedTagError`): `TagNotInactiveError` («Solo se pueden eliminar etiquetas inactivas. Desactívala antes de eliminarla.») y `TagInUseError` («La etiqueta "{name}" tiene movimientos asociados y no puede eliminarse.»); `ProtectedTagError` y `TagNotFoundError` se reutilizan tal cual. **Tests** (matriz research §10): protegida → `ProtectedTagError` (aun inactiva y sin uso); activa sin uso → `TagNotInactiveError`; inactiva con movimientos → `TagInUseError`; inactiva sin uso → `null`; el orden de evaluación (protegida + activa + en uso → gana `ProtectedTagError`); inmutabilidad (la entidad original no cambia)
- [X] T004 [P] Amendar `src/application/tag/TagRepository.ts` + `src/application/tag/InMemoryCatalogTagRepository.ts` + los **8 dobles locales** de `TagRepository` de tests de aplicación (grupo atómico, un commit; los 9 métodos existentes intactos). **Puerto** (contrato congelado data-model §3): `countMovementsByTag(): Promise<Map<number, number>>` — nº de movimientos por `tagId` en una sola lectura agregada, solo aparecen las ≥ 1 (ausente ⇒ 0), nunca filtra por cuenta/mes/año; `deleteIfUnused(tag: Tag): Promise<boolean>` — borrado físico solo si ningún movimiento la referencia, `true` si borró exactamente una fila, `false` si ya no existe o ganó movimientos (sin error, sin efecto), `RangeError` si `tag.id === null` (paridad `update`). **Doble compartido** (`InMemoryCatalogTagRepository`): añade `movementCounts: Map<number, number>` (semilla configurable para los tests de catálogo y de `DeleteTag`) y registro de borrados (`deleted: number[]`) que implementan los dos métodos contra `stored`. **8 dobles locales** (mecánico, guiado por el typecheck; research §7): `src/application/common-contribution/MaterializeCommonContributions.test.ts`, `src/application/common-contribution/RegisterManualContribution.test.ts`, `src/application/movement/BulkRetagMovements.test.ts`, `src/application/movement/CreateMovement.test.ts`, `src/application/movement/UpdateMovement.test.ts`, `src/application/movement/GetAnnualCategoryExpenseReport.test.ts`, `src/application/savings/MaterializeSavingsAllocations.test.ts`, `src/application/savings/RegisterManualSavings.test.ts` — cada uno añade las dos implementaciones triviales (`countMovementsByTag: async () => new Map()` y `deleteIfUnused: async () => true`)
- [X] T005 [P] Amendar `src/infrastructure/db/DrizzleTagRepository.ts` y extender `src/infrastructure/db/DrizzleRepositories.test.ts` (bloque `DrizzleTagRepository`). **`countMovementsByTag`**: `select({ tagId, count })` sobre `movements` con `where(isNotNull(movements.tagId))` y `.groupBy(movements.tagId)` → `new Map(rows.map(...))` con `Number(count)` (cubre `idx_movements_tag_id`; plan Technical Context). **`deleteIfUnused`**: `delete(tags).where(and(eq(tags.id, tag.id), notExists(select(...).from(movements).where(eq(movements.tagId, tag.id)))))` → `rowsAffected === 1`; `RangeError` si `tag.id === null` (paridad `update`; precedentes de escritura condicionada `mergeInto`/`retagMovements`). No toca `movements` ni `tag_categories`; la FK `RESTRICT` permanece como auditoría final, no como guarda primaria (research §3). **Tests** (libsql `:memory:` + migraciones de `drizzle/`, research §10): el conteo agrupa por `tag_id` e ignora `tag_id` nulo; `deleteIfUnused` borra la etiqueta sin uso y devuelve `true` (y la fila desaparece de `tags`); **no borra** la que aún tiene movimientos y devuelve `false` (fila intacta); `RangeError` con id nulo
- [X] T006 [P] Amendar `src/application/tag/dto.ts`, `src/application/tag/ListTagCatalog.ts`, extender `src/application/tag/ListTagCatalog.test.ts` y actualizar los **5 ficheros de fixtures UI** que construyen `CatalogTagDTO` (grupo atómico, un commit; el único punto de construcción productivo es `ListTagCatalog`). **DTO**: `CatalogTagDTO` gana `isDeletable: boolean`. **`ListTagCatalog.execute()`**: añade `countMovementsByTag()` al `Promise.all` existente (3.ª lectura, sin N+1) y compone `isDeletable = tag.deletionBlocker(counts.get(tag.id ?? -1) ?? 0) === null` — la UI solo lee el flag (constitución VII); misma firma de salida `TagCatalogGroupDTO[]`, `page.tsx` intacto. **Tests de aplicación**: `isDeletable` true solo para inactiva sin movimientos y no protegida; false para activa sin uso, inactiva con movimientos y protegida (matriz estado × uso × protección, con `movementCounts` del doble de T004). **Fixtures UI** (mecánico, guiado por el typecheck; research §7): `src/infrastructure/primary/ui/tag-catalog.test.tsx`, `src/infrastructure/primary/ui/merge-tags-dialog.test.tsx`, `src/infrastructure/primary/ui/deactivate-tag-dialog.test.tsx`, `src/infrastructure/primary/ui/rename-tag-dialog.test.tsx`, `src/infrastructure/primary/ui/move-tag-dialog.test.tsx` — `isDeletable: false` en los literales existentes (la aserción de menú inactiva `[Mover…, Reactivar]` sigue pasando; el caso eliminable llega en T010)

**Checkpoint**: La regla vive en el dominio, el puerto la sirve (conteo agregado + borrado condicionado verificados en integración) y `isDeletable` viaja en el catálogo; typecheck y suites en verde con los dos grupos lógicos completos. La vía de usuario (US1) puede empezar.

---

## Phase 3: User Story 1 - Eliminar etiquetas inactivas sin uso del catálogo (Priority: P1) 🎯 MVP

**Goal**: Vía completa de eliminación: caso de uso `DeleteTag` (re-validación en servidor), action `deleteTag` (Zod + revalidación acotada), `DeleteTagDialog` (confirmación estática con error inline) e ítem «Eliminar…» solo en filas inactivas eliminables (FR-001..FR-007).

**Independent Test** (spec US1): desactivar una etiqueta sin movimientos en `/tags`, eliminarla desde su fila inactiva y verificar que desaparece sin recarga manual y que ninguna vista numérica cambia; y comprobar que una etiqueta inactiva **con** movimientos no ofrece la eliminación (quickstart Q1–Q4).

- [ ] T007 [US1] Crear `src/application/tag/DeleteTag.ts` y su test co-localizado `src/application/tag/DeleteTag.test.ts`. `execute(input: { id: TagId }): Promise<void>` (void: irreversible, nada que devolver — FR-005), con la instancia construida sobre `TagRepository`. Flujo (paridad `DeactivateTag`/`DeleteCategory`: existencia → guardas → borrado; data-model §2): 1) `tags.findById(input.id)` → `null` ⇒ `new TagNotFoundError("La etiqueta ya no existe.")`; 2) `counts = await tags.countMovementsByTag()`; `blocker = tag.deletionBlocker(counts.get(input.id) ?? 0)`; 3) `blocker !== null` ⇒ lanza el error devuelto (re-validación de FR-001/002/003, ninguna escritura); 4) `deleted = await tags.deleteIfUnused(tag)`; `!deleted` ⇒ `new TagInUseError(tag.name)` (carrera entre lectura y `DELETE` — research §3). **Tests**: inexistente → `TagNotFoundError("La etiqueta ya no existe.")` sin tocar `deleteIfUnused`; cada bloqueante (protegida/activa/en uso) lanza su error **sin llamar a `deleteIfUnused`**; eliminable → `deleteIfUnused` invocado con la entidad resuelta; `false` del puerto (carrera) → `TagInUseError`
- [ ] T008 [US1] Amendar `src/infrastructure/primary/actions/tag-actions.schema.ts` (añadir `deleteTagSchema = z.object({ tagId: z.coerce.number().int().positive() })` junto a `deactivateTagSchema`/`reactivateTagSchema`) y crear `src/infrastructure/primary/actions/delete-tag.action.ts` + su test co-localizado `delete-tag.action.test.ts`. Action `"use server"` con `deleteTag(_prevState: TagActionState, formData: FormData): Promise<TagActionState>` (estado `TagActionState` reutilizado de `tag-actions.schema.ts`; sin `values` — no hay campos visibles), instancia del caso de uso a nivel de módulo `new DeleteTag(new DrizzleTagRepository(db))` (paridad `deactivate-tag.action.ts:17`). Comportamiento (contracts/delete-tag-action.md §2): Zod falla → `{ status: "error"; message: UNEXPECTED_ERROR }` sin delegar ni revalidar; éxito → `revalidatePath("/tags")` → `{ status: "success"; message: "Etiqueta eliminada" }`; `TagNotFoundError` → **revalida también** → `{ status: "error"; message: "La etiqueta ya no existe." }` (doble envío idempotente, paridad `delete-movement`/`delete-account`); `TagInUseError`/`TagNotInactiveError`/`ProtectedTagError` → `{ status: "error"; message: error.message }` sin revalidar; cualquier otro error → `UNEXPECTED_ERROR` sin fuga. **Tests** (`revalidatePath` mockeada con `vi.mock`): éxito + `toHaveBeenCalledWith("/tags")`; Zod inválido sin delegar en el caso de uso; `TagNotFoundError` → revalida + mensaje exacto; cada error de guarda → su mensaje **sin** revalidar; error genérico → mensaje único sin detalles
- [ ] T009 [US1] Crear `src/infrastructure/primary/ui/delete-tag-dialog.tsx` y su test co-localizado `src/infrastructure/primary/ui/delete-tag-dialog.test.tsx` (jsdom, action mockeada con `vi.mock`). `DeleteTagDialog({ tag: CatalogTagDTO; onClose(): void })` sobre `AlertDialog` (familia destructiva, plantilla `delete-category-dialog.tsx`; sin `AlertDialogAction` — el submit enlaza con el estado de la action): montado abierto (`useState(true)` + `onOpenChange` → cierre por overlay/Escape llama `onClose` sin efecto, FR-004 esc. 3); `AlertDialogTitle` **«Eliminar etiqueta»**; `AlertDialogDescription` con los dos párrafos congelados (ui-contract §2.2): `"{tag.name}" desaparecerá del catálogo de forma definitiva: no hay papelera ni forma de deshacerlo.` + `No tiene movimientos asociados, así que ninguna cifra cambiará.`; pie con `AlertDialogCancel` «Cancelar» (`disabled={isPending}`) + `<form action={formAction}>` con `<input type="hidden" name="tagId" value={tag.id} />` y `Button type="submit" variant="destructive"` «Eliminar» / «Eliminando…» en pending (`disabled`); `useActionState(deleteTag, { status: "idle" })` con efecto de resultado: éxito → `onClose()` + `toast.success(state.message)`; error → `<p role="alert" className="text-sm text-red-600">{state.message}</p>` dentro del form con el diálogo **permanece abierto** (variante `DeleteCategoryDialog`, research §5). **Tests**: textos congelados con el nombre interpolado; el submit envía FormData con `tagId` correcto; éxito → cierre + toast «Etiqueta eliminada»; error → `role="alert"` visible y diálogo abierto; «Eliminando…» deshabilita ambos botones; Cancelar/Escape sin ejecutar la action
- [ ] T010 [US1] Amendar `src/infrastructure/primary/ui/tag-catalog.tsx` y su test co-localizado `src/infrastructure/primary/ui/tag-catalog.test.tsx`. Estado local `deleting: CatalogTagDTO | null`; en la rama **inactiva** del menú ⋮, tras «Reactivar», si `tag.isDeletable` → `DropdownMenuSeparator` + `DropdownMenuItem variant="destructive"` **«Eliminar…»** como último ítem con `onSelect={() => setDeleting(tag)}` (cierra el menú y abre el diálogo); condición de render exclusivamente `tag.isDeletable` (la UI no evalúa `status` ni conteos — constitución VII); rama **activa intacta** (FR-001, cero rework de 004/027) y fila inactiva con histórico sin el ítem (esc. 5); diálogo montado **a nivel del listado** `{deleting ? <DeleteTagDialog tag={deleting} onClose={() => setDeleting(null)} /> : null}` (convención «Diálogos por fila»: la fila desaparece en el commit de la revalidación; instancia fresca por apertura). **Tests** (ui-contract §1.1, research §10): inactiva eliminable → ítems exactos `[Mover a categoría…, Reactivar, Eliminar…]` con separador antes de «Eliminar…»; inactiva **no** eliminable → `[Mover a categoría…, Reactivar]` (aserción vigente); activa → `[Mover…, Renombrar…, Fusionar en otra…, Desactivar…]` sin «Eliminar…»; «Eliminar…» → abre el `AlertDialog` con nombre accesible «Eliminar etiqueta»
- [ ] T011 [US1] Ejecutar `npm run lint && npm run typecheck && npm run test` y verificar todo en verde (SC-005 parcial), incluida la regresión completa: menús de 004/026/027, chips inactivos de 034, Select agrupado, retag masivo y todas las suites de features previas (las e2e llegan en Phase 4)

**Checkpoint**: US1 funcional de extremo a extremo por la vía local: «Eliminar…» solo en filas inactivas sin uso, confirmación estática, toast y desaparición sin recarga (quickstart Q1–Q4 con `npm run dev`).

---

## Phase 4: E2E del flujo crítico (FR-008, constitución III)

**Purpose**: E2e propia del flujo crítico con **aislamiento total** (research §6): etiqueta con histórico creada por **SQL** dentro de la spec (fixture «Libros», cuenta común (3) × `2026-08`, combinación libre — ninguna spec la usa) + etiqueta sin uso creada por la **vía de usuario** («Juguetes»), teardown idempotente por claves naturales en `afterAll`; las 27 specs existentes **no se re-anclan** (posición alfabética 11 de 28, entre `eliminar-cuenta` y `etiquetas-inactivas`; los cardinales congelados de `categorias-tags` corren antes). Depende de Phase 3 completa (T008 revalidación, T009 diálogo, T010 ítem de menú).

- [ ] T012 [US1] Crear `e2e/eliminar-etiquetas.spec.ts` (serial dentro del fichero — convención AGENTS.md «E2E»). **Fixture `beforeAll`** (`@libsql/client` sobre `file:./e2e.sqlite`, precedente 037): fila `tags` **«Libros» inactiva** en la genérica + **un movimiento** en cuenta común (3) × `2026-08` con nota propia inequívoca (la común no tiene configs: sin materializaciones colaterales). **Recorrido E1–E6** (research §6, quickstart): E1 — ⋮ de «Libros» (inactiva con histórico) → sin «Eliminar…» (esc. 5); E2 — «Nueva etiqueta» → «Juguetes» (categoría «General») → ⋮ de la activa → sin «Eliminar…» (esc. 6) → «Desactivar…» → la fila inactiva ofrece «Reactivar» + «Eliminar…» (esc. 1); E3 — diálogo «Eliminar etiqueta» con los dos textos congelados → «Cancelar» → la fila sigue (esc. 2, 3); E4 — snapshot de `/summary?month=2026-08` y `/annual?year=2026` → confirmar «Eliminar» → toast «Etiqueta eliminada», fila desaparece **sin navegación** (URL intacta) → snapshots idénticos (esc. 4, 8; SC-003); E5 — recrear «Juguetes» con el mismo nombre → se crea con normalidad (esc. 7) → limpieza por UI (desactivar + eliminar); E6 — transición: borrar el movimiento del fixture en `/accounts/3?month=2026-08` → «Libros» pasa a ofrecer «Eliminar…» → se elimina (FR-002 dinámico, sin residuo). **Teardown `afterAll` idempotente** por claves naturales: `DELETE FROM movements WHERE note = ?` y `DELETE FROM tags WHERE lower(name) IN (?, ?)` — garantiza limpieza aunque un test falle a mitad
- [ ] T013 [US1] Ejecutar `npm run test:e2e` completo y verificar las **28 specs en verde** (27 existentes + la nueva) sin re-anclaje de las existentes (auditoría research §6: las etiquetas propias solo existen durante la spec; la posición alfabética deja las cardinales congeladas de `categorias-tags` antes; ajustar solo si un literal afectado lo exigiese)

**Checkpoint**: Flujo crítico cubierto end-to-end sobre BD determinista con fixture SQL + teardown idempotente (SC-001..SC-004, FR-008).

---

## Phase 5: Polish & Cross-Cutting Concerns (FR-009, DoD constitución III)

**Purpose**: Documentación viva en el mismo cambio (sin ADR: precedentes 004/037 — research §9), convención en AGENTS.md, roadmap y validación manual del quickstart.

- [ ] T014 [P] Amendar `AGENTS.md` — bloque de convención «Eliminación de etiquetas sin uso (030)»: etapa final del ciclo de vida de la etiqueta (activa ⇄ inactiva → eliminada solo sin uso), regla única `Tag.deletionBlocker(movementCount)` con sus dos consumidores (affordance `CatalogTagDTO.isDeletable` calculado solo en `ListTagCatalog` + re-validación en `DeleteTag`), puerto `countMovementsByTag()`/`deleteIfUnused(tag)` con el `NOT EXISTS` en la sentencia (la FK `RESTRICT` como auditoría, no guarda), action `deleteTag` con `revalidatePath("/tags")` solo en éxito y `TagNotFoundError` (amend de la regla de revalidación: operaciones que solo tocan el catálogo van acotadas a `/tags`), diálogo `AlertDialog` con error inline montado a nivel del listado (variante `DeleteCategoryDialog`, no la de 037) y e2e con fixture SQL + teardown idempotente
- [ ] T015 [P] Amendar la documentación de arquitectura: `docs/architecture/diagrams/gestion-tags-secuencia.md` — añadir la variante «Eliminar una etiqueta inactiva sin uso (feature 030)» (mismo patrón que la variante 037 de `panel-cuentas-sequence.md`, reutilizando el diagrama de secuencia del plan como base); `docs/architecture/overview.md` — añadir `delete-tag-dialog.tsx` a la lista de componentes UI de `/tags` (~línea 187)
- [ ] T016 [P] Marcar la fila `030-eliminacion-etiquetas` como **Completada** en el roadmap maestro `specs/001-family-wallet/spec.md` (~línea 49) con nota de cierre del ciclo de vida resultante: activa ⇄ inactiva (004) → eliminada, solo sin uso (FR-009)
- [ ] T017 Validar manualmente los escenarios Q1–Q7 de `specs/030-eliminacion-etiquetas/quickstart.md` con `npm run dev` (preparar «Prueba sin uso» y «Prueba con histórico» como indica; advertencia: la eliminación es física e irreversible en la BD usada); verificar SC-001–SC-005 y dejar el catálogo razonable al terminar
- [ ] T018 Ejecutar los gates completos `npm run lint && npm run typecheck && npm run test && npm run test:e2e` y verificar todo en verde (SC-005, DoD)

**Checkpoint**: AGENTS.md, docs y roadmap sincronizados con la implementación; quickstart verificado manualmente; feature entregada.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Sin dependencias — empezar inmediatamente.
- **Foundational (Phase 2)**: Depende de Phase 1. **Bloquea toda la US** (T007 consume la regla y el puerto; T010 consume `isDeletable`). T003 ∥ T004 (ficheros distintos, sin dependencia mutua); T005 y T006 tras T004 (T006 además consume T003), paralelizables entre sí; cada grupo atómico aterriza en un commit.
- **US1 (Phase 3)**: Depende de Phase 2 completa. Cadena secuencial: T007 (caso de uso) → T008 (action, importa `DeleteTag`) → T009 (diálogo, importa `deleteTag`) → T010 (catálogo, importa `DeleteTagDialog` y consume `isDeletable` de T006); T011 cierra la fase.
- **E2E (Phase 4)**: Depende de Phase 3 **completa** (T008/T009/T010 imprescindibles para el recorrido E1–E6). T012 → T013.
- **Polish (Phase 5)**: T014 ∥ T015 ∥ T016 paralelizables con Phase 4 (ficheros distintos); T017–T018 al final.

### User Story Dependencies

- **US1 (P1, única)**: Sin dependencias entre historias (constitución II: una sola US). Independientemente testable por capas (matriz research §10) y vía quickstart Q1–Q7; el MVP de la feature es la propia US1 completa (Phase 1–4).

### Within User Story 1

- Regla + puerto + affordance (Phase 2): T003 ∥ T004 → T005 ∥ T006.
- Vía de usuario (Phase 3): T007 → T008 → T009 → T010 → T011 (cadena de imports).
- E2E (Phase 4): T012 → T013.
- Gates: T011 antes de abrir Phase 4; T013/T018 cierran.

### Parallel Opportunities

- T003 ∥ T004 (dominio ∥ puerto+dobles, ficheros distintos)
- T005 ∥ T006 (adaptador Drizzle ∥ DTO+catálogo, ficheros distintos)
- T014 ∥ T015 ∥ T016 (docs, ficheros distintos), en paralelo con Phase 4
- T012 (e2e nueva) ∥ T014 ∥ T015 ∥ T016

---

## Parallel Example: User Story 1

```bash
# Foundational — en paralelo (ficheros distintos):
Task: "T003 Tag.deletionBlocker + errores en src/domain/tag/"
Task: "T004 TagRepository +countMovementsByTag/deleteIfUnused + 9 dobles (un commit)"

# Foundational (2.º bloque) — en paralelo tras T004:
Task: "T005 DrizzleTagRepository: GROUP BY + DELETE … NOT EXISTS"
Task: "T006 CatalogTagDTO.isDeletable + ListTagCatalog + 5 fixtures UI (un commit)"

# E2E + docs — en paralelo (ficheros distintos):
Task: "T012 e2e/eliminar-etiquetas.spec.ts (Libros SQL × cuenta 3 × 2026-08 + Juguetes por UI)"
Task: "T014 AGENTS.md (bloque Eliminación de etiquetas sin uso 030)"
Task: "T015 docs/architecture (variante de secuencia + overview)"
Task: "T016 Roadmap: fila 030 Completada"
```

---

## Implementation Strategy

### MVP First (US1 = feature completa)

1. Phase 1: línea base verde y rama feature
2. Phase 2: regla de dominio + puerto + dobles (grupo atómico) → Drizzle → DTO/catálogo + fixtures (grupo atómico)
3. Phase 3: cadena caso de uso → action → diálogo → catálogo → gate unitario
4. **STOP and VALIDATE**: Independent Test de la US con `npm run dev` (quickstart Q1–Q4: «Eliminar…» solo en inactivas sin uso, confirmación, cancelación sin efecto, desaparición sin recarga)
5. Phase 4: e2e con fixture SQL + teardown + suite e2e completa (28 specs)
6. Phase 5: AGENTS.md/docs/roadmap + quickstart Q1–Q7 + gates totales

### Incremental Delivery

- Feature de una sola US (constitución II): el valor de usuario llega al terminar T010 — «Eliminar…» funciona en `/tags`; Phase 4 asegura el flujo end-to-end sobre BD determinista; Phase 5 cierra el DoD.

### Parallel Team Strategy

- Para 1 desarrollador (real): secuencial por bloques con los [P] internos como confirmaciones atómicas (T003 ∥ T004 y T005 ∥ T006 como commits separados; T004 y T006 son ellos mismos grupos de un commit). Con varios: T003/T004 se reparten por ficheros; T005/T006 en paralelo; las docs T014–T016 en paralelo con la e2e de Phase 4.

---

## Notes

- [P] tasks = ficheros distintos, sin dependencias de tareas incompletas
- **Árbol siempre compilando**: T004 (puerto + 9 dobles) y T006 (DTO + 5 fixtures UI) aterrizan como grupos lógicos de un commit — el typecheck señala cada implementación/fixture pendiente (censo cerrado research §7, garantizado por el compilador); el resto añade capas sin periodos rojos
- **Regla única, dos consumidores**: `Tag.deletionBlocker` es la única definición de «eliminable»; `ListTagCatalog` deriva `isDeletable` y `DeleteTag` lanza el error devuelto — la UI nunca evalúa estado ni conteos (constitución VII)
- **La integridad del histórico no depende del pragma de FK**: re-validación en servidor + `NOT EXISTS` en la propia sentencia `DELETE` (SC-002; research §3); cubre el hueco real de que una inactiva gane movimientos por fusión (`MergeTags` acepta destinos inactivos, hallazgo §8 anotado, no corregido aquí)
- **Revalidación acotada a `/tags`** (solo éxito y `TagNotFoundError`): una inactiva sin uso no vive en ninguna otra superficie (Select, chips, agregados) — research §4; documentar en AGENTS.md para que no se «corrija» por parecido con las operations de 027
- **Error inline, no toast-and-close**: el listado sobrevive a la operación y el error esperable («tiene movimientos asociados» tras un affordance obsoleto) debe poder leerse — variante `DeleteCategoryDialog`, no la de 037 (research §5)
- **e2e sin re-anclaje**: posición alfabética 11 de 28 (`eliminar-etiquetas` entre `eliminar-cuenta` y `etiquetas-inactivas`), fixture SQL en combinación libre (cuenta 3 × 2026-08) y teardown idempotente por claves naturales (research §6)
- **Sin migraciones, sin seed, `page.tsx` intacto**: el esquema ya materializa las unicidades y la FK; `ListTagCatalog` conserva la firma
- Commit after each task or logical group (Conventional Commits, en español el enunciado cuando aporte claridad)
