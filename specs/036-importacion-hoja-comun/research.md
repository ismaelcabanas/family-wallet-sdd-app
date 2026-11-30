# Research — Importación de la hoja mensual de la cuenta común (036)

**Feature**: 036-importacion-hoja-comun | **Fecha**: 2026-11-30

Extiende la vía validada por 028 (PoC completado 2026-11-07) a la **segunda estructura de hoja**: la de la cuenta común. Este research fija el estado verificado en código (los puntos exactos de extensión), las decisiones de diseño con sus alternativas desechadas y resuelve lo que la spec delega al plan. Fuentes: muestra real «Balance 2026.xlsx - Noviembre Común (1).csv» (aportada 2026-11-30, ~40 filas, estructura congelada en FR-002) + decisiones del propietario cerradas en clarify 2026-11-30.

## §1. Estado verificado de 028 — puntos de extensión (código)

La vía completa existe y funciona; 036 **no crea vías nuevas** (spec, Fuente). Los cuatro puntos exactos donde la variante se engancha, verificados en código:

| Punto | Fichero | Hoy | Extensión 036 |
|---|---|---|---|
| Cabecera única | `src/infrastructure/primary/actions/sheet-csv.ts` | `SHEET_COLUMNS` (13, personal) + `parseSheetCsv(text)` valida una sola estructura | Dos estructuras congeladas + `parseSheetCsv(text, expectedColumns)`; la action elige por tipo de cuenta (§2) |
| Constantes del dialecto | `src/application/import/sheet-import-plan.ts` | `TYPE_MAPPING` (4 tipos), `ISO_DATE_PATTERN`, exclusiones de configuración («Aportación Común»/«Ahorro») — dialecto personal | `PlanInput.variant` bifurca mapeo, dialecto de fecha, exclusiones y política de importe vacío (§3–§6) |
| Cuenta resuelta sin usar su tipo | `src/application/import/BuildSheetImportPreview.ts` / `ConfirmSheetImport.ts` | `accounts.findAll().find(id)` → solo usan `name`; `account.type` disponible y **hoy ignorado** | Derivan `variant = account.type` y la pasan al núcleo; firmas de entrada **sin cambios** |
| Parseo antes de leer la cuenta | `src/infrastructure/primary/actions/import-sheet.action.ts` | `parseSheetCsv(file.text())` ocurre antes de cualquier lectura de cuenta | La action resuelve la cuenta antes de parsear (`AccountRepository.findById`, §7) |

Además (intactos por diseño, FR-007/FR-008): `DrizzleSheetImportRepository` (tx todo-o-nada, variante-agnóstico: consume `PlannedMovement` resueltos), `Movement.create`/`Money` (única vía de validación/escritura), `CreateTag` (paridad de slugs), DTOs de previsualización, wizard `/import` y agregados/materializaciones.

## §2. Dos estructuras congeladas y selección por tipo de cuenta (FR-002)

Ambas de 13 columnas, **las 7 primeras idénticas** (`Fecha de Operación`, `Concepto`, `Descripción`, `Tipo de Transacción`, `Importe`, `Categoría`, `Balance`); difieren las 6 derivadas (siempre ignoradas, jamás validadas):

- **Personal** (028, existente): `Aportación Común`, `Gastos Comunes`, `Gastos Personales`, `Ahorro`, `Gastos Alimentación`, `Ahorro Total`.
- **Común** (muestra real 2026-11-30): `Gastos Alimentación`, `Recibos Hogar`, `Gastos Hipoteca`, `Gastos Colegio`, `Gastos Coche`, `Otros Gastos`.

La intersección de índices 7–12 es parcial (ambas tienen «Gastos Alimentación» en distinta posición) — la coincidencia exacta de cabecera garantiza el **rechazo cruzado** sin lógica adicional: una hoja personal subida a la común falla en la cabecera, y viceversa.

**Decision**: `parseSheetCsv(text: string, expectedColumns: readonly string[]): SheetParseResult` — el parser valida la cabecera contra las columnas **esperadas** (parámetro); `PERSONAL_SHEET_COLUMNS` (renombre del `SHEET_COLUMNS` actual) y `COMMON_SHEET_COLUMNS` como constantes congeladas del mismo módulo, más el selector `sheetColumnsForAccountType(accountType)`. Nuevo mensaje de estructura (amend del contrato 028, único para ambas variantes): «La estructura del fichero no coincide con la esperada para la cuenta seleccionada (cabecera de 13 columnas de la hoja mensual).»

- **Rationale**: el parser RFC 4180 no cambia ni una línea (solo la fuente de la cabecera esperada); las dos estructuras viven junto al código que las valida; la selección por tipo de cuenta queda como una función pura testeable. Renombrar `SHEET_COLUMNS` (en vez de dejar «la de siempre» + «la nueva») evita la asimetría: ambas variantes son estructuras de primera clase (la e2e de 028 duplica su propia constante, no importa la del módulo — verificado).
- **Alternativas desechadas**: aceptar la unión de cabeceras y decidir la variante por la cabecera detectada (viola FR-002: la esperada la fija la cuenta, el rechazo cruzado es requisito); detectar la estructura contraria para dar un mensaje afilado («parece la hoja de una cuenta personal») — sobre-ingeniería para uso individual, el mensaje de estructura ya es claro.

## §3. Variante del núcleo puro — `PlanInput.variant` (FR-003/FR-004/FR-005)

**Decision**: `buildSheetImportPlan` gana un campo requerido `variant: AccountType` (`"personal" | "shared"`, unión de dominio `src/domain/account/AccountType.ts` — no se crea tipo nuevo). El módulo define **constantes por variante** y la función bifurca en 4 puntos: tabla de mapeo, dialecto de fecha, exclusiones de configuración y política de importe vacío. Los casos de uso derivan `variant` de la cuenta que **ya resuelven** (`account.type`, disponible desde `findAll` en ambos) — firmas de entrada y DTOs sin cambios; la simetría previsualizar/confirmar queda preservada por construcción (FR-006: la confirmación re-valida fresco con la misma fuente).

- **Rationale**: un único núcleo compartido era el corazón del diseño 028 (el plan se calcula dos veces desde la misma función pura); bifurcarlo por variante mantiene ese invariante con 4 puntos de decisión acotados y datos congelados en un solo módulo. Requerido (no opcional con default «personal»): un default silencioso dejaría a los casos de uso «olvidar» derivarlo — el compilador lo exige en cada llamada.
- **Alternativas desechadas**: dos funciones núcleo (deriva: el 90 % del código es común; cada fix habría que aplicarlo dos veces); objetos estrategia inyectados (`SheetDialect` con funciones por variante — sobre-abstracción para 2 dialectos congelados, constitución I); que la action pase la variante a los casos de uso (los casos de uso dejarían de ser autosuficientes y la confirmación confiaría en datos de la frontera en vez de re-resolver la cuenta).

## §4. Mapeo de la variante común (FR-003; paridad del formulario de la común)

| Tipo de Transacción (hoja común) | tipo | naturaleza | etiqueta | resultado |
|---|---|---|---|---|
| `Gasto` | expense | **shared** | `Categoría` (obligatoria) | importa |
| `Ingreso` | income | — | `Categoría` (opcional) | importa |
| cualquier otro (`Gasto Común`, `Gasto Fijo`, `Ahorro`, …) | — | — | — | **error de fila** «El tipo de transacción "{type}" no se reconoce.» |

`Gasto` → naturaleza **compartida** por paridad con el formulario de la cuenta común (fija «Compartido» y lo deshabilita); los gastos de la común no computan en la aportación neta de 021 (solo suma cuentas personales) — sin interacción (spec, Edge Cases). **Sin exclusiones de configuración**: «Aportación Común»/«Ahorro» son dialectos de la hoja personal (FR-003, limitadas a esa variante). Nota, importe, etiqueta (case-insensitive, desactivada → error, nueva → genérica con dedupe) y validación de dominio por fila (`Movement.create` con `TagId(-1)` centinela): **idénticos a 028** — el mapeo de tipos es la única regla nueva. **Decision**: tabla `SHARED_TYPE_MAPPING` de 2 entradas junto a la personal de 4; los importes mantienen el dialecto de punto decimal (muestra: «138.67», «15»).

- **Alternativas desechada**: aceptar los 4 tipos personales también en la común (rompe el rechazo del dialecto: una hoja común no contiene `Gasto Común`/`Gasto Fijo`; aceptarlos enmascararía hojas mal seleccionadas — el rechazo cruzado es estructural y semántico).

## §5. Dialecto de fecha `D/M/YYYY` — solo variante común (FR-004)

- **Pattern congelado**: `^(\d{1,2})/(\d{1,2})/(\d{4})$` (día/mes de 1–2 dígitos sin exigir ceros, año de 4) → ISO con zero-padding → pertenencia al mes declarado (`iso.slice(0, 7) === month`) → calendario real vía `Movement.create` (p. ej. 31/2/2026). La muestra cruda mezcla `11-1-2026` (guion) y `15/11/2026`, pero el propietario **normaliza a `D/M/YYYY` antes de subir** (compromiso 2026-11-30): cualquier otro dialecto (guion, ISO, texto) es **error de fila**.
- **Mensajes congelados**: dialecto incorrecto → «La fecha "{raw}" no tiene el formato esperado (día/mes/año, p. ej. 15/11/2026).»; fecha de otro mes → «La fecha "{raw}" no pertenece al mes seleccionado.» (literal vigente de 028); vacía con importe → `${month}-01` (día 1, paridad 028).
- La ambigüedad D/M vs M/D la desactiva el chequeo de mes: una fecha mal interpretada cae casi siempre fuera del mes declarado (o en mes inexistente) → error de fila, no silencio.
- **Variante personal: dialecto ISO de 028 intacto** (regex y mensajes actuales, sin cambios).

## §6. Filas sin importe → ignoradas, solo variante común (FR-005)

**Orden de clasificación por fila** (congelado; ver §2.1 del data-model para el pseudocódigo):

- **Personal** (028, intacto): nº de columnas → exclusiones de configuración → mapeo de tipo → fecha → importe (vacío → **error** de formato) → nota → etiqueta → dominio.
- **Común**: nº de columnas → **importe vacío → `ignored`** («gasto previsto sin importe») → mapeo de tipo → fecha (D/M/YYYY) → importe → nota → etiqueta → dominio.

El chequeo de importe vacío (tras trim) va **antes** del mapeo de tipo: la fila prevista (Agua, Luz, Teléfono, Gas, Colegio Saúl en la muestra) es tal por no tener importe, con o sin fecha, y jamás bloquea la confirmación (FR-005, SC-003). Un importe `0`/negativo/no numérico en la común sigue siendo **error de fila** (dominio importe > 0; paridad 028: «Importe 0, negativo o no numérico»).

- **Rationale**: «prevista» es una categoría de fila nueva (no un error): se lista en «Filas ignoradas» con su motivo, y el motivo viaja en el `PlanRow.reason` existente — la UI la renderiza sin cambios («Fila {n}: {reason}»).
- **Alternativa desechada**: aplicar la regla también a la personal (congela el comportamiento 028, que trata el importe vacío como error de fila; FR-005 la acota explícitamente a «las filas de la hoja común»).

## §7. La action resuelve la cuenta antes de parsear (FR-002)

**Decision**: `importSheetAction`, tras los guards de Zod/fichero, resuelve la cuenta con `AccountRepository.findById(AccountId(id))` (puerto existente, `DrizzleAccountRepository` ya instanciado en la action); `null` → `{status: "error", message: "Selecciona una cuenta."}` (mismo literal que el mapeo actual de `AccountNotFoundError`); y parsea con `sheetColumnsForAccountType(account.type)`. El resto del flujo (dispatch preview/confirm, `revalidatePath` solo en éxito, mapeo de errores) queda intacto. Los casos de uso siguen resolviendo la cuenta por su cuenta (nombre + variante) — doble lectura local trivial (SQLite), cada capa autosuficiente.

- **Rationale**: la estructura esperada es función del tipo de cuenta (FR-002) y el parseo vive en la frontera (decisión 028); el tipo debe resolverse **en servidor** (la UI conoce `AccountDTO.type` pero la frontera no confía en datos del cliente — constitución IV: validación en la frontera).
- **Alternativas desechadas**: que el wizard envíe el tipo de cuenta con la action (dato cliente confiable no: basta cambiar el Select para desincronizar la estructura esperada); mover el parseo a los casos de uso recibiendo `text` (rompe la congelada distribución 028 — parser en adaptador para el proyecto Vitest `node`, y el error de fichero es un error de action, no de dominio); un caso de uso nuevo «resolver estructura» (una línea de selección no justifica un caso de uso).

## §8. Etiquetas — reglas 028 intactas (FR-003, Edge Cases)

Match case-insensitive contra activas; colisión con desactivada → error de fila; sin equivalente → `createsTag` en la genérica «General» con dedupe por `lower(name)`; slug resuelto en la tx (`deriveTagSlug` + sufijo `-2…`). Las categorías de la muestra común (`ONG`, `Recibos Hogar`, `Colegio`, `Gasolina`) no existen en el catálogo seed → se anuncian en la previsualización y nacen en la genérica (paridad 028). Gasto sin categoría → error de fila; ingreso sin categoría → sin etiqueta. Sin cambios de código en esta regla — solo cobertura de tests de la variante.

## §9. E2E — re-anclaje de 028 y combinación propia de 036 (FR-011; convención AGENTS)

Verificado contra `e2e/`: las tres pruebas de `importacion-excel.spec.ts` (I1–I3) usan **«Cuenta común» × 2027-03** con hoja **personal** — tras 036 son rechazos cruzados. Re-anclaje:

- **028** re-anclada a **«Cuenta de Miembro A» (cuenta 1) × 2027-03**, mismos fixtures personales (los tipos/naturalezas de la hoja personal son válidos en una cuenta personal; `Gasto Común` = gasto compartido pagado desde la personal, semántica 001/002): cambia la opción del Select y las aserciones de nombre/enlace/URL (`/accounts/1?month=2027-03`).
- **036** nueva `e2e/importacion-hoja-comun.spec.ts`: **«Cuenta común» × 2027-04**, fichero propio con la cabecera común congelada (const local del spec, paridad 028). Orden alfabético con `workers: 1`: `importacion-excel` (cuenta 1 × 2027-03) corre antes que `importacion-hoja-comun` (cuenta 3 × 2027-04) — sin interferencias entre sí; ningún spec posterior lee 2027 (`informe-anual` usa 2023/2024; los KPI y resúmenes usan meses en curso/pasados de 2026 y ventanas propias). El fichero e2e de 036 usa **solo categorías del seed** (Alimentación, Hogar, Hipoteca, Coche, Ocio…): no contamina el catálogo global que `jerarquia-etiquetas.spec.ts` (corre después) verifica; la creación de etiquetas queda cubierta en unitarios/integración (paridad 028, research §9 de 028).

## §10. Matriz de cobertura de tests (FR-011, SC-004)

| Nivel | SUT | Casos clave |
|---|---|---|
| Unitario (node) | `sheet-csv` | Cabecera personal esperada → ok; cabecera común esperada → ok; **rechazo cruzado** en ambas direcciones; cabecera renombrada → error de estructura; resto RFC 4180 (regresión 028) |
| Unitario (node) | `buildSheetImportPlan` (variante `"shared"`) | `Gasto`→shared / `Ingreso`→ingreso / tipo no reconocido (`Gasto Común`, `Gasto Fijo`, `Ahorro`) → error; fecha `D/M/YYYY` (2 dígitos, 1 dígito), vacía→día 1, **guion/ISO → error de dialecto**, otro mes → error, 31/2 → error de dominio; **importe vacío → ignorada** («gasto previsto sin importe», con y sin fecha); importe con céntimos («138.67»→13867); etiqueta nueva/desactivada/activa; totales; variante `"personal"` — suite 028 intacta (regresión, solo añade `variant: "personal"` a los inputs) |
| Unitario (node) | `BuildSheetImportPreview` / `ConfirmSheetImport` | Dobles en memoria con cuenta `type: "shared"` → la variante fluye al plan (naturaleza compartida en el DTO); confirm persiste filas ok; nada sin confirmación (regresión 028) |
| Integración (node) | `DrizzleSheetImportRepository` | Intacto (variante-agnóstico): regresión 028 |
| Unitario (node) | `importSheetAction` | Resolución de cuenta antes de parsear (mock `findById`: null → «Selecciona una cuenta.»; `shared` → parsea con cabecera común); rechazo cruzado con mensaje de estructura; dispatch y estados (regresión 028) |
| Componente (ui/jsdom) | `import-sheet-wizard` | Intacto (regresión 028): el motivo nuevo de fila ignorada renderiza por el camino genérico |
| E2E (Playwright) | `importacion-hoja-comun.spec.ts` (nueva) | Subida → previsualización (ignoradas sin importe, fecha a día 1, naturaleza compartida) → confirmación → listado de Cuenta común × 2027-04; fila con dialecto inválido → bloqueada y nada creado; hoja personal con «Cuenta común» → error de estructura |
| E2E (Playwright) | `importacion-excel.spec.ts` (re-anclada) | I1–I3 sobre Cuenta de Miembro A × 2027-03 con hoja personal (regresión del flujo 028) |

## §11. Documentación (FR-012)

Amend del bloque «Importación de hoja mensual (028)» de AGENTS.md (dos estructuras congeladas esperadas por tipo de cuenta, dialecto `D/M/YYYY`, filas sin importe ignoradas en la común, re-anclaje e2e), fila 036 del roadmap maestro como Completada, y `docs/architecture/diagrams/importacion-hoja-secuencia.md` (existe, verificado) ampliado con la resolución de cuenta/estructura previa al parseo. Sin ADR nuevo: no hay decisión arquitectónica nueva — es un amend de datos del patrón congelado de 028 (familia ADR 0015 para la action, ya aceptada).

## §12. NEEDS CLARIFICATION — resumen

Ninguno pendiente: las decisiones semánticas (estructura por tipo de cuenta, dialecto `D/M/YYYY` con normalización previa, filas sin importe ignoradas, fechas vacías a día 1, mapeo `Gasto`→compartido/`Ingreso`→ingreso) quedaron cerradas con el propietario en clarify 2026-11-30 (spec, Clarifications); las decisiones de diseño (variantes, parser parametrizado, resolución de cuenta en la action, re-anclaje e2e) se cierran en este research con verificación contra código.
