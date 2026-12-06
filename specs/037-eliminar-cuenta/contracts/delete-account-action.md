# Contrato de la Server Action: deleteAccount (037)

**Feature**: 037-eliminar-cuenta | **Fichero**: `src/infrastructure/primary/actions/delete-account.action.ts` | **Tipo**: action de formulario con `useActionState` (familia destructiva: `deleteMovement`)

## 1. Firma y entrada

```ts
export type DeleteAccountState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

deleteAccount(_prevState: DeleteAccountState, formData: FormData): Promise<DeleteAccountState>
```

- Entrada del form: **un único campo oculto** `accountId` (string de dígitos).
- Validación Zod de frontera: `z.object({ accountId: z.coerce.number().int().positive() })` (patrón `delete-movement.action.ts`).
- Instancia del caso de uso a nivel de módulo: `new DeleteAccount(new DrizzleAccountRepository(db))` (paridad rename).
- Sin `values` en el estado de error: no hay campos visibles que restaurar.

## 2. Comportamiento

1. Zod falla → `{ status: "error"; message: UNEXPECTED_ERROR }` sin tocar el caso de uso ni revalidar.
2. `DeleteAccount.execute(AccountId(accountId))`.
3. Éxito → `revalidatePath("/", "layout")` → `{ status: "success"; message: "Cuenta eliminada" }`.
4. `AccountNotFoundError` → **revalida también** (`revalidatePath("/", "layout")`) → `{ status: "error"; message: "La cuenta seleccionada no existe." }` — paridad `delete-movement.action.ts:47-51`: el doble envío sobre una tarjeta obsoleta hace desaparecer la tarjeta aunque la action «falle», sin crear estados corruptos (Edge Case «Id inexistente o ya eliminada»).
5. Cualquier otro error → `{ status: "error"; message: UNEXPECTED_ERROR }`, sin fuga de detalles al cliente.

## 3. Mensajes congelados

| Condición | Mensaje |
|---|---|
| Éxito (toast) | «Cuenta eliminada» |
| `AccountNotFoundError` (toast de error) | «La cuenta seleccionada no existe.» (literal del dominio) |
| Zod / error inesperado | «No se ha podido eliminar la cuenta. Inténtalo de nuevo.» |

## 4. Efectos

- `revalidatePath("/", "layout")` **solo** en éxito y en `AccountNotFoundError` (vía de idempotencia); nunca en fallo de Zod ni en errores genéricos.
- La atomicidad de la cascada vive en el puerto (`deleteCascade`, data-model §3.1); la action no conoce tablas.
- Alcance de la revalidación: panel `/` (tarjetas), selector de `/import`, `/summary`, `/annual` e informe (páginas anidadas del layout) — FR-006 sin recarga manual.

## 5. Consumidor

`DeleteAccountDialog` (ui-contract §2): submit del `<form>` con hidden `accountId`; éxito → cierre + `toast.success`; error → cierre + `toast.error` (familia `delete-movement-dialog`).
