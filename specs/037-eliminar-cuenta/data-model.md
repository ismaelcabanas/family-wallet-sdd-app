# Data Model — Eliminación de cuentas (037)

**Feature**: 037-eliminar-cuenta | **Fecha**: 2026-12-06

Sin entidades nuevas de dominio ni de esquema (spec, Key Entities): la feature añade una **operación de ciclo de vida** sobre la aggregate ya existente — eliminar una cuenta con borrado físico en cascada. El único cambio estructural es un **método de puerto** y su implementación transaccional; el resto son un caso de uso, una action y un diálogo. **Sin migraciones, sin seed, sin cambios de dominio** (research §3).

## 1. Dominio — INTACTO (referencia)

- `Account` (`src/domain/account/Account.ts`): `{ id: AccountId | null; name: string | null; type: AccountType; memberId: MemberId | null }`, frozen. `create/rehydrate/rename` sin cambios. **No gana `delete()` ni estado**: la eliminación es ungated (FR-004) y no añade invariantes; la irreversibilidad es propiedad de la operación de persistencia, no de la entidad.
- `Member` (`src/domain/member/Member.ts`): intacto. Se elimina **en la cascada** de su cuenta personal (FR-005): sin superficie propia sin cuenta, no necesita método propio.
- Excepciones reutilizadas tal cual: `AccountNotFoundError` («La cuenta seleccionada no existe.», `src/domain/account/AccountErrors.ts`) — única regla de la feature: **la cuenta debe existir** (re-validación en servidor de cada envío, incluido el doble envío).
- `Movement`, `Money`, tags y categorías: intactos y ortogonales (se borran **filas** de movimientos; las etiquetas, globales, jamás se tocan — `movements.tag_id ON DELETE RESTRICT` no interviene).

## 2. Aplicación — caso de uso `DeleteAccount` (nuevo)

```ts
// src/application/account/DeleteAccount.ts
class DeleteAccount {
  constructor(accounts: AccountRepository) {}
  async execute(id: AccountId): Promise<void>   // void: no hay nada que devolver (FR-003: irreversible)
}
```

Flujo (espejo de `RenameAccount`): `accounts.findById(id)` → `null` ⇒ lanza `AccountNotFoundError` → `accounts.deleteCascade(account)` con la entidad resuelta. **Sin guardas de negocio** (FR-004: cualquier cuenta, incluida la común) — la única validación es la existencia.

## 3. Puerto `AccountRepository` — método nuevo de propósito específico

```ts
// src/application/account/AccountRepository.ts (amend; findAll/findById/findByName/update intactos)
export interface AccountRepository {
  ...
  deleteCascade(account: Account): Promise<void>;
}
```

**Contrato del método** (congelado): elimina **la cuenta, todos sus movimientos (todos los meses y años), sus configs (ingreso regular, aportación, ahorro), sus registros de meses y —si es personal— su miembro atribuido**, en una única transacción todo-o-nada (FR-003/FR-005). Recibe la **entidad ya resuelta** (el caso de uso validó existencia): el adaptador consume `account.id` y `account.memberId`. Lanza `RangeError` si `account.id === null` (paridad con `update`). El **orden SQL vive en el adaptador** (infraestructura), no en la aplicación.

Precedentes de estilo: `MovementRepository.retagMovements` (029, método de puerto específico), `CategoryRepository.delete` (026), `withdrawMaterializationForMovement` (tx multi-agregado en un método de repo).

### 3.1 Implementación Drizzle (orden congelado, una `db.transaction`)

`DrizzleAccountRepository.deleteCascade` ejecuta, dentro de `db.transaction`:

| Paso | Tabla(s) | Condición |
|---|---|---|
| 1 | `movements` | `account_id = account.id` |
| 2 | `regular_income_months` → `regular_incomes` | meses por config de la cuenta → config por `account_id` |
| 3 | `common_contribution_months` → `common_contributions` | idem |
| 4 | `savings_allocation_months` → `savings_allocations` | idem |
| 5 | `accounts` | `id = account.id` |
| 6 | `members` (solo si `account.memberId !== null`) | `id = account.memberId` |

- Los `*_months` se borran **explícitamente antes que su config** (no se confía en la FK `ON DELETE cascade` nunca ejercitada en runtime, ni en el `PRAGMA foreign_keys` del driver — research §1).
- Los enlaces blandos `common_contribution_months.movement_id` / `savings_allocation_months.movement_id` (sin FK) desaparecen con sus filas de registro: sin huérfanos por construcción (FR-006).
- Eliminar una cuenta **no toca dato alguno de las demás** (FR-004): todas las condiciones acotan por `account_id`/`id`; las configs de aportación de otras cuentas personales permanecen operativas.
- **Atomicidad**: cualquier fallo revierte toda la tx (Edge Case «Atomicidad»; paridad `DrizzleSheetImportRepository.persist`).

## 4. Frontera inbound (adaptador primary)

### 4.1 Server Action `deleteAccount` (nueva)

```ts
// src/infrastructure/primary/actions/delete-account.action.ts
export type DeleteAccountState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };          // sin values: no hay campos visibles

deleteAccount(_prevState: DeleteAccountState, formData: FormData): Promise<DeleteAccountState>
```

Zod `z.coerce.number().int().positive()` sobre `formData.get("accountId")` (patrón `delete-movement.action.ts`). Efectos: `revalidatePath("/", "layout")` en éxito **y** en `AccountNotFoundError` (doble envío idempotente). Contrato completo de mensajes y mapeo en [contracts/delete-account-action.md](./contracts/delete-account-action.md).

### 4.2 UI (nuevo `DeleteAccountDialog` + amend `AccountCardGrid`)

- `DeleteAccountDialog({ account: AccountDTO; onClose: () => void })`: `AlertDialog` con texto estático por tipo de cuenta, `useActionState(deleteAccount)`, hidden `accountId`, submit `variant="destructive"`. Montado **dentro de la tarjeta** (excepción documentada 020/008, FR-007), instancia fresca por apertura (`deleteOpen`).
- `AccountCardGrid`: ítem «Eliminar cuenta…» último de ambos menús ⋮ con `DropdownMenuSeparator` y `variant="destructive"`; **estado vacío** propio cuando `accounts.length === 0`.
- `/`, `/accounts/[accountId]`, `/import`: **sin cambios** — `notFound()` ya cubre la URL de cuenta eliminada; el selector de `/import` relee por render; los agregados recalculan por construcción al desaparecer los movimientos (FR-006 gratis).

## 5. Vistas derivadas (sin código nuevo, por construcción)

`/summary`, `/annual`, informe anual y KPIs leen movimientos por puertos existentes (`listByMonth`/`listByYear`/cierres): al desaparecer los movimientos de la cuenta, los totales y desgloses recalculan **sin ellos** de forma retroactiva (FR-003/FR-006). El `memberBreakdown` del resumen deriva de `MovementDTO` (accountId), no de la tabla `members`: sin filas huérfanas ni descuadres. La URL directa de cuenta eliminada → `notFound()` → 404 (mismo camino que un id inválido hoy).

## 6. Validación por capa

| Regla | Frontera (Zod/action) | Aplicación (caso de uso) | Dominio | Persistencia (tx) |
|---|---|---|---|---|
| accountId entero positivo (FormData) | ✅ Zod | — | — | — |
| Cuenta existe (re-validación por envío) | — | ✅ `findById` → `AccountNotFoundError` | ✅ excepción existente | — |
| Guardas de negocio | — | — | — | — (FR-004: no existen, decisión deliberada) |
| Cascada completa (movimientos de todos los meses, configs, registros, miembro) | — | — | — | ✅ orden §3.1 |
| Atomicidad todo-o-nada | — | — | — | ✅ `db.transaction` |
| Aislamiento del resto de cuentas | — | — | — | ✅ condiciones por `account_id` |
| Texto de confirmación estático informado | ✅ UI (ui-contract) | — | — | — |

## 7. Diagrama de clases (diseño)

```mermaid
classDiagram
    direction LR

    class DeleteAccountDialog {
        <<adapter inbound · client · AlertDialog>>
        +props: account AccountDTO, onClose()
        useActionState(deleteAccount)
        texto estático por account.type
    }
    class AccountCardGrid {
        <<adapter inbound · client · AMEND>>
        ítem «Eliminar cuenta…» último en ambos menús ⋮
        estado vacío accounts.length === 0
        monta el diálogo dentro de la tarjeta (excepción 020/008)
    }
    class deleteAccountAction {
        <<adapter inbound · server action>>
        +deleteAccount(prevState, formData) DeleteAccountState
        Zod accountId · revalidatePath layout
    }
    class DeleteAccount {
        <<application use case · nuevo>>
        +execute(id AccountId) void
        findById → AccountNotFoundError
        sin guardas (FR-004)
    }
    class AccountRepository {
        <<application port · AMEND>>
        +findAll() AccountDTO[]
        +findById(id) Account·null
        +findByName(name) Account·null
        +update(account) Account
        +deleteCascade(account) void
    }
    class DrizzleAccountRepository {
        <<adapter outbound · AMEND>>
        db.transaction: movements → *_months → configs → account → member
    }
    class Account {
        <<domain entity · INTACTO>>
        id·name·type·memberId
    }
    class Member {
        <<domain entity · INTACTO>>
        eliminado en cascada (FR-005)
    }
    class AccountNotFoundError {
        <<domain error · existente>>
        «La cuenta seleccionada no existe.»
    }
    class AccountId {
        <<domain VO · branded int>>
    }

    AccountCardGrid --> DeleteAccountDialog : abre (⋮ «Eliminar cuenta…»)
    DeleteAccountDialog --> deleteAccountAction : form + hidden accountId
    deleteAccountAction --> DeleteAccount : execute(id)
    DeleteAccount --> AccountRepository : findById / deleteCascade
    AccountRepository <|.. DrizzleAccountRepository : implementa
    DeleteAccount ..> Account : entidad resuelta
    DeleteAccount ..> AccountNotFoundError : si no existe
    DeleteAccount ..> AccountId : valida
    DrizzleAccountRepository ..> Account : id + memberId
    DrizzleAccountRepository ..> Member : borra en cascada (personales)
```

> Dependencias siempre hacia el dominio (constitución VII). El dominio queda intacto: la cascada es una operación de ciclo de vida del agregado cuya semántica de orden vive en el adaptador outbound; la aplicación solo orquesta existencia → delegación. Ningún consumidor de lectura cambia (§5).

## 8. Glosario ES ↔ EN (constitución VI)

| Español (UI/spec) | Inglés (código) | Nota |
|---|---|---|
| Eliminación de cuenta (borrado físico en cascada) | `deleteCascade(account: Account)` | método de puerto; cuenta, movimientos, configs, registros y miembro en una tx |
| Cuenta sacrificial (e2e) | sacrificial account | creada por SQL dentro de la spec, con teardown idempotente (research §6) |
| Confirmación explícita informada (texto estático) | static confirmation copy | sin recuentos ni tecleo del nombre (clarify 2026-12-06) |
| Doble envío | double submit | revalidación en el camino `AccountNotFoundError` lo hace idempotente |
| Enlace blando | soft link (`movement_id` sin FK) | desaparece con su fila de registro de mes |
| Alcance sin guardas | ungated scope | FR-004: cualquier cuenta, incluida la común |
