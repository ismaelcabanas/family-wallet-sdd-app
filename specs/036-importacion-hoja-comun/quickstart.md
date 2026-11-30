# Quickstart — Importación de la hoja mensual de la cuenta común (036)

**Feature**: 036-importacion-hoja-comun | **Fecha**: 2026-11-30

Guía de validación manual de los escenarios de la spec (US1). Contratos: [sheet-structures.md](./contracts/sheet-structures.md) y [import-sheet-action.md](./contracts/import-sheet-action.md); reglas de parseo/mapeo por variante: [data-model.md](./data-model.md).

## Prerrequisitos

```bash
npm run db:migrate && npm run db:seed && npm run dev
```

- Fichero de prueba: la muestra real «Balance 2026.xlsx - Noviembre Común (1).csv» con las **fechas ya normalizadas a `D/M/YYYY`** (compromiso del propietario; la exportación cruda mezcla guiones y barras). Para Q2/Q3, copias editadas de la muestra.
- Cuenta de destino: **Cuenta común**; mes: el de la hoja (p. ej. Noviembre 2026 — la cuenta común no tiene materializaciones, el mes en curso es seguro).

## Escenarios de validación manual

### Q1 — Importación completa con la muestra real (FR-001..FR-008; esc. 1; SC-001/SC-002)

1. Navegación global → **«Importar»**: página `/import` con el asistente (paso 1, ui-contract 028 §2).
2. Seleccionar **Cuenta común** y el mes de la hoja; adjuntar el CSV; **«Previsualizar importación»**.
3. Verificar la previsualización: cada `Gasto` detectado con **naturaleza «Compartido»** y su etiqueta (de `Categoría`; las que no existan —ONG, Recibos Hogar…— anunciadas en «Etiquetas que se crearán»); cada `Ingreso` sin naturaleza; las filas sin importe (Agua, Luz, Teléfono, Gas, Colegio Saúl) en **«Filas ignoradas»** con «Fila {n}: gasto previsto sin importe»; las filas sin fecha con importe fechadas a día 1; totales — «Gastos compartidos» e «Ingresos» coinciden al céntimo con los calculados sobre las filas importables de la hoja (SC-002), «Gastos personales» a 0,00 €.
4. **«Confirmar importación (N movimientos)»** → «Importación completada» → enlace a la cuenta.
5. En `/accounts/3?month={mes}`: los movimientos aparecen en el listado agrupado con fecha, nota fusionada, importe con signo, naturaleza compartida y etiqueta correctas (esc. 1); editables/eliminables como cualquier manual (esc. 5).

### Q2 — Filas sin importe y sin fecha (FR-005; esc. 2; Edge Cases)

1. Previsualizar la muestra: las filas previstas están en «Filas ignoradas» con su motivo y **no bloquean** la confirmación (botón habilitado con 0 errores).
2. Las filas con importe pero sin fecha (Comunidad, ONG, Hipoteca, ibi, basuras) aparecen fechadas a **día 1 del mes seleccionado**.

### Q3 — Rechazo cruzado de estructura (FR-002; esc. 3; SC-003)

1. Subir una **hoja personal** (p. ej. la muestra de Enero de 028) con **Cuenta común** seleccionada → error `role="alert"` «La estructura del fichero no coincide con la esperada para la cuenta seleccionada…»; sin previsualización; nada creado.
2. Subir la **hoja común** con una cuenta personal seleccionada → mismo error de estructura, nada creado.

### Q4 — Filas inválidas: todo-o-nada (FR-004/FR-006/FR-007; esc. 4; SC-003)

1. Copia de la muestra con una fila corrompida: fecha con guion (`11-1-2026`) o ISO, fecha de otro mes, tipo `Gasto Común`, importe `abc` o `-5`, nota vacía o etiqueta desactivada.
2. Previsualizar: la fila aparece en «Filas con error» con «Fila {n}: {motivo}» (motivos de contracts/sheet-structures.md §4.1) y el botón de confirmar **deshabilitado**.
3. Corregir el CSV y re-adjuntar: la previsualización anterior se descarta al cambiar el fichero; re-previsualizar → confirmar → solo la versión correcta se importa (nada se creó antes: verificar el listado del mes).

### Q5 — Etiquetas nuevas y agregados intactos (FR-003/FR-009; esc. 5; Edge Cases)

1. Previsualizar la muestra: «Etiquetas que se crearán: ONG, Recibos Hogar, …» (nacen en la genérica «General», data-model 036 §2.2); confirmar.
2. `/tags`: las etiquetas nuevas existen, activas, dentro de «General»; los gastos las llevan.
3. `/summary?month={mes}`, `/annual?year={año}` e informe anual: reflejan los movimientos importados con las reglas vigentes, sin cambios de comportamiento. Re-importar el mismo fichero crea duplicados (fuera de alcance — la previsualización con totales es la comprobación previa).

## Validación automatizada

```bash
npm run lint && npm run typecheck && npm run test && npm run test:e2e
```

Esperado: todo en verde (SC-004), incluida la **e2e de 028 re-anclada** (`importacion-excel.spec.ts` sobre Cuenta de Miembro A · marzo 2027 con hoja personal) y la nueva `e2e/importacion-hoja-comun.spec.ts` (Cuenta común · abril 2027: happy path con ignoradas/fecha a día 1/naturaleza compartida, fila inválida bloqueada sin altas, y rechazo cruzado de estructura — research §9).
