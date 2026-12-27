# Quickstart — Eliminación de etiquetas sin uso (030)

**Feature**: 030-eliminacion-etiquetas | **Fecha**: 2026-12-27

Guía de validación manual de los escenarios de la spec (US1). Contratos: [ui-contract.md](./contracts/ui-contract.md) y [delete-tag-action.md](./contracts/delete-tag-action.md); regla de eliminabilidad, puerto y ciclo de vida: [data-model.md](./data-model.md); decisiones: [research.md](./research.md).

## Prerrequisitos

```bash
npm run db:migrate && npm run db:seed && npm run dev
```

BD de desarrollo con el catálogo del seed (14 etiquetas activas). Preparar dos etiquetas de prueba en `/tags` («Nueva etiqueta» → categoría «General»):

- **«Prueba sin uso»**: créala y desactiva la con su ⋮ («Desactivar…») sin registrar movimientos con ella. Queda **inactiva sin uso** (eliminable).
- **«Prueba con histórico»**: créala, registra un gasto con ella en cualquier cuenta/mes y desactívala. Queda **inactiva con histórico** (no eliminable).

**Advertencia**: la eliminación es física e irreversible en la BD usada — usa etiquetas prescindibles o respalda `db.sqlite` antes.

## Escenarios de validación manual

### Q1 — Eliminar una inactiva sin uso (FR-001/FR-004/FR-005/FR-006; esc. 1–4; SC-001/SC-003/SC-004)

1. `/tags` → ⋮ de «Prueba sin uso» (fila «Inactiva»): «Reactivar» y, tras una línea separadora, **«Eliminar…»** en rojo destructivo (esc. 1).
2. «Eliminar…» → diálogo «Eliminar etiqueta» con el texto congelado: `"Prueba sin uso" desaparecerá del catálogo de forma definitiva: no hay papelera ni forma de deshacerlo.` + `No tiene movimientos asociados, así que ninguna cifra cambiará.` — **sin recuentos** (esc. 2).
3. **«Cancelar»** (o Escape): el diálogo se cierra y la fila sigue en el catálogo, intacta (esc. 3).
4. ⋮ → «Eliminar…» → **«Eliminar»**: toast «Etiqueta eliminada» y la fila desaparece **sin recarga manual** (URL intacta) (esc. 4; SC-001: el recorrido completo toma segundos).

### Q2 — Las activas no ofrecen la eliminación (FR-001; esc. 6)

1. ⋮ de cualquier etiqueta **activa** sin uso: ítems `Mover a categoría… / Renombrar… / Fusionar en otra… / Desactivar…` — **sin «Eliminar…»** (menú intacto desde 004/027).
2. Ciclo de vida completo: «Desactivar…» → la fila pasa a «Inactiva» → ahora sí «Eliminar…» → confirmar → desaparece.

### Q3 — La inactiva con histórico no es eliminable (FR-002; esc. 5; SC-002)

1. ⋮ de «Prueba con histórico» (inactiva): `Mover a categoría… / Reactivar` — **sin «Eliminar…»** (el menú comunica las operaciones alcanzables).
2. **Transición**: en la página de la cuenta/mes del movimiento, elimina ese movimiento → de vuelta en `/tags`, la fila ahora ofrece «Eliminar…» (ya no tiene movimientos) → se elimina con normalidad. Recreando el movimiento no es posible con la etiqueta inactiva (no elegible desde 004).

### Q4 — Etiquetas de sistema (FR-003; SC-002)

1. ⋮ de «Aportación Común» y «Ahorro»: único ítem «Mover a categoría…»; siempre «Activa» + distintivo «Sistema» — jamás muestran «Eliminar…» ni «Desactivar…».
2. (Opcional, doble barrera) Desde la consola del navegador o `curl`, enviar la action con el `tagId` de una etiqueta de sistema no la borra: `ProtectedTagError` («…pertenece al sistema y no puede modificarse.»). Lo mismo con una activa («Solo se pueden eliminar etiquetas inactivas…») o una inactiva con movimientos («…tiene movimientos asociados y no puede eliminarse.»).

### Q5 — Nombre liberado (esc. 7)

1. Tras eliminar «Prueba sin uso», «Nueva etiqueta» → nombre `Prueba sin uso` → categoría «General» → «Crear»: se crea con normalidad («Etiqueta creada»); es una etiqueta **nueva** (nuevo id), no una restauración. Desactivarla y eliminarla deja el catálogo como estaba.

### Q6 — Integridad de las vistas (FR-006; esc. 8; SC-003)

1. Antes de eliminar: anota los totales de `/summary?month=…` de un mes con datos, el desglose de `/annual?year=…`, los KPIs de una cuenta personal y su listado del mes.
2. Elimina una etiqueta inactiva sin uso y vuelve a recorrer esas vistas: **todo numéricamente idéntico** (la etiqueta no tenía movimientos y ninguna vista computa etiquetas sin movimientos). Las demás filas de `/tags` y las cardinales de su categoría se actualizan (la categoría puede quedar vacía o con «Sin etiquetas»: su gestión es la operación de 026).

### Q7 — Doble envío / id inexistente (Edge Case; SC-004)

1. Con dos pestañas de `/tags` abiertas, elimina la etiqueta en una y pulsa «Eliminar» en el diálogo obsoleto de la otra → error **inline** «La etiqueta ya no existe.» (el diálogo permanece abierto) y la fila ya no está en el catálogo tras cancelar (revalidación en el camino de error); sin estados corruptos.

## Validación automatizada

```bash
npm run lint && npm run typecheck && npm run test && npm run test:e2e
```

Esperado: todo en verde (SC-005), incluida la nueva `e2e/eliminar-etiquetas.spec.ts` (fixture «Libros» inactiva con histórico por SQL en cuenta común × `2026-08`, «Juguetes» creada y eliminada por la vía de usuario, recreación con el mismo nombre, transición «con histórico → sin uso → eliminada» y teardown idempotente — research §6) y las 27 specs existentes **sin re-anclaje** (las etiquetas propias solo existen durante la spec nueva; la posición alfabética deja las cardinales congeladas de `categorias-tags` antes).
