# Research — Eliminación de etiquetas sin uso (030)

**Feature**: 030-eliminacion-etiquetas | **Fecha**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

Fase 0 del plan: resolución de las dudas técnicas contra el código real (referencias a ficheros y líneas). Formato por decisión: **Decisión / Rationale / Alternativas descartadas**. Las tres decisiones de producto llegan cerradas de clarify (2026-12-27): «Eliminar…» solo en filas **inactivas sin uso** (la desactivación es la antesala), guarda dura de histórico (con movimientos jamás se elimina) y confirmación estática sin recuentos.

## 1. Regla de eliminabilidad: UNA definición en el dominio — `Tag.deletionBlocker(movementCount)`

**Decisión**: la regla «una etiqueta es eliminable ⇔ no es de sistema ∧ está inactiva ∧ no tiene movimientos asociados» vive en **un único punto del dominio**: un método de la entidad existente

```ts
// src/domain/tag/Tag.ts (amend)
deletionBlocker(movementCount: number): DomainError | null
// protected  → ProtectedTagError(name)      (FR-003, primera: aunque esté inactiva y sin uso)
// active     → TagNotInactiveError           (FR-001: la desactivación es la antesala)
// inUse      → TagInUseError(name)           (FR-002: guarda dura de histórico)
// eliminable → null
```

Dos consumidores, la misma definición: `ListTagCatalog` deriva el affordance `CatalogTagDTO.isDeletable = tag.deletionBlocker(count) === null` (la UI solo renderiza) y `DeleteTag` lanza el error devuelto como re-validación en servidor. Dos errores nuevos en `src/domain/tag/TagErrors.ts`: `TagNotInactiveError` («Solo se pueden eliminar etiquetas inactivas. Desactívala antes de eliminarla.») y `TagInUseError` (`La etiqueta "{name}" tiene movimientos asociados y no puede eliminarse.`); `ProtectedTagError` se reutiliza tal cual.

**Rationale**: es la misma filosofía que el repo aplica a «protegida» hoy — el predicado de dominio `isProtectedTagSlug` (`src/domain/tag/SystemTags.ts`) lo consumen a la vez el DTO del catálogo (`isProtected`, `ListTagCatalog.ts:47`) y los casos de uso (`DeactivateTag.ts:17`, `MergeTags.ts:28-34`)— y la cultura de «UN helper puro compartido» de 035 (`netMonthBalanceCents`: «fin de la duplicación») y 038 (`isDefault` en un único punto). La regla es de ciclo de vida del agregado (`Tag` es la entidad «ampliada en su gestión» que describe la spec), el conteo de movimientos es un dato que llega de fuera (no puede vivir en la entidad congelada) y por eso entra como parámetro. Devolver el **error a lanzar o `null`** evita duplicar la condición en un booleano aparte: el catálogo pregunta `=== null` y el caso de uso lanza. Cubre por construcción los FR-001/002/003 y es testeable en dominio sin infraestructura (FR-008: «guardas: solo inactivas, sin uso, protegidas»).

**Alternativas descartadas**:
- *Guardas inline en el caso de uso + flag calculado en `ListTagCatalog`* (estilo `DeactivateTag`): la regla queda escrita dos veces con tres condiciones cada una; el repo viene cerrando duplicaciones de este tipo (035). Descartada.
- *Tercer estado `TagStatus = "deleted"` (borrado lógico)*: la spec exige borrado físico e irreversible (FR-005) y «sin papelera ni restauración»; además rompe `TAG_STATUSES` y todos los `isTagStatus`. Descartada.
- *Servicio de dominio `TagDeletionService`*: ceremonia para 10 líneas sin estado; constitución I (YAGNI).
- *`Tag.canBeDeleted(count): boolean` + errores inline en el caso de uso*: dos definiciones de la misma regla (el booleano y los `if` ordenados). Descartada por la misma razón que la primera.

## 2. Lectura del uso: `TagRepository.countMovementsByTag()` — una sola lectura agregada

**Decisión**: ampliar el puerto (`src/application/tag/TagRepository.ts`) con

```ts
countMovementsByTag(): Promise<Map<number, number>>   // tagId → nº de movimientos (solo las que tienen ≥ 1)
```

Un único `SELECT tag_id, count(*) FROM movements WHERE tag_id IS NOT NULL GROUP BY tag_id` (cubre `idx_movements_tag_id`, `schema/movements.ts:24`). Lo consumen `ListTagCatalog` (dentro del `Promise.all` existente: **sin N+1**, una lectura por render con independencia del nº de etiquetas) y `DeleteTag` (`counts.get(input.id) ?? 0`).

**Rationale**: «sin uso» es una pregunta sobre la relación movimiento→etiqueta; por cohesión de agregado vive en el puerto de `Tag` (paridad exacta: `CategoryRepository.countTags(id)` cuenta hijos en el puerto del padre, `CategoryRepository.ts:12`). Las tablas son diminutas (una familia: ~15–20 etiquetas), así que una lectura agregada única sirve a los dos consumidores sin añadir un segundo método de lectura; el catálogo necesitaba sí o sí la forma agregada para no hacer una query por fila.

**Alternativas descartadas**:
- *`countMovements(id)` por etiqueta* (espejo 1:1 de `countTags`): obliga a N+1 en el catálogo o a un tercer método en el puerto (más onda en los dobles, §7). Descartada.
- *Leer los conteos desde `MovementRepository`*: añade una tercera dependencia al constructor de `ListTagCatalog` (page + tests + dobles de otro puerto) por un dato que conceptualmente es del catálogo. Descartada.
- *Columna desnormalizada `movement_count` en `tags`*: migración + drift garantizado ante cada alta/edición/borrado de movimiento (misma razón que ADR 0009 contra totales materializados). Descartada.
- *`listUsedTagIds(): TagId[]`*: semánticamente suficiente (solo importa 0 vs > 0) pero pierde legibilidad frente a un conteo y no aporta nada al caso de uso. Descartada.

## 3. Borrado físico: `deleteIfUnused(tag)` condicional — la FK `RESTRICT` como red de seguridad, no como guarda primaria

**Decisión**: el puerto gana

```ts
deleteIfUnused(tag: Tag): Promise<boolean>   // DELETE … WHERE id = ? AND NOT EXISTS (movimientos con ese tag_id); true si borró la fila
```

en `DrizzleTagRepository` (`notExists` de `drizzle-orm` — existe en `sql/expressions/conditions.d.ts:266` — + `rowsAffected`, ya usado en `mergeInto`). `DeleteTag` mapea `false` ⇒ `TagInUseError(name)`. **Sin migración, sin cambios de esquema ni de seed**: `movements.tag_id ON DELETE RESTRICT` (`schema/movements.ts:18`, ADR 0014) sigue ahí como auditoría final.

**Rationale (verificado contra el código)**:
- **La FK no es una guarda fiable por sí sola**: `src/infrastructure/db/client.ts` no ejecuta `PRAGMA foreign_keys`. Verificado empíricamente en este plan con `@libsql/client` 0.18.0 / `libsql` 0.5.29: el motor local arranca con `foreign_keys = 1` tanto en `:memory:` como en fichero (un `DELETE` de una fila referenciada falla con `SQLITE_CONSTRAINT: FOREIGN KEY constraint failed`) — pero **no es un contrato documentado del driver y no está verificado en Turso**. El precedente 037 ya decidió no depender del pragma (ADR 0026). Por eso la guarda primaria es la **re-validación en servidor** (§1) y el `DELETE` lleva la condición de «sin uso» **en la propia sentencia**: la integridad del histórico es LA garantía de la feature (SC-002: «el 100 % de las etiquetas con movimientos permanece sin vía de eliminación») y cuesta una cláusula.
- **Existe un camino real por el que una inactiva gana movimientos**: `MergeTags` acepta como destino una etiqueta **inactiva** — el `MergeTagsDialog` la ofrece con sufijo «(inactiva)» (`merge-tags-dialog.tsx:79-102`, documentado en `overview.md`), ni el caso de uso (`MergeTags.ts:14-36`) ni la action comprueban el estado del destino, y `mergeInto` hace `UPDATE movements SET tag_id = <inactiva>`. Consecuencia: el affordance del menú (`isDeletable`) puede quedar **obsoleto** entre el render y el envío (dos pestañas, o una fusión posterior en la misma pestaña). La re-validación en servidor cubre ese caso con un error claro (`TagInUseError`, error inline en el diálogo) y el `NOT EXISTS` cierra la ventana residual entre la lectura del conteo y el `DELETE`. No se corrige el hueco de 004 (fuera de alcance: «Cambios en renombrar/fusionar/desactivar/reactivar»), pero el diseño de 030 queda blindado frente a él (§8).
- **Paridad de escrituras condicionadas del repo**: `retagMovements` (029, condiciones de pertenencia en el `WHERE`), `registerManualContribution`/`registerManualSavings` (032/033, upsert con `WHERE movement_id IS NULL … RETURNING` y resultado `null` ⇒ error de dominio). Devolver `boolean` en vez de lanzar desde el adaptador evita oler mensajes de error del driver (como sí hace `DrizzleTagCategoryRepository.delete` con `isForeignKeyViolation`) y sigue el patrón «resultado ⇒ el caso de uso decide».

**Alternativas descartadas**:
- *`delete(tag): Promise<void>` plano + traducción de la violación de FK a `TagInUseError`* (espejo 1:1 de `DrizzleTagCategoryRepository.delete`): depende del pragma y de parsear el mensaje del driver; se descarta porque la integridad del histórico no puede depender de una configuración no contratada (Turso sin verificar).
- *Borrado condicional sin re-validación previa en el caso de uso*: dejaría la regla partida (protegida/activa en la entidad, «sin uso» solo en SQL) y el catálogo sin una definición única de la que derivar `isDeletable`. Descartada.
- *`db.transaction` con conteo + delete*: una sola sentencia ya es atómica; la tx no aporta nada aquí (a diferencia de `mergeInto`, que son dos escrituras). Descartada por YAGNI.

## 4. Caso de uso `DeleteTag` y action `deleteTag`

**Decisión**:
- `src/application/tag/DeleteTag.ts`: `execute(input: { id: TagId }): Promise<void>` → `tags.findById(id)` → `null` ⇒ `new TagNotFoundError("La etiqueta ya no existe.")` → `countMovementsByTag()` → `tag.deletionBlocker(count)` ≠ `null` ⇒ lanza el error devuelto → `deleteIfUnused(tag)` → `false` ⇒ `new TagInUseError(tag.name)`. Paridad de forma con `DeactivateTag.ts:11-26` y `DeleteCategory.ts` (existencia → guardas → borrado).
- `src/infrastructure/primary/actions/delete-tag.action.ts`: `"use server"`; Zod `deleteTagSchema = { tagId: z.coerce.number().int().positive() }` en `tag-actions.schema.ts` (junto a `deactivateTagSchema`/`reactivateTagSchema`); estado `TagActionState` **reutilizado** (misma unión `idle | success | error` que sus hermanas de `/tags`); instancia del caso de uso a nivel de módulo (`new DeleteTag(new DrizzleTagRepository(db))`). Mensajes congelados en [contracts/delete-tag-action.md](./contracts/delete-tag-action.md).
- **Revalidación acotada: `revalidatePath("/tags")` en éxito y en `TagNotFoundError`** (doble envío idempotente, paridad `delete-movement.action.ts:47-51` y `delete-account.action.ts:41-44`). Nunca en fallo de Zod ni en errores genéricos.

**Rationale**: una etiqueta eliminable es **inactiva y sin movimientos**, luego no vive en ninguna otra superficie: no está en el Select «Etiqueta» (las inactivas no son elegibles desde 004; `ListGroupedActiveTags` solo sirve activas), no tiene chips en listados (sin movimientos) y los agregados computan movimientos, no etiquetas. La regla documentada en AGENTS.md es precisa: «los tags revalidan layout porque sus operaciones se reflejan en el Select "Etiqueta"» (renombrar/fusionar/mover/desactivar/reactivar/crear) mientras que las operaciones que **solo** tocan `/tags` van acotadas (`delete-category` con `revalidatePath("/tags")`). 030 cae en el segundo grupo por construcción — un layout revalidado sería correcto pero innecesariamente amplio. Revalidar también en «ya no existe» hace que, tras un doble envío, la fila obsoleta desaparezca del catálogo aunque la action devuelva error.

**Alternativas descartadas**:
- *`revalidatePath("/", "layout")`* (como el resto de operaciones de etiquetas): redundante — nada fuera de `/tags` puede mostrar una inactiva sin uso. Descartada, documentando la razón para que no se «corrija» por parecido.
- *Mensaje por defecto de `TagNotFoundError`* («Una de las etiquetas seleccionadas ya no está disponible.»): es el literal pensado para el formulario de movimiento (034); en el diálogo de eliminación es ambiguo. Se pasa un mensaje específico («La etiqueta ya no existe.») — el constructor ya lo permite (`TagErrors.ts:22`).
- *Action directa + `useTransition`* (familia ADR 0015, como «Reactivar»): descartada por FR-004/FR-007, que exigen diálogo de confirmación con `useActionState`.

## 5. UI: ítem ⋮ solo en filas inactivas eliminables + `DeleteTagDialog` con error inline

**Decisión** (contrato congelado en [contracts/ui-contract.md](./contracts/ui-contract.md)):
- `CatalogTagDTO` gana `isDeletable: boolean` (`src/application/tag/dto.ts`), calculado **solo** en `ListTagCatalog` (§1). La UI no evalúa `status` ni conteos para decidir el ítem: `tag.isDeletable ? <>…</> : null`.
- Menú ⋮ de la fila **inactiva** (`tag-catalog.tsx:147-151`): «Mover a categoría…», «Reactivar» y —solo si `isDeletable`— `DropdownMenuSeparator` + `DropdownMenuItem variant="destructive"` **«Eliminar…»** como último ítem. La rama de las filas **activas no cambia** (cero rework de 004/027; FR-001, decisión del propietario).
- `DeleteTagDialog` (nuevo, `src/infrastructure/primary/ui/delete-tag-dialog.tsx`): `AlertDialog` (familia destructiva), texto estático que identifica la etiqueta por nombre y anuncia la definitividad + «ninguna cifra cambiará»; `useActionState(deleteTag)` + hidden `tagId`; «Cancelar» / «Eliminar» («Eliminando…» en vuelo); **error inline `role="alert"` con el diálogo abierto** (variante `DeleteCategoryDialog`, no la de cerrar-y-tostar de 037). Montado **a nivel del listado** con el DTO capturado en estado (`deleting: CatalogTagDTO | null`), convención «Diálogos por fila».
- `src/app/tags/page.tsx`: **intacto** (sigue pasando `groups` a `TagCatalog`).

**Rationale**: el menú comunica las operaciones alcanzables (paridad 026/034: la fila protegida solo ofrece «Mover…»); una inactiva con histórico muestra «Reactivar» y nada más — exactamente el escenario 5. El diálogo se monta a nivel del listado porque la fila desaparece en el commit de la revalidación (ADR 0018, convención de AGENTS.md). El error inline es el correcto aquí porque el listado **sobrevive** a la operación y el error esperable («tiene movimientos asociados», tras un affordance obsoleto por una fusión en otra pestaña) necesita ser leído antes de cerrar; en 037 se cerraba porque la tarjeta —y con ella el diálogo— desaparecían en el mismo commit. Sin icono en el ítem (ningún ítem del repo lo lleva), sin `AlertDialogAction` (no enlaza con el estado de la action).

**Alternativas descartadas**:
- *Ofrecer «Eliminar…» también en filas activas sin uso*: explícitamente descartado en clarify (el menú de las activas no cambia).
- *Calcular el flag en la UI (`status === "inactive" && !isProtected && …`)*: la UI no conocería el conteo de movimientos (no viaja en el DTO) y duplicaría la regla — constitución VII. Descartada.
- *Toast de error y cierre* (familia 037): ver arriba.
- *Confirmación reforzada tecleando el nombre*: descartada en spec (paridad 012/037: «la guarda "sin uso" hace que la pérdida máxima sea un nombre»).

## 6. Aislamiento e2e: etiqueta con histórico por SQL + etiqueta propia por UI + teardown idempotente

**Decisión**: spec nueva `e2e/eliminar-etiquetas.spec.ts` (plural, espejo del slug de la feature; **posición alfabética 11 de 28**, entre `eliminar-cuenta` y `etiquetas-inactivas`). Dos etiquetas propias con nombres únicos (no existen en seed ni en ninguna spec: verificado por grep):
- **«Libros»** — *fixture SQL* en `beforeAll` (`@libsql/client` sobre `file:./e2e.sqlite`, precedente 037): fila `tags` **inactiva** en la genérica + **un movimiento** en la combinación exclusiva **cuenta común (3) × `2026-08`** (libre: ninguna spec la usa — las existentes ocupan 2026-01/02/03/04/05/06/07/09/10/11, 2027-01/03/04/06/07/08 y los meses en curso). Es la «inactiva **con** histórico» del escenario 5.
- **«Juguetes»** — creada por la **vía de usuario** («Nueva etiqueta» → categoría «General», patrón J3 de `jerarquia-etiquetas.spec.ts`): la «sin uso» del flujo principal.
- **teardown en `afterAll`** por claves naturales (`DELETE FROM movements WHERE note = ?`, `DELETE FROM tags WHERE lower(name) IN (?, ?)`), idempotente: la propia spec ya deja la BD sin residuo por UI (E5/E6), y el teardown garantiza la limpieza aunque un test falle a mitad.

Flujo: E1 fixture inactiva con histórico → menú sin «Eliminar…» (esc. 5) · E2 crear «Juguetes» → activa sin «Eliminar…» (esc. 6) → «Desactivar…» → «Reactivar» + «Eliminar…» (esc. 1) · E3 diálogo con los textos congelados → «Cancelar» → la fila sigue (esc. 2, 3) · E4 snapshot de `/summary?month=2026-08` y `/annual?year=2026` → confirmar → toast «Etiqueta eliminada», fila desaparece **sin navegación** (URL intacta) → snapshots idénticos (esc. 4, 8; SC-003) · E5 recrear «Juguetes» con el mismo nombre (esc. 7) → limpieza por UI (desactivar + eliminar) · E6 transición: borrar el movimiento del fixture en `/accounts/3?month=2026-08` → «Libros» pasa a ofrecer «Eliminar…» → se elimina (FR-002 dinámico; sin residuo).

**Rationale**: es la única estrategia que cumple las tres condiciones a la vez (misma lógica que 037): (1) las 27 specs existentes **no cambian ni se re-anclan** — las etiquetas propias solo existen durante la spec y las cardinales congeladas (`categorias-tags` G1 «14 etiquetas», G8 «15 etiquetas») corren **antes** en el orden alfabético; (2) el **seed no cambia** (las etiquetas sembradas son las reales de la unidad familiar — la spec lo exige: «Seed intacto»); (3) la guarda se ejercita con **datos reales en BD** en ambas direcciones (con histórico → no ofrecida; sin histórico → ofrecida), que es justo el riesgo que el hueco de `MergeTags` (§3/§8) hace posible en producción. La fixture por SQL evita crear el movimiento por la vía de usuario en la cuenta común (formulario con semántica de naturaleza distinta, 036) y cualquier materialización colateral (la común no tiene configs). El snapshot antes/después de las vistas numéricas es la prueba e2e de FR-006/esc. 8 sin acoplar la spec a literales de importes.

**Alternativas descartadas**:
- *Sembrar una etiqueta inactiva sin uso en el seed*: contamina la BD de desarrollo real del propietario con ruido (justo lo que la feature elimina) y rompe las cardinales congeladas de `categorias-tags` («14 etiquetas» → re-anclaje).
- *Reutilizar residuos de otras specs* (p. ej. «Vacaciones», que `etiquetas-inactivas.spec.ts` deja inactiva y sin movimientos al final de I5): acopla la spec nueva al estado interno de otra y fija su posición en el orden; frágil ante cualquier cambio de aquella.
- *Crear también «Libros» y su movimiento por UI*: más pasos y más frágil (formulario de la cuenta común), sin valor añadido — el objeto de la feature es eliminar, no crear.
- *Sin teardown SQL*: un fallo a mitad dejaría una etiqueta y un movimiento residuales para las specs posteriores del mismo run.

## 7. Blast radius verificado (puerto ampliado y DTO enriquecido)

- **Dobles de `TagRepository`** (censo exhaustivo): 9 implementaciones completas que deben añadir `countMovementsByTag` + `deleteIfUnused` — la compartida `InMemoryCatalogTagRepository.ts` (usada por 10 ficheros de tests de aplicación) y 8 locales: `MaterializeCommonContributions.test.ts:196`, `BulkRetagMovements.test.ts:81`, `CreateMovement.test.ts:94`, `UpdateMovement.test.ts:101`, `GetAnnualCategoryExpenseReport.test.ts:119`, `MaterializeSavingsAllocations.test.ts:122`, `RegisterManualSavings.test.ts:87`, `RegisterManualContribution.test.ts:86`. Cambio **mecánico garantizado por typecheck** (proyecto `node` de Vitest). No existe ningún `as unknown as TagRepository` ni spread de la compartida; los dos mocks de módulo (`import-sheet.action.test.ts:30`, `create-tag-entry.action.test.ts:32`) devuelven objetos vacíos y no se ven afectados.
- **`CatalogTagDTO` con `isDeletable` obligatorio**: literales en 5 ficheros de tests UI (`tag-catalog.test.tsx` ×3, `merge-tags-dialog.test.tsx`, `deactivate-tag-dialog.test.tsx`, `rename-tag-dialog.test.tsx`, `move-tag-dialog.test.tsx`) — también mecánico por typecheck (proyecto `ui`). El único punto de construcción productivo es `ListTagCatalog.ts:42-48`.
- **`tag-catalog.test.tsx`**: congela el array de ítems de los menús por texto exacto → la fila inactiva pasa a `[Mover a categoría…, Reactivar, Eliminar…]` cuando `isDeletable`, y se añade el caso inactiva **no** eliminable (`[Mover a categoría…, Reactivar]`, la assertion actual).
- **`DrizzleTagRepository`**: único adaptador productivo del puerto (17 sitios de `new DrizzleTagRepository(db)` — 3 páginas + 14 actions — ninguno cambia: solo se amplían métodos). `ListTagCatalog` se construye en un único sitio productivo (`src/app/tags/page.tsx:13`).
- **`ListTagCatalog` gana una tercera lectura** en el `Promise.all` (misma firma `execute(): Promise<TagCatalogGroupDTO[]>`): ni `page.tsx` ni los consumidores del DTO cambian de firma.
- **Consumidores de solo lectura** (Select «Etiqueta» de alta/edición, retag masivo, importación, agregados, KPIs, informes): **intactos** — una inactiva sin uso no aparece en ninguno de ellos por construcción (FR-006/FR-008 de la spec; Out of Scope).

## 8. Hallazgos colaterales (fuera de alcance de 030 — se anotan, no se corrigen)

1. **`MergeTags` acepta destinos inactivos** (`MergeTags.ts:14-36`, `merge-tags-dialog.tsx:79-102`): una etiqueta inactiva **puede** ganar movimientos por fusión. No es un bug de 030 pero condiciona su diseño: justifica la re-validación en servidor del «sin uso» y el `DELETE` condicional (§3). Corregirlo (exigir destino activo) sería un amend de 004 — decisión del propietario; se propone anotarlo en el roadmap.
2. **La importación de hoja no filtra etiquetas protegidas** por `isProtectedTagSlug` (`sheet-import-plan.ts:237-260`): una celda de categoría «Ahorro» asignaría la etiqueta de sistema. Observación, sin acción en esta feature.
3. **Log del seed desfasado**: `scripts/seed.ts:82` informa «12 tags garantizadas» pero `SEED_TAGS` tiene 14. Cosmético.

## 9. Documentación y ADR (FR-009)

- **Sin ADR nuevo** (FR-009: «no se espera ADR: el borrado físico de filas de catálogo sin dependencias ya tiene precedente en 004/037»); la decisión de ciclo de vida queda registrada en la spec y en el roadmap. ADR 0018 (mantenimiento del catálogo) **no se toca**: su afirmación «RESTRICT queda como auditoría del borrado» sigue siendo cierta — 030 la complementa con la guarda explícita.
- **AGENTS.md**: bloque de convención «Eliminación de etiquetas sin uso (030)» (regla única `Tag.deletionBlocker`, `isDeletable` en el DTO, `deleteIfUnused`, revalidación acotada a `/tags`, diálogo con error inline a nivel del listado, e2e con fixture SQL + teardown).
- **Roadmap** (`specs/001-family-wallet/spec.md:49`): fila 030 «Futura» → «Completada» con nota de cierre del ciclo de vida resultante (activa ⇄ inactiva → eliminada solo sin uso).
- **`docs/architecture/`**: variante «Eliminar una etiqueta inactiva sin uso (feature 030)» en `diagrams/gestion-tags-secuencia.md` (mismo patrón que la variante 037 en `panel-cuentas-sequence.md`) y `overview.md` (lista de componentes UI de `/tags`, línea ~187).

## 10. Matriz de cobertura de tests (FR-008 / SC-001..SC-005)

| Nivel | Fichero | Qué congela |
|---|---|---|
| Dominio (node) | `src/domain/tag/Tag.test.ts` (extensión) | `deletionBlocker`: protegida → `ProtectedTagError` (aún inactiva y sin uso, FR-003); activa → `TagNotInactiveError` (FR-001); inactiva con movimientos → `TagInUseError` (FR-002); inactiva sin uso → `null`; inmutabilidad (la entidad original no cambia) |
| Aplicación (node) | `src/application/tag/DeleteTag.test.ts` (nuevo) | inexistente → `TagNotFoundError("La etiqueta ya no existe.")` sin tocar el puerto de escritura; cada bloqueante lanza su error **sin llamar a `deleteIfUnused`**; eliminable → `deleteIfUnused(tag)` con la entidad resuelta; `false` del puerto (carrera) → `TagInUseError` |
| Aplicación (node) | `src/application/tag/ListTagCatalog.test.ts` (extensión) | `isDeletable` true solo para inactiva sin movimientos y no protegida; false para activa sin uso, inactiva con movimientos y protegida; firma del DTO |
| Aplicación (node) | `InMemoryCatalogTagRepository.ts` (amend) | doble con `movementCounts` + `deleted` para los dos tests anteriores |
| Infra (node, libsql `:memory:` + migraciones) | `src/infrastructure/db/DrizzleRepositories.test.ts` (extensión del bloque `DrizzleTagRepository`) | `countMovementsByTag` agrupa por `tag_id` e ignora `tag_id` nulo; `deleteIfUnused` borra la sin uso y devuelve `true`; **no borra** la que aún tiene movimientos y devuelve `false` (FK RESTRICT intacta); `RangeError` con id nulo |
| Action (node) | `src/infrastructure/primary/actions/delete-tag.action.test.ts` (nuevo) | éxito + `revalidatePath("/tags")`; Zod sin delegar; `TagNotFoundError` → revalida + mensaje exacto; `TagInUseError`/`TagNotInactiveError`/`ProtectedTagError` → su mensaje sin revalidar; error genérico sin fuga |
| Componente (ui, jsdom) | `src/infrastructure/primary/ui/delete-tag-dialog.test.tsx` (nuevo) | textos congelados con el nombre; FormData `tagId`; éxito → cierre + toast «Etiqueta eliminada»; error → `role="alert"` inline y permanece abierto; «Eliminando…» deshabilita ambos botones; Cancelar/Escape sin action |
| Componente (ui, jsdom) | `src/infrastructure/primary/ui/tag-catalog.test.tsx` (extensión) | inactiva eliminable → `[Mover…, Reactivar, Eliminar…]`; inactiva no eliminable → `[Mover…, Reactivar]`; activa → sin «Eliminar…»; «Eliminar…» abre el `AlertDialog` «Eliminar etiqueta» montado a nivel del listado |
| E2E (Playwright) | `e2e/eliminar-etiquetas.spec.ts` (nuevo) | flujo crítico E1–E6 con fixture SQL + etiqueta propia + teardown idempotente (§6) |

## 11. Puntos NEEDS CLARIFICATION — resueltos

Ninguno queda abierto: el Technical Context del plan arranca sin desconocidos. Las decisiones de la spec (etapa tras desactivar, guarda dura de histórico, confirmación estática) llegan cerradas de clarify y este research las traduce a diseño verificando contra el código real los tres puntos que la spec delegaba al plan: **dónde vive la regla** (§1), **cómo se lee el uso** (§2) y **cómo se materializa el borrado sin poner en riesgo el histórico** (§3).
