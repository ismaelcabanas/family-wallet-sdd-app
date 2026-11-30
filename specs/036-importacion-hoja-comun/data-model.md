# Data Model — Importación de la hoja mensual de la cuenta común (036)

**Feature**: 036-importacion-hoja-comun | **Fecha**: 2026-11-30

Sin entidades nuevas de dominio ni de esquema (spec, Key Entities): la importación produce **movimientos** existentes en la cuenta común existente y, en caliente, **etiquetas** existentes. La feature es un **amend de datos del módulo de importación de 028**: la variante llega como parámetro al núcleo puro y al parser; los casos de uso, el puerto, el repositorio transaccional, los DTOs y la UI no cambian de forma. Sin migraciones, sin seed, sin dominio.

## 1. Dominio — INTACTO (referencia)

Idéntico a 028 (data-model 028 §1): `Movement.create` como única vía de validación/escritura (nota, fecha de calendario real, importe > 0, naturaleza obligatoria en gastos y prohibida en ingresos, etiqueta obligatoria en gastos), `Money.fromCents` (céntimos, ADR 0007), `deriveTagSlug`, `DEFAULT_CATEGORY_SLUG`. Única referencia nueva: **`AccountType`** (`src/domain/account/AccountType.ts`, unión `"personal" | "shared"` existente) — se reutiliza como tipo de la variante, sin crear unión nueva (research §3).

## 2. Aplicación — núcleo puro `buildSheetImportPlan` (amend)

### 2.1 Entrada y salida

```ts
interface SheetCellsRow { line: number; cells: string[] }   // sin cambios (13 celdas post-parseo; line = nº de línea, 1 = cabecera)

interface PlanInput {
  month: string;                       // "YYYY-MM" declarado en la UI
  rows: SheetCellsRow[];
  activeTags: { id: number; name: string; slug: string }[];   // sin cambios
  inactiveTagNames: string[];          // sin cambios
  defaultCategoryId: number;           // sin cambios
  variant: AccountType;                // NUEVO, requerido: "personal" | "shared" — deriva de la cuenta de destino
}

// PlannedMovement, PlanRow, ImportPlanTotals, ImportPlan, tagsToCreate: SIN CAMBIOS (data-model 028 §2.1)
```

`variant` es requerido (sin default): el compilador obliga a cada llamada (tests incluidos) a declarar el dialecto — los casos de uso lo derivan de `account.type`, la variante nunca la dicta la frontera (research §3).

### 2.2 Constantes por variante (congeladas en `sheet-import-plan.ts`)

| Constante | Personal (028, intacta) | Común (nueva) |
|---|---|---|
| Tabla de mapeo | `Gasto`→personal · `Gasto Común`→shared · `Gasto Fijo`→personal · `Ingreso`→ingreso | `Gasto`→**shared** · `Ingreso`→ingreso (cualquier otro valor → error de fila) |
| Dialecto de fecha | ISO `^\d{4}-\d{2}-\d{2}$` + pertenencia al mes | `^(\d{1,2})/(\d{1,2})/(\d{4})$` (D/M/YYYY) → ISO con zero-padding + pertenencia al mes |
| Exclusiones de fila | concepto trim === `Aportación Común` **o** tipo trim === `Ahorro` → `ignored` («fila de configuración de la hoja») | **ninguna** (no existen en el dialecto común; FR-003) |
| Importe vacío (tras trim) | **error de fila** (formato de importe, comportamiento 028 intacto) | **`ignored`** «gasto previsto sin importe» (FR-005; con o sin fecha, jamás bloquea) |

Reglas compartidas sin cambios: importe `^\d{1,9}(\.\d{1,2})?$` punto decimal parseado a céntimos por string; fecha vacía → `{month}-01`; nota «Concepto — Descripción» (o la que exista) obligatoria; etiqueta obligatoria en gastos (case-insensitive contra activas, desactivada → error, sin equivalente → `createsTag` en la genérica con dedupe por `lower(name)`); validación de dominio por fila con `Movement.create` y `TagId(-1)` centinela; totales sobre filas importables (en la común: `sharedExpenseCents` + `incomeCents`; `personalExpenseCents` queda a 0 — la UI renderiza el DTO tal cual, sin lógica).

### 2.3 Orden de clasificación por fila (congelado)

- **Personal** (028, intacto): nº de columnas (≠13 → error) → exclusión de configuración → mapeo de tipo → fecha ISO → importe → nota → etiqueta → `Movement.create`.
- **Común**: nº de columnas (≠13 → error) → **importe vacío → `ignored`** → mapeo de tipo (`Gasto`/`Ingreso`, otro → error) → fecha D/M/YYYY → importe → nota → etiqueta → `Movement.create`.

El chequeo de importe vacío precede al mapeo de tipo: la fila prevista lo es por no tener importe, con cualquier otro campo (research §6).

### 2.4 Mensajes de fila nuevos (variante común; congelados)

| Condición | Mensaje |
|---|---|
| Tipo no reconocido (incluye `Gasto Común`, `Gasto Fijo`, `Ahorro`) | «El tipo de transacción "{type}" no se reconoce.» (literal 028) |
| Fecha en dialecto distinto de `D/M/YYYY` (guion, ISO, texto) | «La fecha "{raw}" no tiene el formato esperado (día/mes/año, p. ej. 15/11/2026).» |
| Fecha de otro mes/año | «La fecha "{raw}" no pertenece al mes seleccionado.» (literal 028) |
| Fila sin importe | `ignored` — «gasto previsto sin importe» |

El resto de motivos de fila (importe, nota, etiqueta, dominio) son los literales vigentes de 028/dominio.

### 2.5 Casos de uso — firmas intactas, derivación de la variante

```ts
class BuildSheetImportPreview {   // entrada { accountId; month; rows } SIN CAMBIOS
  async execute(input): Promise<SheetImportPreviewDTO>   // añade variant: account.type al PlanInput
}
class ConfirmSheetImport {        // entrada { accountId; month; rows } SIN CAMBIOS
  async execute(input): Promise<{ status: "imported"; … } | { status: "invalid" }>
}
```

Ambos ya resuelven la cuenta (`accounts.findAll().find(id)` → `AccountNotFoundError` si falta): ahora **además** pasan `variant: account.type` a `buildSheetImportPlan`. La confirmación re-valida fresco con la misma fuente que la previsualización (FR-006 por construcción). `AccountDTO.type: "personal" | "shared"` es el campo que ya viaja en el DTO — hoy ignorado por estos casos de uso, mañana la bifurcación (research §1).

## 3. Tablas de mapeo congeladas (FR-003)

### 3.1 Variante común (nueva)

| Tipo de Transacción | tipo | naturaleza | etiqueta | resultado |
|---|---|---|---|---|
| `Gasto` | expense | **shared** | `Categoría` (obligatoria) | importa |
| `Ingreso` | income | — | `Categoría` (opcional) | importa |
| cualquier otro valor | — | — | — | **error de fila** |

### 3.2 Variante personal (028, intacta)

| Tipo de Transacción | tipo | naturaleza | etiqueta | resultado |
|---|---|---|---|---|
| `Gasto` | expense | personal | `Categoría` (obligatoria) | importa |
| `Gasto Común` | expense | shared | `Categoría` (obligatoria) | importa |
| `Gasto Fijo` | expense | personal | `Categoría` (obligatoria) | importa (salvo fila excluida) |
| `Ingreso` | income | — | `Categoría` (opcional) | importa |
| `Ahorro` / concepto `Aportación Común` | — | — | — | **ignorada** (config) |

Columnas derivadas (índices 6–12) de **ambas** estructuras: siempre ignoradas, jamás validadas.

## 4. Estructuras de hoja congeladas (FR-002; viven en `sheet-csv.ts`)

| Índice | Personal (`PERSONAL_SHEET_COLUMNS`, renombre de `SHEET_COLUMNS`) | Común (`COMMON_SHEET_COLUMNS`, nueva) |
|---|---|---|
| 0–6 | `Fecha de Operación` · `Concepto` · `Descripción` · `Tipo de Transacción` · `Importe` · `Categoría` · `Balance` | **idénticas** |
| 7 | `Aportación Común` | `Gastos Alimentación` |
| 8 | `Gastos Comunes` | `Recibos Hogar` |
| 9 | `Gastos Personales` | `Gastos Hipoteca` |
| 10 | `Ahorro` | `Gastos Colegio` |
| 11 | `Gastos Alimentación` | `Gastos Coche` |
| 12 | `Ahorro Total` | `Otros Gastos` |

Coincidencia **exacta** (trim por celda) contra la estructura **esperada** — elegida por el tipo de la cuenta seleccionada (`sheetColumnsForAccountType(accountType)`). El solape parcial de índices 7–12 (p. ej. «Gastos Alimentación» en 10 vs 7) garantiza el rechazo cruzado sin lógica extra (research §2).

## 5. Puerto y adaptador outbound — INTACTOS

`SheetImportRepository.persist(ExecutableImportPlan)` y `DrizzleSheetImportRepository` sin cambios: consumen `PlannedMovement` ya resueltos (variante-agnósticos). Una `db.transaction`: etiquetas nuevas (slug único, genérica) → movimientos (`Movement.create` autoritativo) → rollback total ante cualquier error (FR-007). `ExecutableImportPlan` no lleva variante: no la necesita.

## 6. Frontera inbound (adaptador primary)

### 6.1 Parser — `sheet-csv.ts` (amend)

```ts
parseSheetCsv(text: string, expectedColumns: readonly string[]): SheetParseResult
sheetColumnsForAccountType(accountType: AccountType): readonly string[]
```

El estado máquina RFC 4180, BOM, filas vacías, numeración de líneas y el paso de filas con ≠13 celdas al núcleo quedan intactos; solo la fuente de la cabecera esperada pasa de constante interna a **parámetro**. Error de estructura (amend del contrato 028, único para ambas variantes): «La estructura del fichero no coincide con la esperada para la cuenta seleccionada (cabecera de 13 columnas de la hoja mensual).»

### 6.2 Server Action — `import-sheet.action.ts` (amend; contrato en `contracts/import-sheet-action.md`)

Orden nuevo tras los guards de Zod/fichero (≤512 KB, `.csv`): **resolver la cuenta** (`AccountRepository.findById(AccountId(id))`; `null` → «Selecciona una cuenta.») → **parsear con la estructura esperada** (`parseSheetCsv(text, sheetColumnsForAccountType(account.type))`) → dispatch `preview`/`confirm` (intacto) → `revalidatePath("/", "layout")` solo en éxito de confirmación. El tipo de cuenta se resuelve **en servidor** — nunca llega desde el cliente (research §7).

### 6.3 UI — SIN CAMBIOS

Página `/import` y `import-sheet-wizard.tsx` intactos: la página ya pasa `AccountDTO[]` (con `type`) al asistente; la UI nunca mapea ni calcula — los cambios visibles (mensaje de estructura por cuenta, motivo «gasto previsto sin importe», naturaleza compartida en la tabla) son datos del DTO/resultado que la UI ya renderiza genéricamente (spec, Assumptions; constitución VII).

## 7. Validación por capa

| Regla | Frontera (Zod/parser/action) | Aplicación (núcleo puro) | Dominio |
|---|---|---|---|
| accountId/mes/intent/fichero (presencia, tamaño, extensión) | ✅ | — | — |
| **Cuenta existe (resuelta antes de parsear)** | ✅ action | ✅ casos de uso (regresión) | — |
| **Cabecera exacta = estructura esperada por tipo de cuenta** | ✅ parser (parámetro) | — | — |
| Fila ≠ 13 columnas | — | ✅ error de fila | — |
| Exclusiones de configuración (solo personal) | — | ✅ ignored | — |
| **Importe vacío (solo común) → ignorada** | — | ✅ ignored | — |
| Dialecto importe (punto decimal, >0, 2 decimales) | — | ✅ | ✅ `Money.fromCents` |
| Fecha: variante por dialecto (ISO / D/M/YYYY); vacía→día 1; pertenencia al mes | — | ✅ | ✅ calendario real |
| Nota fusionada no vacía | — | ✅ (composición) | ✅ `Movement.create` |
| Tabla de mapeo por variante (tipo/naturaleza/etiqueta) | — | ✅ | ✅ invariantes de `Movement` |
| Etiqueta: activa/inactiva/nueva; obligatoria en gastos | — | ✅ + catálogo | ✅ `Movement.create` |
| Atomicidad (todo-o-nada) | — | — | — (tx del adaptador §5, intacta) |

## 8. Diagrama de clases (diseño)

```mermaid
classDiagram
    direction LR

    class ImportSheetAction {
        <<adapter inbound · server action>>
        +importSheetAction(input) ImportSheetResult
        resuelve cuenta antes de parsear
    }
    class AccountRepository {
        <<application port existente>>
        +findById(id) Account·null
    }
    class ParseSheetCsv {
        <<adapter inbound · pure>>
        +parseSheetCsv(text, expectedColumns) SheetParseResult
        +sheetColumnsForAccountType(type) string[]
        PERSONAL_SHEET_COLUMNS / COMMON_SHEET_COLUMNS
    }
    class BuildSheetImportPreview {
        <<application use case>>
        +execute(input) SheetImportPreviewDTO
        deriva variant = account.type
    }
    class ConfirmSheetImport {
        <<application use case>>
        +execute(input) ConfirmResult
        deriva variant = account.type
    }
    class buildSheetImportPlan {
        <<application · pure core>>
        +buildSheetImportPlan(PlanInput) ImportPlan
        PlanInput.variant: AccountType
        mapeo/dialecto/exclusiones/importe vacío por variante
    }
    class SheetImportRepository {
        <<application port>>
        +persist(plan) PersistResult
    }
    class DrizzleSheetImportRepository {
        <<adapter outbound · INTACTO>>
        db.transaction: tags nuevas + movimientos
    }
    class Movement {
        <<domain entity · intacto>>
        +create(input) Movement
    }
    class AccountType {
        <<domain VO · intacto>>
        "personal" | "shared"
    }

    ImportSheetAction --> AccountRepository : findById → type
    ImportSheetAction --> ParseSheetCsv : text + sheetColumnsForAccountType(type)
    ImportSheetAction --> BuildSheetImportPreview : intent=preview
    ImportSheetAction --> ConfirmSheetImport : intent=confirm
    BuildSheetImportPreview --> buildSheetImportPlan : variant
    ConfirmSheetImport --> buildSheetImportPlan : variant (fresco)
    BuildSheetImportPreview --> AccountRepository
    BuildSheetImportPreview --> TagRepository
    BuildSheetImportPreview --> CategoryRepository
    ConfirmSheetImport --> AccountRepository
    ConfirmSheetImport --> TagRepository
    ConfirmSheetImport --> CategoryRepository
    ConfirmSheetImport --> SheetImportRepository : persist(atomic)
    SheetImportRepository <|.. DrizzleSheetImportRepository : implementa
    buildSheetImportPlan ..> Movement : valida por fila (TagId centinela)
    buildSheetImportPlan ..> AccountType : variante del dialecto
    DrizzleSheetImportRepository ..> Movement : create() dentro de la tx
```

> Dependencias siempre hacia el dominio (constitución VII). La variante viaja acción → parser (estructura esperada) y caso de uso → núcleo (dialecto), siempre derivada del tipo de cuenta resuelto en servidor. Dominio, puerto y adaptador outbound intactos (FR-008).

## 9. Glosario ES ↔ EN (constitución VI)

| Español (UI/spec) | Inglés (código) | Nota |
|---|---|---|
| Hoja de la cuenta común / personal | common/personal sheet | variante de la misma vía de importación |
| Variante (dialecto de la hoja) | `PlanInput.variant: AccountType` | derivada del tipo de la cuenta de destino |
| Estructura esperada (por tipo de cuenta) | `expectedColumns` / `sheetColumnsForAccountType` | rechazo cruzado por cabecera exacta |
| Columnas derivadas de la hoja común | `COMMON_SHEET_COLUMNS[7..12]` | subtotales por categoría; nunca se validan |
| Fila prevista (sin importe) | `PlanRow.status: "ignored"` | «gasto previsto sin importe», solo variante común |
| Dialecto de fecha `D/M/YYYY` | `D/M/YYYY` date pattern | `^(\d{1,2})/(\d{1,2})/(\d{4})$` → ISO + zero-padding |
| Rechazo cruzado | cross-structure rejection | hoja personal en común y viceversa → error de estructura |
| Naturaleza compartida | `nature: "shared"` | `Gasto` de la común, paridad del formulario 014 |
