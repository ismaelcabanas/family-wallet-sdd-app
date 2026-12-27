# Contrato de la Server Action: deleteTag (030)

**Feature**: 030-eliminacion-etiquetas | **Fichero**: `src/infrastructure/primary/actions/delete-tag.action.ts` | **Tipo**: action de formulario con `useActionState` (familia destructiva de `/tags`: `deleteCategory`, `deactivateTag`)

## 1. Firma y entrada

```ts
export type TagActionState =            // reutilizado de ./tag-actions.schema.ts
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

deleteTag(_prevState: TagActionState, formData: FormData): Promise<TagActionState>
```

- Entrada del form: **un único campo oculto** `tagId` (string de dígitos).
- Validación Zod de frontera: `deleteTagSchema = z.object({ tagId: z.coerce.number().int().positive() })` en `tag-actions.schema.ts` (junto a `deactivateTagSchema`/`reactivateTagSchema`).
- Instancia del caso de uso a nivel de módulo: `new DeleteTag(new DrizzleTagRepository(db))` (paridad `deactivate-tag.action.ts:17`).
- Sin `values` en el estado de error: no hay campos visibles que restaurar.

## 2. Comportamiento

1. Zod falla → `{ status: "error"; message: UNEXPECTED_ERROR }` sin tocar el caso de uso ni revalidar.
2. `DeleteTag.execute({ id: TagId(tagId) })`.
3. Éxito → `revalidatePath("/tags")` → `{ status: "success"; message: "Etiqueta eliminada" }`.
4. `TagNotFoundError` → **revalida también** (`revalidatePath("/tags")`) → `{ status: "error"; message: "La etiqueta ya no existe." }` — paridad `delete-movement.action.ts:47-51` y `delete-account.action.ts:41-44`: el doble envío sobre una fila obsoleta hace desaparecer la fila aunque la action «falle», sin estados corruptos (Edge Case «Etiqueta ya eliminada»).
5. `TagInUseError` / `TagNotInactiveError` / `ProtectedTagError` → `{ status: "error"; message: error.message }`, **sin revalidar** (nada cambió en el catálogo).
6. Cualquier otro error → `{ status: "error"; message: UNEXPECTED_ERROR }`, sin fuga de detalles al cliente.

## 3. Mensajes congelados

| Condición | Mensaje |
|---|---|
| Éxito (toast) | «Etiqueta eliminada» |
| `TagNotFoundError` (inline) | «La etiqueta ya no existe.» |
| `TagInUseError` (inline) | «La etiqueta "{nombre}" tiene movimientos asociados y no puede eliminarse.» |
| `ProtectedTagError` (inline) | «La etiqueta "{nombre}" pertenece al sistema y no puede modificarse.» |
| `TagNotInactiveError` (inline) | «Solo se pueden eliminar etiquetas inactivas. Desactívala antes de eliminarla.» |
| Zod / error inesperado | «No se ha podido eliminar la etiqueta. Inténtalo de nuevo.» |

## 4. Efectos

- `revalidatePath("/tags")` **solo** en éxito y en `TagNotFoundError` (vía de idempotencia); nunca en fallo de Zod, en los errores de guarda ni en errores genéricos.
- **Alcance acotado a `/tags`** (decisión del plan, research §4): una etiqueta eliminable es inactiva y sin movimientos, luego no vive en ninguna otra superficie (no está en el Select «Etiqueta», no tiene chips, los agregados computan movimientos). Regla documentada en AGENTS.md: las operaciones que solo tocan el catálogo van con `revalidatePath("/tags")` (`delete-category`); el layout es para las que se reflejan en el Select.
- La guarda de «sin uso» y el borrado condicionado viven en el caso de uso y el puerto (data-model §2–§3); la action no conoce tablas ni conteos.

## 5. Consumidor

`DeleteTagDialog` (ui-contract §2): submit del `<form>` con hidden `tagId`; éxito → cierre + `toast.success("Etiqueta eliminada")`; error → `role="alert"` inline con el diálogo abierto (el usuario cancela tras leerlo).
