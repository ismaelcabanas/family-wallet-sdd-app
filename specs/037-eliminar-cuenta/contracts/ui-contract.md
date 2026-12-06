# Contrato UI — Eliminación de cuentas (037)

**Feature**: 037-eliminar-cuenta | **Ficheros**: `src/infrastructure/primary/ui/account-card-grid.tsx` (amend) · `src/infrastructure/primary/ui/delete-account-dialog.tsx` (nuevo)

FR-001 (vía), FR-002 (confirmación estática informada), FR-004 (alcance: ambos menús), FR-006 (consistencia de vistas), FR-007 (patrones del repo). El detalle visual que la spec delega al plan queda congelado aquí.

## 1. Menú ⋮ de la tarjeta (amend `account-card-grid.tsx`)

### 1.1 Ítems congelados (orden exacto)

**Cuenta personal** (`AccountSettingsMenu`):

```text
Renombrar miembro
Ingreso regular        {Sin configurar | Activa | Desactivada}
Aportación             {Requiere ingreso regular | Sin configurar | Activa | Desactivada}
Ahorro                 {Requiere ingreso regular | Sin configurar | Activo | Desactivado}
──────────────────────  (DropdownMenuSeparator — NUEVO)
Eliminar cuenta…       (variant="destructive" — NUEVO)
```

**Cuenta común** (`CommonAccountMenu`):

```text
Renombrar cuenta
──────────────────────  (DropdownMenuSeparator — NUEVO)
Eliminar cuenta…       (variant="destructive" — NUEVO)
```

### 1.2 Reglas del ítem

- **Posición**: siempre el último ítem, separado de las opciones de config/renombrado por `DropdownMenuSeparator` (separación visual de la acción destructiva e irreversible).
- **Estilo**: `DropdownMenuItem variant="destructive"` (prop existente en `components/ui/dropdown-menu.tsx`: `text-destructive` + focus `bg-destructive/10`). Primer uso del repo de esta prop — sin cambios en el componente shadcn.
- **Iconografía**: sin icono (paridad con todos los ítems existentes de 008/020).
- **Etiqueta**: «Eliminar cuenta…» (elipsis: abre diálogo; convención de «Eliminar…» de tags/categorías). Disponible en las tarjetas de **todas** las cuentas, sin guardas ni estados disabled (FR-004).
- **Comportamiento**: `onSelect={() => setDeleteOpen(true)}`; cierra el menú y abre el diálogo. El clic en ⋮ jamás dispara la navegación lanzadera (garantía estructural vigente: trigger `z-10` sobre el stretched-link).
- **Montaje del diálogo**: `{deleteOpen ? <DeleteAccountDialog account={account} onClose={() => setDeleteOpen(false)} /> : null}` **dentro de la tarjeta** (excepción documentada 020/008 de «diálogos por fila»: la tarjeta es catálogo estable; instancia fresca por apertura). Presente en ambos menús (personal y común).

## 2. Diálogo de confirmación `DeleteAccountDialog` (nuevo)

### 2.1 Estructura

- `AlertDialog` (familia destructiva del repo: plantilla `delete-movement-dialog.tsx`), `role="alertdialog"`, foco atrapado, Escape = cancelar (FR-002 «operable por teclado»).
- Montado abierto (`useState(true)`) + `onOpenChange` → cierre por overlay/Escape llama `close()` (sin efecto — FR-002).
- **Cabecera**: `AlertDialogTitle` **«Eliminar cuenta»**.
- **Cuerpo**: `AlertDialogDescription asChild` → `div` con el texto estático del §2.2 (condicional **solo por `account.type`** — tipo del DTO, nunca lectura de datos: paridad 012 del panel sin lecturas por tarjeta).
- **Pie**: `AlertDialogCancel` «Cancelar» (`disabled={isPending}`) + `<form action={formAction}>` con `<input type="hidden" name="accountId" value={account.id} />` y `Button type="submit" variant="destructive"`: «Eliminar» / en pending «Eliminando…» (`disabled`). Botón afirmativo distinto de la cancelación (FR-002).
- **Estado**: `useActionState(deleteAccount, { status: "idle" })` (FR-007). Efecto de resultado: éxito → `onClose()` + `toast.success(state.message)`; error → `onClose()` + `toast.error(state.message)` (familia delete-movement: el error esperable es «cuenta ya eliminada» y la tarjeta ya revalidada no está — cerrar y toastear es el desenlace correcto; el diálogo no muestra error inline).

### 2.2 Textos estáticos congelados (FR-002: enumeran el alcance, sin recuentos, sin tecleo)

**Cuenta personal** (`account.type === "personal"`):

```text
La {account.name} y todo lo que cuelga de ella se eliminarán definitivamente:

- Todos sus movimientos, de todos los meses y años.
- Sus configuraciones de ingreso regular, aportación y ahorro.
- Su miembro.

Los resúmenes históricos se recalcularán sin esos datos.
Esta acción es irreversible: no existe forma de deshacerla.
```

**Cuenta común** (`account.type === "shared"`):

```text
La {account.name} y todo lo que cuelga de ella se eliminarán definitivamente:

- Todos sus movimientos, de todos los meses y años.

Los resúmenes históricos se recalcularán sin esos datos.
Esta acción es irreversible: no existe forma de deshacerla.
```

- `{account.name}` es el **nombre mostrado** del DTO (derivado «Cuenta de {miembro}» en personales — ADR 0020): interpolación de dato ya renderizado en la tarjeta, no una lectura nueva.
- Lista con `<ul>`/`<li>` semánticos dentro de la descripción.
- La cancelación (botón «Cancelar», Escape, clic fuera) no ejecuta la action: ningún efecto (FR-002, Edge Case).

## 3. Estado vacío del panel (Edge Case «Eliminar todas las cuentas»)

`AccountCardGrid` con `accounts.length === 0` renderiza, **dentro del propio componente** (convención del listado de movimientos: nunca como swap condicional en `page.tsx`):

```tsx
<p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
  No queda ninguna cuenta por gestionar.
</p>
```

Sustituye al `<ul aria-label="Cuentas">` (que no se renderiza vacío). `page.tsx` intacto.

## 4. Superficies sin cambios (FR-006, por construcción)

- **Panel `/`**: `page.tsx` intacto — la tarjeta desaparece por `revalidatePath("/", "layout")` tras la eliminación (sin recarga manual, SC-001).
- **`/import`**: selector relee por render (`connection()`); la cuenta eliminada desaparece de las opciones con la revalidación layout.
- **`/accounts/{id}`**: URL de cuenta eliminada → `notFound()` → 404, mismo camino que un id inválido hoy (esc. 4).
- **`/summary`, `/annual`, informe anual**: recalculan sin los movimientos de la cuenta (agregados derivados).

## 5. Anclas de accesibilidad y tests (estables)

| Elemento | Ancla |
|---|---|
| Trigger ⋮ | `button[aria-label="Configuración de {account.name}"]` (vigente) |
| Ítem de menú | `menuitem` con texto exacto «Eliminar cuenta…» |
| Diálogo | `role="alertdialog"`, nombre accesible «Eliminar cuenta» |
| Cancelar | `button` «Cancelar» |
| Confirmar | `button` «Eliminar» (regex `/^Eliminar$/` en tests para no colisionar con el ítem del menú) |
| Estado vacío | texto «No queda ninguna cuenta por gestionar.» |
| Toast éxito | «Cuenta eliminada» |
