# Contrato de la Server Action: importSheetAction (amend 036)

**Feature**: 036-importacion-hoja-comun | **Fichero**: `src/infrastructure/primary/actions/import-sheet.action.ts` | **Tipo**: acción directa (familia ADR 0015, sin cambios) | **Delta vs 028**: resolución de cuenta antes del parseo y estructura esperada por tipo de cuenta; el resto del contrato permanece

## 1. Firma y entrada — SIN CAMBIOS

```ts
importSheetAction(input: {
  accountId: string;   // dígitos
  month: string;       // "YYYY-MM"
  intent: "preview" | "confirm";
  file: File;          // CSV de la hoja mensual (personal o común según la cuenta)
}): Promise<ImportSheetResult>
```

Validación Zod de frontera y guards de fichero (≤ 512 KB, `.csv`) con los mismos mensajes congelados de 028 (contracts 028 §1).

## 2. Orden de ejecución (nuevo)

1. Guards: `file instanceof File` → Zod (`accountId`, `month`, `intent`) → tamaño → extensión. Mensajes 028.
2. **Resolución de cuenta** (nuevo): `AccountRepository.findById(AccountId(accountId))`; `null` → `{ status: "error"; message: "Selecciona una cuenta." }` (mismo literal que el mapeo 028 de `AccountNotFoundError`).
3. **Parseo con estructura esperada** (nuevo): `parseSheetCsv(await file.text(), sheetColumnsForAccountType(account.type))` — rechazo cruzado garantizado (contracts/sheet-structures.md §2–§3).
4. Dispatch (intacto): `intent: "preview"` → `BuildSheetImportPreview`; `intent: "confirm"` → `ConfirmSheetImport` (re-parsea y re-valida fresco). Ambos reciben `{ accountId, month, rows }` — la variante la derivan ellos de la cuenta (nunca la envía la action).

## 3. Resultados — SIN CAMBIOS

```ts
type ImportSheetResult =
  | { status: "idle" }
  | { status: "preview"; preview: SheetImportPreviewDTO }
  | { status: "imported"; movementsCreated: number; tagsCreated: number; accountId: number; month: string }
  | { status: "error"; message: string };
```

`SheetImportPreviewDTO` sin cambios (data-model 036 §2.5): en la variante común los gastos llegan con `nature: "shared"`, las filas sin importe como `ignored` con reason «gasto previsto sin importe» y `totals.personalExpenseCents` a 0 — la UI lo renderiza tal cual.

## 4. Mapeo de errores — SIN CAMBIOS salvo la fuente

| Excepción/condición | Mensaje |
|---|---|
| Cuenta inexistente (ahora detectada antes de parsear; `AccountNotFoundError` de los casos de uso sigue mapeado igual) | «Selecciona una cuenta.» |
| `CategoryNotFoundError` | «No se ha podido preparar la importación (falta la categoría General). Inténtalo de nuevo.» |
| Confirm con plan con errores o 0 movimientos | «La previsualización ya no es válida (p. ej. una etiqueta ha cambiado). Revisa el fichero y vuelve a previsualizarlo.» |
| Error inesperado de persistencia (rollback) | «No se ha podido importar. No se ha creado ningún movimiento; inténtalo de nuevo.» |
| Errores de fichero (parseo) | Verbatim del parser (contracts/sheet-structures.md §3), incluido el nuevo mensaje de estructura por cuenta |

## 5. Efectos — SIN CAMBIOS

- `revalidatePath("/", "layout")` **solo** en éxito de confirmación; `preview` nunca persiste ni revalida.
- Atomicidad todo-o-nada delegada a `SheetImportRepository` (FR-007).

## 6. UI — SIN CAMBIOS

Wizard y página `/import` intactos (ui-contract de 028 vigente): los únicos literales nuevos visibles para el usuario son datos que la UI ya renderiza genéricamente — el mensaje de estructura (action §4), el motivo «gasto previsto sin importe» (filas ignoradas) y la naturaleza «Compartido» en la tabla de detectados.
