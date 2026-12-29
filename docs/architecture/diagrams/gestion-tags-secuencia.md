# Secuencia: mantenimiento del catálogo de etiquetas (feature 004)

Fusión de dos etiquetas — la operación más rica del mantenimiento (`/tags`). Renombrar, desactivar y reactivar siguen el mismo recorrido con su acción y diálogo correspondientes.

> **Nota (026)**: desde `026-categorias-tags` el catálogo de `/tags` está **agrupado por categorías** (ADR 0022) y cada menú ⋮ de etiqueta gana «Mover a categoría…» como primer ítem — ese flujo vive en [categorias-secuencia.md](./categorias-secuencia.md). El recorrido de la fusión y del resto de operaciones 004 no cambia.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant C as TagCatalog (client)
    participant M as MergeTagsDialog
    participant A as mergeTags (Server Action)
    participant UC as MergeTags (aplicación)
    participant R as DrizzleTagRepository (tx)
    participant P as "/tags page.tsx (server)"

    U->>C: menú ⋮ de «super-casa» → «Fusionar en otra…»
    C->>M: abre con el DTO de la absorbida (capturado en estado)
    U->>M: elige «supermercado» como resultante → «Fusionar» (controles deshabilitados en vuelo)
    M->>A: submit FormData { absorbedId, targetId }
    A->>A: mergeTagsSchema.safeParse (Zod: ids numéricos)
    A->>UC: execute({ absorbedId, targetId })
    UC->>R: findById(absorbedId), findById(targetId)
    R-->>UC: ambas existen, distintas
    UC->>UC: isProtectedTagSlug(ambos slugs) → false (protegida absorbida O resultante → ProtectedTagError)
    UC->>R: mergeInto(absorbedId, targetId)
    R->>R: tx: UPDATE movements SET tag_id=target WHERE tag_id=absorbed → n (sin tocar updated_at)
    R->>R: tx: DELETE tags WHERE id=absorbed (tras reasignar, RESTRICT permite)
    R-->>UC: { reassignedMovements: n }
    UC-->>A: ok
    A->>P: revalidatePath("/", "layout") — Select de alta/edición y desgloses frescos (FR-009)
    A-->>M: { status: "success", message }
    M-->>U: cierra + toast «Etiquetas fusionadas»
    P-->>U: lista sin «super-casa» (server render revalidado)
    Note over U,P: listados, cierres, /summary y /annual recalculan por sí mismos (joins vivos): «supermercado» acumula ambos importes, totales globales idénticos (SC-002)
```

Reactivar es la excepción de forma: ítem de menú directo → `reactivateTag` (action directa + `useTransition`, familia ADR 0015) → toast; sin diálogo ni formulario.

## Variante: eliminar una etiqueta inactiva sin uso (feature 030)

Etapa final del ciclo de vida de la etiqueta: «Eliminar…» solo se ofrece en filas **inactivas sin movimientos** (`CatalogTagDTO.isDeletable`, calculado en `ListTagCatalog` desde `Tag.deletionBlocker` — la regla única del dominio). El menú de las activas y de las inactivas con histórico no cambia.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant P as "/tags page.tsx (server)"
    participant C as TagCatalog (client)
    participant D as DeleteTagDialog (AlertDialog)
    participant A as deleteTag (Server Action)
    participant UC as DeleteTag (aplicación)
    participant R as DrizzleTagRepository

    P->>R: ListTagCatalog: findAll() ∥ countMovementsByTag()
    R-->>P: etiquetas + Map<tagId, movimientos>
    P->>P: CatalogTagDTO.isDeletable = tag.deletionBlocker(count) === null
    P-->>C: grupos renderizados (solo las inactivas sin uso ofrecen «Eliminar…»)
    U->>C: ⋮ de la fila inactiva → «Eliminar…»
    C->>D: monta instancia fresca a nivel del listado (estado deleting)
    U->>D: «Eliminar» (submit del form, hidden tagId)
    D->>A: deleteTag(prevState, formData)
    A->>A: Zod tagId (falla → error, sin tocar nada)
    A->>UC: execute({ id: TagId })
    UC->>R: findById(id)
    R-->>UC: Tag (null → TagNotFoundError «La etiqueta ya no existe.» → revalida + error)
    UC->>R: countMovementsByTag()
    R-->>UC: conteos
    UC->>UC: tag.deletionBlocker(counts.get(id) ?? 0)
    Note over UC: protegida / activa / en uso → lanza su error de dominio (sin escribir)
    UC->>R: deleteIfUnused(tag)
    R->>R: DELETE tags WHERE id = ? AND NOT EXISTS (movements con ese tag_id)
    R-->>UC: true (false en carrera → TagInUseError)
    A->>A: revalidatePath("/tags") — solo en éxito y en not-found (acotado)
    A-->>D: { status: "success", message: "Etiqueta eliminada" }
    D->>D: onClose() + toast.success
    Note over C,P: la fila desaparece del catálogo sin recarga (URL intacta).<br/>Ninguna vista numérica cambia — la etiqueta no tenía movimientos
```

> El error de guarda se muestra **inline** en el diálogo (`role="alert"`, diálogo abierto): el listado sobrevive y el error esperable —«tiene movimientos asociados» tras un affordance obsoleto por una fusión en otra pestaña— debe poder leerse antes de cerrar (variante `DeleteCategoryDialog`, no la de cerrar-y-tostar de 037). La revalidación va acotada a `/tags` porque una inactiva sin uso no vive en ninguna otra superficie (Select, chips, agregados).
