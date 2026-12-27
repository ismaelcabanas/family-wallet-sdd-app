# Data Model — Eliminación de etiquetas sin uso (030)

**Feature**: 030-eliminacion-etiquetas | **Fecha**: 2026-12-27

Sin entidades nuevas de dominio ni de esquema (spec, Key Entities): la feature añade la **etapa final del ciclo de vida** de un agregado ya existente — `Tag` gana la regla de eliminabilidad y una vía de borrado físico. Los cambios estructurales son: un método en la entidad, dos errores de dominio, dos métodos de puerto (y su implementación Drizzle), un campo en `CatalogTagDTO`, un caso de uso, una action y un diálogo. **Sin migraciones, sin seed, sin cambios de esquema** (research §1–§3).

## 1. Dominio — `Tag` ampliado en su gestión (FR-001/FR-002/FR-003)

- `Tag` (`src/domain/tag/Tag.ts`): `{ id: TagId | null; name; slug; status: TagStatus; categoryId }`, frozen. `create/rehydrate/rename/withStatus/moveToCategory` **sin cambios**. Gana:
  - `deletionBlocker(movementCount: number): DomainError | null` — **única definición de la regla** (research §1), evaluada en este orden:

    | Condición (en orden) | Devuelve | FR |
    |---|---|---|
    | `isProtectedTagSlug(slug)` | `ProtectedTagError(name)` — «La etiqueta "{name}" pertenece al sistema y no puede modificarse.» | FR-003 (doble barrera: aunque esté inactiva y sin uso) |
    | `status !== "inactive"` | `TagNotInactiveError` — «Solo se pueden eliminar etiquetas inactivas. Desactívala antes de eliminarla.» | FR-001 (la desactivación es la antesala) |
    | `movementCount > 0` | `TagInUseError(name)` — «La etiqueta "{name}" tiene movimientos asociados y no puede eliminarse.» | FR-002 (guarda dura de histórico) |
    | ninguna | `null` → eliminable | — |

  - El conteo llega como parámetro (dato relacional: no puede vivir en la entidad congelada). La entidad no se muta: el método es una consulta pura.
- Errores (`src/domain/tag/TagErrors.ts`): **nuevos** `TagNotInactiveError` y `TagInUseError`; **reutilizados** `ProtectedTagError` y `TagNotFoundError` (esta última con mensaje específico en el caso de uso: «La etiqueta ya no existe.»).
- `TagStatus`, `TagId`, `TagSlug`, `SystemTags`, `TagCategory`, `Movement`: **intactos** (no hay tercer estado «eliminada»: el borrado es físico, FR-005).

### 1.1 Ciclo de vida resultante

```mermaid
stateDiagram-v2
    [*] --> Activa: Tag.create (004/017/027)
    Activa --> Inactiva: «Desactivar…» (004)
    Inactiva --> Activa: «Reactivar» (004)
    Inactiva --> [*]: «Eliminar…» (030) — solo sin movimientos asociados

    note right of Activa
        Las etiquetas de sistema («Aportación Común», «Ahorro»)
        nunca salen de Activa: ProtectedTagError al desactivar.
        Sin «Eliminar…» en el menú de las activas.
    end note
    note right of Inactiva
        Con movimientos: sin salida de eliminación (FR-002).
        Sin movimientos: eliminable (deletionBlocker → null).
    end note
```

## 2. Aplicación — caso de uso `DeleteTag` (nuevo)

```ts
// src/application/tag/DeleteTag.ts
class DeleteTag {
  constructor(tags: TagRepository) {}
  async execute(input: { id: TagId }): Promise<void>   // void: irreversible, nada que devolver (FR-005)
}
```

Flujo (paridad `DeactivateTag`/`DeleteCategory`: existencia → guardas → borrado):

1. `tags.findById(input.id)` → `null` ⇒ lanza `TagNotFoundError("La etiqueta ya no existe.")` (doble envío / id inexistente, Edge Case).
2. `counts = await tags.countMovementsByTag()`; `blocker = tag.deletionBlocker(counts.get(input.id) ?? 0)`.
3. `blocker !== null` ⇒ **lanza el error devuelto** (re-validación en servidor de FR-001/002/003: ninguna escritura).
4. `deleted = await tags.deleteIfUnused(tag)`; `!deleted` ⇒ lanza `TagInUseError(tag.name)` (carrera entre la lectura y el `DELETE` — research §3).

## 3. Puerto `TagRepository` — dos métodos nuevos

```ts
// src/application/tag/TagRepository.ts (amend; los 9 métodos existentes intactos)
export interface TagRepository {
  ...
  countMovementsByTag(): Promise<Map<number, number>>;
  deleteIfUnused(tag: Tag): Promise<boolean>;
}
```

| Método | Contrato (congelado) |
|---|---|
| `countMovementsByTag()` | Devuelve, **en una sola lectura agregada**, el nº de movimientos por `tagId` (solo aparecen las etiquetas con ≥ 1; ausente ⇒ 0). Lo consumen `ListTagCatalog` (affordance, sin N+1) y `DeleteTag` (guarda). Nunca filtra por cuenta/mes/año: «sin uso» es global (spec: «en ningún mes ni año»). |
| `deleteIfUnused(tag)` | Borra físicamente la fila de `tags` **si y solo si** ningún movimiento la referencia: `DELETE FROM tags WHERE id = ? AND NOT EXISTS (SELECT 1 FROM movements WHERE tag_id = tags.id)`. Devuelve `true` si borró exactamente una fila; `false` si la etiqueta ya no existe o ganó movimientos (sin error, sin efecto). `RangeError` si `tag.id === null` (paridad `update`). No toca `movements` ni `tag_categories`. |

### 3.1 Implementación Drizzle (`DrizzleTagRepository`, amend)

- `countMovementsByTag`: `select({ tagId, count: count(*) }).from(movements).where(isNotNull(tagId)).groupBy(tagId)` → `new Map(...)` con `Number(count)`. Índice existente `idx_movements_tag_id`.
- `deleteIfUnused`: `delete(tags).where(and(eq(tags.id, tag.id), notExists(select({ id }).from(movements).where(eq(movements.tagId, tag.id)))))` → `rowsAffected === 1`.
- `movements.tag_id ON DELETE RESTRICT` (ADR 0014) permanece como auditoría final del borrado; **no** es la guarda primaria (research §3: el pragma de FK no es contrato del driver ni está verificado en Turso).
- Precedentes de estilo: `mergeInto` (escritura del mismo puerto con `rowsAffected`), `CategoryRepository.delete`/`countTags` (026), `retagMovements` (029, condición en el `WHERE`), upserts condicionados de 032/033.

### 3.2 DTO del catálogo (amend)

```ts
// src/application/tag/dto.ts
export interface CatalogTagDTO {
  id: number; name: string; slug: string; status: TagStatus; isProtected: boolean;
  isDeletable: boolean;   // NUEVO: tag.deletionBlocker(countMovements) === null — calculado solo en ListTagCatalog
}
```

`ListTagCatalog.execute()` añade `countMovementsByTag()` al `Promise.all` (misma firma de salida `TagCatalogGroupDTO[]`; `page.tsx` intacto). La UI **solo lee** `isDeletable`.

## 4. Frontera inbound (adaptador primary)

### 4.1 Server Action `deleteTag` (nueva)

```ts
// src/infrastructure/primary/actions/delete-tag.action.ts
export type TagActionState =  // reutilizado de tag-actions.schema.ts
  | { status: "idle" } | { status: "success"; message: string } | { status: "error"; message: string };

deleteTag(_prevState: TagActionState, formData: FormData): Promise<TagActionState>
```

Zod `deleteTagSchema = { tagId: z.coerce.number().int().positive() }` sobre `formData.get("tagId")`. Efectos: `revalidatePath("/tags")` en éxito **y** en `TagNotFoundError`. Contrato completo en [contracts/delete-tag-action.md](./contracts/delete-tag-action.md).

### 4.2 UI (nuevo `DeleteTagDialog` + amend `TagCatalog`)

- `TagCatalog` (`tag-catalog.tsx`): estado `deleting: CatalogTagDTO | null`; en la rama **inactiva** del menú ⋮, tras «Reactivar», si `tag.isDeletable` → `DropdownMenuSeparator` + `DropdownMenuItem variant="destructive"` «Eliminar…» → `setDeleting(tag)`. Rama **activa intacta**. Diálogo montado a nivel del listado.
- `DeleteTagDialog({ tag: CatalogTagDTO; onClose })`: `AlertDialog` con texto estático (ui-contract §2), `useActionState(deleteTag)`, hidden `tagId`, submit destructivo, **error inline**.
- `src/app/tags/page.tsx`: **intacto**.

## 5. Vista derivadas (sin código nuevo, por construcción)

Una etiqueta eliminable es **inactiva y sin movimientos**: no está en el Select «Etiqueta» (solo activas, `ListGroupedActiveTags`), no tiene chips en listados, y `/summary`, `/annual`, `/reports`, KPIs y cierres computan **movimientos**, nunca etiquetas sin movimientos. Por eso tras el borrado **ninguna vista numérica cambia** (FR-006, esc. 8) y la revalidación se acota a `/tags` (research §4). La categoría de la etiqueta no se toca (puede quedar vacía: su gestión es la operación de 026). El nombre y el slug quedan liberados: una creación posterior con el mismo nombre es una etiqueta nueva sujeta a las unicidades vigentes (`lower(name)` UNIQUE, `slug` UNIQUE) — esc. 7.

## 6. Validación por capa

| Regla | Frontera (Zod/action) | Aplicación (caso de uso) | Dominio (`Tag`) | Persistencia |
|---|---|---|---|---|
| `tagId` entero positivo (FormData) | ✅ Zod | — | — | — |
| Etiqueta existe (re-validación por envío) | — | ✅ `findById` → `TagNotFoundError` | ✅ excepción existente | — |
| No es de sistema (FR-003) | — | ✅ lanza el bloqueante | ✅ `deletionBlocker` → `ProtectedTagError` | — (inactividad imposible por 004) |
| Está inactiva (FR-001) | — | ✅ lanza el bloqueante | ✅ `deletionBlocker` → `TagNotInactiveError` | — |
| Sin movimientos, en ningún mes ni año (FR-002) | — | ✅ lanza el bloqueante | ✅ `deletionBlocker` → `TagInUseError` | ✅ `NOT EXISTS` en el `DELETE` (+ FK `RESTRICT`) |
| Borrado físico, irreversible, de una sola fila (FR-005) | — | — | — | ✅ `DELETE … WHERE id = ?` |
| Categoría intacta (FR-005) | — | — | — | ✅ no se toca `tag_categories` |
| Affordance del menú comunica lo alcanzable (FR-001/FR-002) | ✅ UI lee `isDeletable` | ✅ `ListTagCatalog` lo calcula | ✅ `deletionBlocker` | ✅ `countMovementsByTag` |
| Confirmación estática informada (FR-004) | ✅ UI (ui-contract) | — | — | — |
| Refresco sin recarga manual (FR-006) | ✅ `revalidatePath("/tags")` | — | — | — |

## 7. Diagrama de clases (diseño)

```mermaid
classDiagram
    direction LR

    class TagCatalog {
        <<adapter inbound · client · AMEND>>
        +deleting: CatalogTagDTO | null
        rama inactiva del ⋮: «Reactivar» + «Eliminar…» si isDeletable
        monta el diálogo a nivel del listado
    }
    class DeleteTagDialog {
        <<adapter inbound · client · AlertDialog · nuevo>>
        +props: tag CatalogTagDTO, onClose()
        useActionState(deleteTag)
        texto estático · error inline role="alert"
    }
    class deleteTagAction {
        <<adapter inbound · server action · nuevo>>
        +deleteTag(prevState, formData) TagActionState
        Zod tagId · revalidatePath("/tags")
    }
    class ListTagCatalog {
        <<application use case · AMEND>>
        +execute() TagCatalogGroupDTO[]
        Promise.all(findAll, countMovementsByTag)
        isDeletable = tag.deletionBlocker(count) === null
    }
    class DeleteTag {
        <<application use case · nuevo>>
        +execute(input { id: TagId }) void
        findById → deletionBlocker → deleteIfUnused
    }
    class CatalogTagDTO {
        <<application DTO · AMEND>>
        id · name · slug · status · isProtected
        +isDeletable: boolean
    }
    class TagRepository {
        <<application port · AMEND>>
        +findById(id) Tag | null
        +findAll() Tag[]
        +countMovementsByTag() Map~number, number~
        +deleteIfUnused(tag) boolean
    }
    class DrizzleTagRepository {
        <<adapter outbound · AMEND>>
        GROUP BY tag_id (count)
        DELETE … AND NOT EXISTS(movements)
    }
    class Tag {
        <<domain entity · AMEND>>
        id · name · slug · status · categoryId
        +deletionBlocker(movementCount) DomainError o null
    }
    class TagNotInactiveError {
        <<domain error · nuevo>>
        «Solo se pueden eliminar etiquetas inactivas…»
    }
    class TagInUseError {
        <<domain error · nuevo>>
        «…tiene movimientos asociados y no puede eliminarse.»
    }
    class ProtectedTagError {
        <<domain error · existente>>
        «…pertenece al sistema y no puede modificarse.»
    }
    class TagNotFoundError {
        <<domain error · existente>>
        «La etiqueta ya no existe.»
    }

    TagCatalog --> DeleteTagDialog : abre (⋮ «Eliminar…» si isDeletable)
    DeleteTagDialog --> deleteTagAction : form + hidden tagId
    deleteTagAction --> DeleteTag : execute({ id })
    DeleteTag --> TagRepository : findById / countMovementsByTag / deleteIfUnused
    ListTagCatalog --> TagRepository : findAll / countMovementsByTag
    TagRepository <|.. DrizzleTagRepository : implementa
    DeleteTag ..> Tag : entidad resuelta
    ListTagCatalog ..> CatalogTagDTO : construye
    TagCatalog ..> CatalogTagDTO : lee isDeletable
    Tag ..> ProtectedTagError : devuelve
    Tag ..> TagNotInactiveError : devuelve
    Tag ..> TagInUseError : devuelve
    DeleteTag ..> TagNotFoundError : si no existe
    DeleteTag ..> TagInUseError : si deleteIfUnused → false
```

> Dependencias siempre hacia el dominio (constitución VII). La regla de ciclo de vida vive en la entidad; la aplicación la consulta para el affordance y la re-valida antes de escribir; la condición de integridad viaja además en la sentencia del adaptador outbound; la UI solo renderiza el flag y el estado de la action.

## 8. Glosario ES ↔ EN (constitución VI)

| Español (UI/spec) | Inglés (código) | Nota |
|---|---|---|
| Etiqueta sin uso | unused tag | `movementCount === 0` en cualquier mes y año; hoy `countMovementsByTag` no la contiene |
| Eliminable | deletable (`isDeletable`) | no protegida ∧ inactiva ∧ sin uso; único punto: `Tag.deletionBlocker(count) === null` |
| Impedimento de eliminación | deletion blocker (`deletionBlocker`) | el error de dominio que impide borrar, o `null` |
| Etiqueta con histórico (fixture e2e) | fixture tag with history | «Libros»: inactiva con un movimiento, creada por SQL en la spec y desmontada en `afterAll` |
| Borrado físico condicionado | conditional physical delete (`deleteIfUnused`) | `DELETE … WHERE id = ? AND NOT EXISTS (…)`; `false` si no se borró |
| Doble envío | double submit | revalidación en el camino `TagNotFoundError` lo hace idempotente |
| Nombre liberado | released name | tras el borrado, crear con el mismo nombre es una etiqueta nueva (no una restauración) |
