# Quickstart: Categoría visible en el chip de etiqueta del listado de movimientos (038)

**Feature**: 038-categoria-en-listado | **Fecha**: 2026-12-08

Guía de validación manual de los escenarios de la spec. Referencias: [spec](./spec.md) · [data-model](./data-model.md) · [contracts](./contracts/ui-contract.md).

---

## Prerrequisitos

```bash
npm run dev            # http://localhost:3000 (sin migraciones nuevas: no hay cambios de esquema)
```

**Estado inicial necesario**: una cuenta con movimientos en el mes consultado. Las etiquetas del seed están todas en la genérica (backfill de 026): para ver el chip compuesto, crea una categoría real y una etiqueta en ella como en E1 (o mueve una existente en `/tags`).

## Validación end-to-end

### E1. Sembrar el escenario (US-1)

1. `/tags` → «Nueva etiqueta» → nombre «Restaurantes» **sin categoría padre** → «Crear» (crea la categoría, 027) → de nuevo «Nueva etiqueta» → nombre «Comida fuera de casa» → categoría padre «Restaurantes» → «Crear».
2. En `/accounts/1?month=…` (o el mes que uses): registra un gasto con esa etiqueta y otro con una etiqueta del catálogo (p. ej. «Ocio»).

### E2. Chip compuesto y genérica oculta (FR-001/FR-002, escenarios 1/2/3/9)

3. Abre la página de la cuenta del mes: **esperado** — la fila con la etiqueta propia muestra **un único chip** «Restaurantes · Comida fuera de casa», con la categoría en tono más apagado y separador «·»; las filas con etiquetas del seed (genérica) muestran el chip **exactamente como antes** (solo el nombre); los movimientos sin etiqueta siguen sin chip; las protegidas («Aportación Común»/«Ahorro», en la genérica) muestran su chip como hoy.
4. Activa «Seleccionar» (029): el chip compuesto sigue visible y la fila es seleccionable; las protegidas siguen sin casilla.
5. Con un lector de pantalla: el chip anuncia «Restaurantes Comida fuera de casa» (el «·» está oculto para lectores).

### E3. Categoría vigente y refresco tras cambios en `/tags` (FR-004, escenarios 7/8, SC-004)

6. `/tags` → menú ⋮ de «Comida fuera de casa» → «Mover a categoría…» → elige otra categoría (crea una segunda si hace falta, p. ej. «Comida») → «Mover».
7. Vuelve a la página de la cuenta: **esperado** — el chip muestra «Comida · Comida fuera de casa» (categoría vigente, 0 filas obsoletas).
8. `/tags` → menú ⋮ de la categoría «Restaurantes» → «Renombrar…» → nuevo nombre → «Guardar» → vuelve a la cuenta: **esperado** — las filas de etiquetas de esa categoría muestran el nombre nuevo.
9. Renombra la **genérica** («General» → «Otros») en `/tags` y vuelve: **esperado** — sus etiquetas siguen mostrándose **sin prefijo** (la genérica se reconoce por su condición, no por su nombre). Renómbrala de vuelta si quieres.

### E4. Convivencias (FR-001, escenarios 4/5/6; edge cases)

10. Desactiva la etiqueta de la categoría real en `/tags` (004) y vuelve a la cuenta: **esperado** — el chip conserva el tratamiento de inactiva de 034 (borde discontinuo, marca accesible «(inactiva)», `title` «{Categoría} · {Etiqueta} (inactiva)») **más** el prefijo de categoría. Reactívala después.
11. Navega a otro mes con esa etiqueta y a la cuenta común: el chip compuesto aparece igual (histórico conservado).
12. Mueve una etiqueta **protegida** («Aportación Común») a una categoría real en `/tags`: su fila muestra el prefijo como cualquiera (regla uniforme). Muévela de vuelta a la genérica si quieres dejar el catálogo como estaba.

### E5. Cero cambios de cálculo (FR-003, SC-003)

13. Compara (antes/después de la feature): importes, KPIs del mes, `/summary?month=…`, `/annual` y el informe anual — **esperado**: valores idénticos; los desgloses siguen siendo por etiqueta (la categoría no computa en ningún agregado).

### E6. Pantalla estrecha (SC-005)

14. A 360 px de ancho, con categoría y etiqueta largas: **esperado** — el chip muestra el texto completo (puede ocupar más de una línea, sin recorte) y conserva visibles la nota, el importe y las acciones de la fila.

## Comandos de verificación

```bash
npm run lint && npm run typecheck && npm run test   # suites en verde (SC-006)
npm run test:e2e                                    # incluye e2e/ver-categoria-en-listado.spec.ts
```

## Resultado esperado (criterios de éxito)

- SC-001: una sola inspección del listado identifica el 100 % de filas con etiqueta de categoría no genérica con «{Categoría} · {Etiqueta}» y 0 prefijos en las de la genérica.
- SC-002: conocer la categoría de un movimiento del listado exige 0 interacciones adicionales.
- SC-003: importes, KPIs y agregados idénticos antes/después.
- SC-004: tras renombrar/mover en `/tags`, el 100 % de filas afectadas refleja el cambio en la siguiente consulta de la página de cuenta.
- SC-005: chip completo en 360 px con nota, importe y acciones visibles.
- SC-006: todas las suites en verde.
