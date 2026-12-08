# UI Contract: Categoría visible en el chip de etiqueta del listado de movimientos

**Feature**: `038-categoria-en-listado` | 2026-12-08

**Componentes**: `src/infrastructure/primary/ui/grouped-movement-list.tsx` (client; **MODIFICADO**: chip compuesto) | **Actions**: `src/infrastructure/primary/actions/move-tag-to-category.action.ts` y `rename-category.action.ts` (**MODIFICADAS**: revalidación de layout).

**Fuente de datos**: sin lecturas nuevas. La categoría viaja dentro de `MovementDTO.tag.category` (amend de `MovementTagDTO`, data-model) servida por la lectura del mes existente (`ListMovements` → `selectMonthRows` con un segundo `leftJoin` a `tag_categories`). La UI no consulta, no recorre el catálogo, no deduce ni recalcula nada (FR-003).

---

## §1 `GroupedMovementList` — chip de etiqueta con categoría

### §1.1 Regla única de presentación

`showPrefix = movement.tag.category !== null && !movement.tag.category.isDefault`

- `isDefault` llega computed en el DTO (derivado del slug de la categoría en el mapper — nunca del nombre visible: renombrar la genérica no la muestra, escenario 8).
- Aplica a **ambos tratamientos de chip** (activo e inactivo de 034), a todas las cuentas, a cualquier mes consultado y **con el modo selección activo** (el chip vive en la celda de contenido, ajena al checkbox; las filas siguen siendo seleccionables — escenario 5).
- Sin chip nuevo: **un único chip** por fila con etiqueta (FR-001); las filas sin etiqueta siguen sin chip (escenario 3).

### §1.2 Chip activo con categoría real

```tsx
<span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
  {showPrefix ? (
    <span className="text-muted-foreground/80">
      {movement.tag.category.name}
      <span aria-hidden="true"> · </span>
    </span>
  ) : null}
  {movement.tag.name}
</span>
```

- **Nombre accesible** del chip: «{Categoría} {Etiqueta}» (el «·» es `aria-hidden`; ambos nombres viajan — FR-001).
- Sin `title` nuevo, sin `data-inactive`, sin atributos data nuevos: pixel-idéntico a hoy cuando `showPrefix` es falso (genérica, join degradado o sin etiqueta).

### §1.3 Chip inactivo con categoría real (034)

Mismo prefijo dentro del tratamiento desaturado; `data-inactive="true"`, sufijo accesible al final del contenido e `title` compuesto:

```tsx
<span
  className="rounded-full border border-dashed px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
  title="{Categoría} · {Etiqueta} (inactiva)"
  data-inactive="true"
>
  {/* mismo prefijo que §1.2 */}
  {movement.tag.name}
  <span className="sr-only"> (inactiva)</span>
</span>
```

- Con `showPrefix` falso: exactamente el chip inactivo de 034 (title «{Etiqueta} (inactiva)»).
- La distinción de inactiva sigue sin depender solo del color (borde discontinuo + marca textual).

### §1.4 Estilo congelado del prefijo

- Tono subordinado: `text-muted-foreground/80` en ambos tratamientos (un solo utility, color-mix sobre el token — subordina sobre `bg-secondary` y sobre el apagado de la inactiva).
- Separador: «·» (confirma la conjetura de la spec), dentro del span del prefijo (hereda el tono) y `aria-hidden`.
- **Sin recorte**: nunca `truncate`/`whitespace-nowrap` — el chip muestra el texto completo envolviendo en más líneas si hace falta (edge case de nombre largo, SC-005); nota, importe y acciones de la fila permanecen visibles.
- El chip es **informativo** (escenario 10): no es enlace ni control — sin handlers, sin navegación; la gestión de categorías vive solo en `/tags` (FR-005).

### §1.5 No-contratos del listado

Agrupación por fecha, nota, badge de naturaleza, importe firmado, ✏️/🗑️, estado vacío, modo selección completo (barra, checkboxes, exclusiones por `isProtectedTagSlug`, `BulkRetagDialog`), diálogos por fila (editar/eliminar/alta con tanda) — intactos (025/029/034).

## §2 Lectura del mes (contrato interno de datos)

| Aspecto | Contrato |
|---|---|
| DTO | `MovementTagDTO = { id, name, slug, status, category: { name, isDefault } \| null }` (amend documentado; `MovementDTO` intacto en forma) |
| Origen | `DrizzleMovementRepository.selectMonthRows()` añade `tagCategoryName`/`tagCategorySlug` al SELECT con `leftJoin(tagCategories, eq(tagCategories.id, tags.categoryId))`; `mapJoinedRowToMovementDTO` compone `tag.category` con `isDefault: isDefaultCategorySlug(slug)` |
| Cobertura | `listByMonthAndAccount` (página de cuenta), `listByMonth`, `listByYear`, `listByYearAndAccount` — mismas firmas |
| Consumidores | solo la UI del listado de la página de cuenta; agregados e informes reciben el campo y lo ignoran (FR-003) |
| Página | `src/app/accounts/[accountId]/page.tsx` sin cambios: la misma lectura sirve el dato |

## §3 Actions de categoría — revalidación ampliada (FR-004)

| Action | Antes (026) | Ahora |
|---|---|---|
| `moveTagToCategory` | `revalidatePath("/tags")` | `revalidatePath("/", "layout")` |
| `renameCategory` | `revalidatePath("/tags")` | `revalidatePath("/", "layout")` |
| `deleteCategory` | `revalidatePath("/tags")` | sin cambios (solo elimina categorías vacías: ninguna fila puede referenciarla) |

- Paridad con las operaciones de etiquetas visibles fuera de `/tags` (rename/merge/deactivate/reactivate/create — 027).
- Collateral cubierto: los grupos del Select «Etiqueta» de la página de cuenta (nombres de categoría de `ListGroupedActiveTags`) quedan frescos tras renombrar/mover (latencia latente desde 027).
- Zod, mensajes y estados de las actions: sin cambios.

## §4 Literales congelados (es)

«{Categoría} · {Etiqueta}» (contenido visible del chip compuesto), «·» (separador, aria-hidden), «{Categoría} · {Etiqueta} (inactiva)» (title del chip inactivo con prefijo), «{Etiqueta} (inactiva)» (title del chip inactivo sin prefijo — 034 intacto), « (inactiva)» (sufijo accesible — 034 intacto).

## §5 Cobertura de tests UI (resumen — detalle en tasks)

- `grouped-movement-list`: chip activo compuesto (texto exacto, prefijo `text-muted-foreground/80`, sin `title`); chip inactivo compuesto (title compuesto + `data-inactive` + sr-order); genérica oculta y genérica renombrada (chip como hoy); fila sin etiqueta; modo selección con fila seleccionable; protegida movida a categoría real con prefijo; nombre largo sin recorte.
- `DrizzleMovementRepository`: `tag.category` servido en las lecturas del builder (categoría real / genérica / genérica renombrada / sin etiqueta).
- Actions: `move-tag-to-category` y `rename-category` revalidan `("/", "layout")`; `delete-category` sigue en `/tags`.
- e2e `ver-categoria-en-listado.spec.ts`: recorrido completo (§ quickstart E1-E4) — cuenta 2 × 2026-11, posición alfabética última (research R5).

## §6 No-contratos (no cambian)

`movement-form.tsx` y diálogos de movimiento (Select ya agrupado por categoría, 027 — incluida la etiqueta inactiva como valor actual de 034), `edit-movement-dialog`/`create-movement-dialog`/`bulk-retag-dialog`, `tag-catalog.tsx` y todo `/tags` (004/026/027), `MonthStepper`, `AccountMonthKpis`, `/summary`, `/annual`, `/reports/*`, importador (028/036), materializaciones, dominio y esquema — reflejan la categoría por sus joins vivos sin cambios de contrato.
