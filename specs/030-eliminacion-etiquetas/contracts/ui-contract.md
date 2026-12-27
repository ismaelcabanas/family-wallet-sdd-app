# Contrato UI — Eliminación de etiquetas sin uso (030)

**Feature**: 030-eliminacion-etiquetas | **Ficheros**: `src/infrastructure/primary/ui/tag-catalog.tsx` (amend) · `src/infrastructure/primary/ui/delete-tag-dialog.tsx` (nuevo)

FR-001 (vía en `/tags`), FR-002 (guarda de histórico comunicada por el menú), FR-004 (confirmación explícita informada), FR-006 (consistencia de vistas), FR-007 (patrones del repo). El detalle visual que la spec delega al plan queda congelado aquí.

## 1. Menú ⋮ de la fila de etiqueta (amend `tag-catalog.tsx`)

### 1.1 Ítems congelados (orden exacto)

**Fila activa no protegida** — **INTACTA** desde 004/027 (FR-001: el menú de las activas no cambia):

```text
Mover a categoría…
Renombrar…
Fusionar en otra…
Desactivar…
```

**Fila inactiva sin uso** (`tag.isDeletable === true`) — NUEVO ítem:

```text
Mover a categoría…
Reactivar
──────────────────────  (DropdownMenuSeparator — NUEVO)
Eliminar…               (variant="destructive" — NUEVO)
```

**Fila inactiva con histórico** (`tag.isDeletable === false`) — **INTACTA** (escenario 5: el menú comunica que no hay salida de eliminación):

```text
Mover a categoría…
Reactivar
```

**Fila protegida** («Aportación Común», «Ahorro»): intacta — único ítem «Mover a categoría…». Nunca alcanza la inactividad (004/033), luego jamás muestra «Eliminar…» (FR-003, doble barrera).

### 1.2 Reglas del ítem «Eliminar…»

- **Condición de render**: exclusivamente `tag.isDeletable` (flag del DTO calculado en `ListTagCatalog` a partir de `Tag.deletionBlocker`). La UI **no** evalúa `status`, `isProtected` ni conteos (constitución VII).
- **Posición**: siempre el último ítem, tras «Reactivar» y separado por `DropdownMenuSeparator` (separación visual de la acción destructiva e irreversible — paridad 037).
- **Estilo**: `DropdownMenuItem variant="destructive"` (prop ya usada por «Eliminar cuenta…» en 037). Sin cambios en el componente shadcn.
- **Iconografía**: sin icono (paridad con todos los ítems existentes del catálogo).
- **Etiqueta**: «Eliminar…» — elipsis porque abre diálogo; convención de «Eliminar…» de etiquetas y categorías.
- **Comportamiento**: `onSelect={() => setDeleting(tag)}`; cierra el menú y abre el diálogo.
- **Montaje del diálogo**: `{deleting ? <DeleteTagDialog tag={deleting} onClose={() => setDeleting(null)} /> : null}` **a nivel del listado** (convención «Diálogos por fila»: la fila desaparece en el commit de la revalidación y un diálogo anclado a ella perdería el estado de `useActionState`). Instancia fresca por apertura (estado `deleting: CatalogTagDTO | null`).

## 2. Diálogo de confirmación `DeleteTagDialog` (nuevo)

### 2.1 Estructura

- `AlertDialog` (familia destructiva del repo: plantilla `delete-category-dialog.tsx`), `role="alertdialog"`, foco atrapado, Escape = cancelar (FR-004 «operable por teclado, foco gestionado por el diálogo»).
- Montado abierto (`useState(true)`) + `onOpenChange` → cierre por overlay/Escape llama `close()` (sin efecto — FR-004, esc. 3).
- **Cabecera**: `AlertDialogTitle` **«Eliminar etiqueta»**.
- **Cuerpo**: `AlertDialogDescription` con los dos párrafos del §2.2 (estáticos salvo el nombre).
- **Pie**: `AlertDialogCancel` «Cancelar» (`disabled={isPending}`) + `<form action={formAction}>` con `<input type="hidden" name="tagId" value={tag.id} />` y `Button type="submit" variant="destructive"`: «Eliminar» / en pending «Eliminando…» (`disabled`). Botón afirmativo distinto de la cancelación (FR-004).
- **Estado**: `useActionState(deleteTag, { status: "idle" })` (FR-007). Efecto de resultado: éxito → `onClose()` + `toast.success(state.message)`. **Error → inline**: `<p role="alert" className="text-sm text-red-600">{state.message}</p>` dentro del form, diálogo **permanece abierto** (variante `DeleteCategoryDialog`: el listado sobrevive y el error esperable — «tiene movimientos asociados» tras un affordance obsoleto — debe poder leerse).

### 2.2 Textos estáticos congelados (FR-004: identifica la etiqueta, anuncia la definitividad y el alcance real; sin recuentos)

```text
"{tag.name}" desaparecerá del catálogo de forma definitiva: no hay papelera ni forma de deshacerlo.
No tiene movimientos asociados, así que ninguna cifra cambiará.
```

- `{tag.name}` es el nombre del DTO ya renderizado en la fila (interpolación de dato existente, no una lectura nueva — paridad 012/037).
- Comillas rectas dobles alrededor del nombre, como en los diálogos de 004/026 («Se eliminará la categoría "Comida"»).
- La cancelación (botón «Cancelar», Escape, clic fuera) no ejecuta la action: ningún efecto (FR-004, esc. 3).

### 2.3 Errores inline posibles (del contrato de la action)

| Condición | Texto en `role="alert"` |
|---|---|
| Ya eliminada / id inexistente | «La etiqueta ya no existe.» |
| Con movimientos (affordance obsoleto, p. ej. fusión en otra pestaña) | «La etiqueta "{nombre}" tiene movimientos asociados y no puede eliminarse.» |
| De sistema | «La etiqueta "{nombre}" pertenece al sistema y no puede modificarse.» |
| Aún activa | «Solo se pueden eliminar etiquetas inactivas. Desactívala antes de eliminarla.» |
| Zod / error inesperado | «No se ha podido eliminar la etiqueta. Inténtalo de nuevo.» |

## 3. Superficies sin cambios (FR-006, por construcción)

- **`src/app/tags/page.tsx`**: intacto — `ListTagCatalog` conserva la firma; el DTO llega enriquecido.
- **Filas activas, protegidas e inactivas con histórico**: menús idénticos a los actuales (pixel-idénticos; solo se añade el ítem en las inactivas eliminables).
- **Select «Etiqueta»** de alta/edición, retag masivo, importación, listados de movimientos, KPIs, cierres, `/summary`, `/annual`, informe anual: **sin cambios** — una inactiva sin uso no aparece en ninguno (research §4/§7).
- **Desaparición sin recarga manual** (FR-006, SC-003): `revalidatePath("/tags")` en la action; la fila desaparece en el commit de la revalidación con la URL intacta.

## 4. Anclas de accesibilidad y tests (estables)

| Elemento | Ancla |
|---|---|
| Trigger ⋮ | `button[aria-label="Acciones de {nombre}"]` (vigente) |
| Ítem de menú | `menuitem` con texto exacto «Eliminar…» (en la fila inactiva: junto a «Reactivar») |
| Diálogo | `role="alertdialog"`, nombre accesible «Eliminar etiqueta» |
| Cancelar | `button` «Cancelar» |
| Confirmar | `button` «Eliminar» (regex `/^Eliminar$/` en tests para no colisionar con el ítem del menú) |
| Error inline | `role="alert"` dentro del diálogo |
| Toast éxito | «Etiqueta eliminada» |
| Fila | `listitem` con `aria-label={tag.name}` (vigente) + chip «Inactiva» |
