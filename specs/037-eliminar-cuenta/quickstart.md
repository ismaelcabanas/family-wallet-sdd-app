# Quickstart — Eliminación de cuentas (037)

**Feature**: 037-eliminar-cuenta | **Fecha**: 2026-12-06

Guía de validación manual de los escenarios de la spec (US1). Contratos: [ui-contract.md](./contracts/ui-contract.md) y [delete-account-action.md](./contracts/delete-account-action.md); diseño de la cascada y el orden de borrado: [data-model.md](./data-model.md); decisiones: [research.md](./research.md).

## Prerrequisitos

```bash
npm run db:migrate && npm run db:seed && npm run dev
```

BD de desarrollo con las 3 cuentas del seed (Cuenta de Miembro A, Cuenta de Miembro B, Cuenta común) y algún movimiento/config en la cuenta que se vaya a sacrificar (p. ej. registrar un gasto y un ingreso en la cuenta elegida y activar «Ingreso regular» desde su ⋮). **Advertencia**: la eliminación es física e irreversible en la BD usada — sacrificar datos prescindibles o respaldar `db.sqlite` antes.

## Escenarios de validación manual

### Q1 — Eliminar una cuenta con datos: cascada completa (FR-001/FR-003/FR-005; esc. 1, 3, 6; SC-001/SC-003)

1. Panel `/` → ⋮ de la tarjeta de la cuenta elegida → último ítem **«Eliminar cuenta…»** (separado por línea, en rojo destructivo).
2. El diálogo «Eliminar cuenta» muestra el texto estático del ui-contract §2.2 (en personales: movimientos de todos los meses y años, configs de ingreso/aportación/ahorro y su miembro; recálculo de resúmenes; irreversibilidad) — **sin recuentos**.
3. **«Eliminar»** → toast «Cuenta eliminada» y la tarjeta desaparece **sin recarga manual** (SC-001).
4. Verificar la cascada: la URL directa `/accounts/{id}` devuelve 404 «cuenta no encontrada» (esc. 4); `/summary?month=…` y `/annual?year=…` de meses con datos de esa cuenta recalculan sin ellos (esc. 6); en `/import` la cuenta ya no aparece en el selector (esc. 3); en `/tags` nada cambia (las etiquetas son globales).

### Q2 — Cancelar no tiene efecto (FR-002; esc. 2; SC-004)

1. ⋮ → «Eliminar cuenta…» → **«Cancelar»** (o Escape, o clic fuera): el diálogo se cierra y la tarjeta sigue en el panel con sus datos intactos.
2. Navegar a la página de la cuenta: movimientos y KPIs sin cambios.

### Q3 — Integridad de las demás cuentas (FR-004/FR-006; esc. 5, 7; SC-002)

1. Antes de eliminar: abrir las páginas de las otras cuentas (mes con datos) y anotar movimientos/KPIs; abrir `/summary` del mismo mes.
2. Eliminar una cuenta distinta (p. ej. la común, con aportaciones activas en las personales): las tarjetas restantes no cambian; sus páginas muestran los mismos movimientos y KPIs; `/summary` solo pierde los importes de la cuenta eliminada (esc. 7: las configs de aportación de las personales siguen en su menú con su estado — desactivarlas es decisión del usuario con 019).

### Q4 — Última cuenta: estado vacío (Edge Case)

1. Eliminar cuentas una a una hasta que no quede ninguna: el panel muestra «No queda ninguna cuenta por gestionar.» (ui-contract §3), sin errores; `/summary` y `/annual` degradan a ceros.
2. Navegación global sigue operativa; crear datos de nuevo no es posible (altas fuera de alcance) — estado asumido por diseño.

### Q5 — Doble envío / id inexistente (Edge Case)

1. Con dos pestañas del panel abiertas, eliminar la cuenta en una y pulsar «Eliminar» en el diálogo obsoleto de la otra → toast de error «La cuenta seleccionada no existe.» y la tarjeta desaparece de esa pestaña (revalidación en el camino de error); sin estados corruptos.

## Validación automatizada

```bash
npm run lint && npm run typecheck && npm run test && npm run test:e2e
```

Esperado: todo en verde (SC-005), incluida la nueva `e2e/eliminar-cuenta.spec.ts` (cuenta sacrificial «Cuenta de Miembro C» creada por SQL dentro de la spec con movimientos + config, flujo ⋮ → confirmación → desaparición del panel, 404 en URL directa, integridad del resto y teardown idempotente — research §6) y las 26 specs existentes **sin re-anclaje** (la cuenta sacrificial solo existe durante la spec nueva).
