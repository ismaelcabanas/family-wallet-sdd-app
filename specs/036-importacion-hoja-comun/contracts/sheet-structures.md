# Contrato de estructuras de hoja y dialectos de fila

**Feature**: 036-importacion-hoja-comun | **Fichero**: `src/infrastructure/primary/actions/sheet-csv.ts` (estructuras + parser) y `src/application/import/sheet-import-plan.ts` (dialectos de fila) | **Tipo**: amend del contrato congelado de 028 (FR-002: antes una única estructura de 13 columnas para cualquier cuenta)

## 1. Estructuras congeladas (cabeceras exactas, como datos)

Las 7 primeras columnas son idénticas; las 6 derivadas (índices 7–12) difieren y **siempre se ignoran** (jamás se validan ni importan).

**Personal** — `PERSONAL_SHEET_COLUMNS` (renombre de `SHEET_COLUMNS` de 028):

```text
Fecha de Operación, Concepto, Descripción, Tipo de Transacción, Importe, Categoría, Balance,
Aportación Común, Gastos Comunes, Gastos Personales, Ahorro, Gastos Alimentación, Ahorro Total
```

**Común** — `COMMON_SHEET_COLUMNS` (congelada con la muestra real de 2026-11-30):

```text
Fecha de Operación, Concepto, Descripción, Tipo de Transacción, Importe, Categoría, Balance,
Gastos Alimentación, Recibos Hogar, Gastos Hipoteca, Gastos Colegio, Gastos Coche, Otros Gastos
```

## 2. Selección de la estructura esperada

- `sheetColumnsForAccountType(accountType: "personal" | "shared"): readonly string[]` — cuenta común (`shared`) → estructura común; cuenta personal (`personal`) → estructura personal.
- El tipo de cuenta lo resuelve **el servidor** (action, vía `AccountRepository.findById`) a partir del `accountId` recibido; nunca llega como dato del cliente.
- `parseSheetCsv(text: string, expectedColumns: readonly string[]): SheetParseResult` — cabecera con coincidencia **exacta** (trim por celda, 13 columnas) contra `expectedColumns`.

## 3. Errores de fichero (nivel action, `{ status: "error"; message }`)

| Condición | Mensaje |
|---|---|
| CSV ilegible (comillas sin cerrar, etc.) | «El fichero no es un CSV válido.» (028) |
| Cabecera ≠ estructura esperada de la cuenta seleccionada (incluye el **rechazo cruzado**: hoja personal con «Cuenta común» y viceversa) | «La estructura del fichero no coincide con la esperada para la cuenta seleccionada (cabecera de 13 columnas de la hoja mensual).» (**nuevo**, sustituye al literal 028) |
| Sin filas de datos tras descartar vacías | «El fichero no contiene movimientos.» (028) |

## 4. Dialectos de fila por variante (`PlanInput.variant`)

Derivada por los casos de uso de `account.type`; nunca la dicta la frontera.

### 4.1 Variante común (`variant: "shared"`)

| Regla | Comportamiento | Mensaje/literal |
|---|---|---|
| `Tipo de Transacción` | `Gasto` → gasto **compartido**; `Ingreso` → ingreso sin naturaleza; **cualquier otro valor** (`Gasto Común`, `Gasto Fijo`, `Ahorro`, …) → error de fila | «El tipo de transacción "{type}" no se reconoce.» |
| Fecha | **solo `D/M/YYYY`** (`^(\d{1,2})/(\d{1,2})/(\d{4})$`, día/mes de 1–2 dígitos) o vacía; vacía → día 1 del mes seleccionado; de otro mes/año → error de fila; calendario imposible (31/2) → error de dominio | dialecto incorrecto (guion, ISO, texto): «La fecha "{raw}" no tiene el formato esperado (día/mes/año, p. ej. 15/11/2026).» · otro mes: «La fecha "{raw}" no pertenece al mes seleccionado.» |
| Importe vacío (tras trim, con o sin fecha) | **fila ignorada** (gasto previsto) — no bloquea la confirmación | reason: «gasto previsto sin importe» |
| Importe `0`, negativo, coma decimal, texto | error de fila (dialecto punto decimal, `^\d{1,9}(\.\d{1,2})?$`) | literales 028/dominio |
| Nota / etiqueta | idéntico a 028: fusión «Concepto — Descripción» obligatoria; etiqueta obligatoria en gastos (case-insensitive, desactivada → error, sin equivalente → nueva en «General»), opcional en ingresos | literales 028/dominio |
| Exclusiones de configuración | **ninguna** («Aportación Común»/«Ahorro» no existen en este dialecto) | — |

### 4.2 Variante personal (`variant: "personal"`) — CONGELADA 028

Dialecto ISO de fechas, tabla de mapeo de 4 tipos, exclusiones («Aportación Común» exacto tras trim / tipo «Ahorro» → ignorada «fila de configuración de la hoja»), importe vacío → error de fila. **Sin cambios** respecto a los contratos de 028 (data-model 028 §2; contracts 028).

## 5. Reglas no negociables

- La estructura esperada se determina **exclusivamente** por el tipo de la cuenta seleccionada — no por el contenido del fichero (FR-002: sin detección automática ni unión de cabeceras).
- Las columnas derivadas de ambas estructuras jamás se leen ni validan.
- El núcleo puro es único (`buildSheetImportPlan`) y la variante es un parámetro requerido — misma función para previsualizar y confirmar (FR-006: re-validación fresca simétrica).
