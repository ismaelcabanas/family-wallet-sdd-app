# Feature Specification: Importación de la hoja mensual de la cuenta común

**Feature Branch**: `feature/036-importacion-hoja-comun`

**Created**: 2026-11-30

**Status**: Draft

**Input**: User description: "Me interesa volver a la importación de los gastos de meses previos. La importación actual funciona correctamente cuando el origen son los ficheros CSV de cuentas de usuario, pero cuando la hoja de gasto a importar es de la cuenta común, el formato del CSV es ligeramente distinto y no puedo importar esas hojas de gasto."

**Fuente**: Petición del propietario (2026-11-30). Extiende la vía validada por `028-importacion-excel` (PoC completado 2026-11-07) a la **segunda estructura de hoja**: la de la cuenta común. No crea vías nuevas: reutiliza la página `/import`, el asistente de dos pasos, la previsualización, la confirmación transaccional y la escritura vía dominio de 028; solo amplía el parseo (segunda cabecera congelada) y el mapeo (naturaleza compartida, filas sin importe, dialecto de fecha `D/M/YYYY`).

**Muestra real** (aportada 2026-11-30): «Balance 2026.xlsx - Noviembre Común (1).csv» — hoja de gastos de la cuenta común de noviembre de 2026 (~40 filas), estructura congelada en FR-002.

**Granularidad** (constitución II): una única user story pequeña con valor propio — importar la hoja mensual de la cuenta común y ver sus gastos registrados sin teclearlos a mano. No aplica excepción de agrupación.

## Clarifications

### Session 2026-11-30

- Q: ¿Qué diferencias tiene la hoja de la cuenta común respecto a la personal? → A: **13 columnas con las 7 primeras idénticas** (`Fecha de Operación`, `Concepto`, `Descripción`, `Tipo de Transacción`, `Importe`, `Categoría`, `Balance`) y **6 columnas derivadas distintas** — subtotales por categoría de la propia hoja (`Gastos Alimentación`, `Recibos Hogar`, `Gastos Hipoteca`, `Gastos Colegio`, `Gastos Coche`, `Otros Gastos`) en lugar de las de la personal (`Aportación Común`, `Gastos Comunes`, `Gastos Personales`, `Ahorro`, `Gastos Alimentación`, `Ahorro Total`). Ambas estructuras se congelan como datos y se ignoran siempre las columnas derivadas.
- Q: ¿Qué estructura se espera al subir un fichero? → A: La **esperada se determina por el tipo de la cuenta seleccionada** en el asistente: cuenta común → estructura común; cuenta personal → estructura personal de 028. Una hoja que no case con la estructura esperada de la cuenta se rechaza con error de formato claro (amend del contrato de 028, que admitía una única estructura para cualquier cuenta).
- Q: ¿En qué formato llegan las fechas? → A: La muestra cruda mezcla `11-1-2026` (guion, mes-día-año) y `15/11/2026` (barra, día/mes); el propietario **normaliza el fichero a `D/M/YYYY` antes de subirlo**. La variante común acepta **solo `D/M/YYYY` o fecha vacía** (cualquier otro dialecto es error de fila); la variante personal conserva su dialecto ISO vigente de 028, sin cambios.
- Q: ¿Qué hacemos con las filas sin fecha ni importe (Agua, Luz, Teléfono, Gas, Colegio Saúl en la muestra)? → A: **Se ignoran** (gasto previsto aún sin registrar): el dominio exige importe > 0 y no existe el movimiento de 0 €; aparecen en la previsualización en el recuento de filas ignoradas, con motivo.
- Q: ¿Y las filas sin fecha pero con importe (Comunidad, ONG, Hipoteca, ibi, basuras)? → A: Se importan con **fecha a día 1 del mes seleccionado** (paridad del comportamiento de 028 con fecha vacía).
- Q: ¿Qué valores de «Tipo de Transacción» pueden aparecer? → A: Lo normal es `Gasto`; podría haber algún `Ingreso`. Mapeo de la variante común: `Gasto` → gasto con **naturaleza compartida** (paridad con el formulario de la cuenta común, que fija «Compartido»), `Ingreso` → ingreso sin naturaleza (etiqueta opcional); cualquier otro valor (`Gasto Común`, `Gasto Fijo`, `Ahorro`, …) es error de fila.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Importar la hoja mensual de gastos de la cuenta común (Priority: P1)

Como único usuario de la aplicación, quiero subir el CSV de la hoja mensual de la cuenta común (descargado de Google Drive y con las fechas ya normalizadas), revisar los movimientos detectados y confirmar la importación, para que los gastos comunes del mes queden registrados en la cuenta común sin darlos de alta uno a uno a mano.

**Why this priority**: Es la única historia de la feature y su razón de ser: la vía de 028 quedó validada para las hojas de las cuentas personales, pero las hojas de la común —donde vive la mayor parte del gasto familiar— no pasan la validación de estructura y hoy habría que re-teclearlas con el formulario (002/014). Completarla permite importar el histórico completo de todas las cuentas (SC-006 del maestro).

**Independent Test**: Se puede probar exportando una hoja real de un mes de la cuenta común, normalizando sus fechas, subiéndola desde `/import` con «Cuenta común» y el mes seleccionados, confirmando la importación y verificando que los movimientos aparecen en el listado de la cuenta común con fecha, nota, importe, naturaleza compartida y etiqueta correctas, y que los totales del mes coinciden al céntimo con los de la hoja.

**Acceptance Scenarios**:

1. **Given** un CSV válido de la hoja de la cuenta común para un mes, **When** lo subo con «Cuenta común» y ese mes seleccionados y confirmo la importación, **Then** se crean los movimientos en la cuenta común y el mes: cada `Gasto` como gasto de naturaleza compartida con su etiqueta (de `Categoría`) y cada `Ingreso` como ingreso, visibles en el listado agrupado de la página de cuenta.
2. **Given** una hoja que contiene filas sin importe (gastos previstos) y filas con importe sin fecha, **When** la previsualizo, **Then** las primeras aparecen como filas ignoradas (no bloquean la confirmación) y las segundas se importan con fecha a día 1 del mes seleccionado.
3. **Given** un CSV cuya cabecera no responde a la estructura esperada de la cuenta seleccionada (p. ej. hoja personal subida con «Cuenta común» seleccionada, o viceversa), **When** lo subo, **Then** obtengo un error claro de estructura sin que se cree nada y sin interpretar filas al azar.
4. **Given** una hoja con alguna fila inválida (tipo no reconocido, fecha en dialecto distinto de `D/M/YYYY` o de otro mes, importe no válido, nota vacía, etiqueta desactivada), **When** la proceso, **Then** la previsualización señala la fila y el motivo y la confirmación queda bloqueada (todo-o-nada; nada se crea).
5. **Given** la importación confirmada de una hoja de la común, **When** consulto los agregados (`/summary`, `/annual`, informe anual) y edito o elimino los movimientos con las herramientas existentes (003), **Then** todo se comporta como con cualquier movimiento manual: la importación solo añade movimientos corrientes.

---

### Edge Cases

- **Importe vacío** (con o sin fecha): fila **ignorada** con motivo — gasto previsto sin registrar; el dominio exige importe > 0 y no cabe un movimiento de 0 € (decisión 2026-11-30). Jamás bloquea la importación.
- **Fecha vacía con importe**: resuelve a **día 1 del mes seleccionado** (paridad 028).
- **Fecha en dialecto no `D/M/YYYY`** (p. ej. `11-1-2026` con guion, o ISO) o **de otro mes/año**: error de fila; toda fila fechada debe caer dentro del mes declarado en el selector y en el dialecto congelado.
- **Tipo de transacción distinto de `Gasto`/`Ingreso`**: error de fila (los tipos de la hoja común son solo esos dos; `Gasto Común`, `Gasto Fijo` o `Ahorro` son dialectos de la hoja personal).
- **Importe 0, negativo o no numérico**: error de fila (paridad del dominio: importe > 0; importes con **punto decimal** y hasta dos decimales, «138.67», «15»).
- **Nota vacía** (concepto y descripción vacíos en una fila con importe): error de fila (nota obligatoria desde 014); el mapeo produce nota única a partir de concepto/descripción («Concepto — Descripción», o el que exista).
- **Categoría de la hoja sin etiqueta equivalente** (`ONG`, `Recibos Hogar`, `Colegio`, `Gasolina` en la muestra): se crea automáticamente la etiqueta en la categoría genérica «General» dentro de la misma importación transaccional (paridad 028); la previsualización la anuncia. Categoría con etiqueta **desactivada**: error de fila. Ingresos sin categoría: sin etiqueta (opcional en ingresos).
- **Estructura incorrecta para la cuenta seleccionada** (hoja común en cuenta personal o personal en la común): error de formato del fichero, nada creado.
- **Reimportación del mismo fichero**: los duplicados son responsabilidad del usuario — la deduplicación entre importaciones sigue fuera de alcance (PoC); la previsualización con totales sirve como comprobación previa.
- **Fichero vacío o sin filas de movimientos** (todas vacías o todas sin importe): error claro, nada creado.
- **Mes importado = mes en curso**: la cuenta común no tiene materializaciones (ingreso regular, aportación y ahorro viven en las cuentas personales), por lo que no hay interacción alguna; los agregados reflejan los movimientos con sus reglas vigentes.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (vía existente)**: La importación de la hoja de la cuenta común MUST realizarse por la vía de 028 sin cambios de flujo: página `/import` con los selectores explícitos de **cuenta y mes** y el asistente de dos pasos (subida → previsualización → confirmación). El nombre del fichero sigue siendo irrelevante para el parseo.
- **FR-002 (parseo estricto con estructura por tipo de cuenta)**: La aplicación MUST parsear el fichero contra **dos estructuras de columnas congeladas y declaradas** (cabeceras exactas como datos, paridad de `SHEET_COLUMNS`): la **personal** de 028 (13 columnas) y la **común** congelada a partir de la muestra real de 2026-11-30 — **13 columnas en orden fijo**: las 7 primeras idénticas a la personal (`Fecha de Operación`, `Concepto`, `Descripción`, `Tipo de Transacción`, `Importe`, `Categoría`, `Balance`) + 6 **columnas derivadas propias** (`Gastos Alimentación`, `Recibos Hogar`, `Gastos Hipoteca`, `Gastos Colegio`, `Gastos Coche`, `Otros Gastos`) que se ignoran siempre. La estructura **esperada** se determina por el **tipo de la cuenta seleccionada** (común → estructura común; personal → estructura personal): la cabecera debe coincidir exactamente con la esperada o el fichero se rechaza con error de formato claro, sin interpretar filas. Las filas totalmente vacías se ignoran. Importes con punto decimal y separador de campo coma. Este requisito **amenda el contrato de 028** (antes: una única estructura de 13 columnas para cualquier cuenta) y conlleva el re-anclaje de las e2e de 028 que importaban una hoja personal con «Cuenta común» seleccionada.
- **FR-003 (mapeo fila → movimiento, variante común)**: Cada fila válida de la hoja común MUST mapearse a los campos del movimiento existente: `Gasto` → gasto con **naturaleza compartida** (paridad con el formulario de la cuenta común, que la fija y deshabilita; los gastos de la común no computan en la aportación neta de 021, que solo suma los de cuentas personales), `Ingreso` → ingreso sin naturaleza con etiqueta opcional; **cualquier otro valor es error de fila**. Nota única a partir de concepto/descripción (014), importe positivo en céntimos (`Money`), etiqueta obligatoria en gastos resuelta desde `Categoría` (coincidencia case-insensitive con etiqueta activa; creación en la genérica «General» si no existe, paridad 028; error si está desactivada). Las exclusiones de filas de configuración de 028 (concepto «Aportación Común», tipo «Ahorro») quedan **limitadas a la variante personal**: no existen en el dialecto de la común.
- **FR-004 (fechas de la variante común)**: Las fechas de la hoja común MUST aceptarse **solo en `D/M/YYYY` o vacías** (decisión 2026-11-30: el propietario normaliza el fichero antes de subirlo; la app no normaliza dialectos mezclados). Fecha vacía con importe → **día 1 del mes seleccionado**; fecha de otro mes/año → error de fila. La variante personal conserva su dialecto ISO de 028, sin cambios.
- **FR-005 (filas sin importe)**: Las filas de la hoja común **sin importe** (con o sin fecha) MUST ignorarse como filas previstas — se listan en la previsualización en el recuento de ignoradas con su motivo y no bloquean la confirmación. No existe el movimiento de 0 € (dominio importe > 0, intocable).
- **FR-006 (previsualización y confirmación)**: Hereda FR-004 de 028: previsualización con los movimientos detectados, filas erróneas (fila y motivo), filas ignoradas, etiquetas nuevas a crear y totales por tipo; nada se persiste sin confirmación explícita; la confirmación **re-parsea y re-valida el fichero en servidor** (plan fresco; previsualización caducada → error y vuelta al paso 1).
- **FR-007 (atomicidad)**: Hereda FR-005 de 028: la importación confirmada es transaccional **todo-o-nada** — o se crean todos los movimientos de la previsualización, o ninguno; la detección de errores ocurre íntegramente antes de la confirmación.
- **FR-008 (vía de escritura única, dominio intacto)**: Los movimientos importados MUST crearse a través del dominio y la capa de aplicación existentes (`Movement.create` autoritativo por fila; etiquetas nuevas vía `CreateTag` en la genérica dentro de la misma transacción), sin bypass ni escrituras SQL directas, y **sin cambios de dominio, esquema, migraciones ni seed**.
- **FR-009 (agregados y materializaciones intactos)**: La importación MUST NOT alterar agregados ni materializaciones: solo crea movimientos corrientes en la cuenta común; `/summary`, `/annual`, el informe anual y los KPIs los computan con sus reglas vigentes (la cuenta común no tiene materializaciones).
- **FR-010 (sin deduplicación)**: Paridad PoC de 028: sin deduplicación entre importaciones — la previsualización con totales es la comprobación previa del usuario.
- **FR-011 (cobertura de tests)**: El parseo y el mapeo de la variante común MUST estar cubiertos por tests unitarios con fixtures derivados de la muestra real (casos: fila válida `Gasto` e `Ingreso`, fecha `D/M/YYYY` y vacía, fila sin importe ignorada, fila sin fecha con importe a día 1, tipo no reconocido, importe con céntimos, estructura esperada por tipo de cuenta — rechazo cruzado personal/común); el caso de uso con tests de integración (todo-o-nada incluido); y el flujo completo (subida → previsualización → confirmación → listado) con un e2e en combinación cuenta/mes propia (Cuenta común × mes propio; convención de aislamiento e2e), re-anclando las e2e de 028 que usaban la cuenta común con hoja personal.
- **FR-012 (actualización de documentación)**: Al completar la feature, el roadmap maestro MUST registrar la fila 036 como Completada (con nota de cierre) y la convención de importación de AGENTS.md MUST amendarse (dos estructuras congeladas esperadas por tipo de cuenta, dialecto `D/M/YYYY` y filas sin importe de la variante común); los diagramas de arquitectura se actualizan si el plan lo requiere. La importación masiva del histórico sigue siendo feature futura.

### Key Entities

No se introducen entidades nuevas de dominio ni de esquema: la importación produce **movimientos** existentes en la cuenta común existente. Conceptualmente:

- **Hoja importable (variante cuenta común)**: CSV de un mes de la cuenta común con una fila por gasto/ingreso (fecha `D/M/YYYY`, concepto/descripción, importe, tipo `Gasto`/`Ingreso`, categoría) más filas previstas sin importe — estructura congelada en FR-002 a partir de la muestra real.
- **Previsualización de importación** (DTO de aplicación, sin persistencia): reutilizado de 028 — movimientos detectados + errores por fila + filas ignoradas + totales.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Una hoja real de un mes de la cuenta común (~30–50 filas, fechas normalizadas a `D/M/YYYY`) se importa en menos de 1 minuto incluyendo la revisión de la previsualización, y el 100 % de los movimientos creados coincide con la hoja en nota, importe al céntimo, tipo, naturaleza (compartida en gastos) y etiqueta (fecha conforme a la resolución de Edge Cases).
- **SC-002**: Los totales del mes importado (gastos, ingresos, saldo) coinciden al céntimo con los calculados sobre las **filas importables** de la misma hoja (excluidas las ignoradas: sin importe o vacías), sin ajustes manuales.
- **SC-003**: El 100 % de los ficheros con filas inválidas o estructura incorrecta para la cuenta seleccionada termina sin crear movimientos y con un error que identifica la fila y el motivo (o el error de estructura del fichero).
- **SC-004**: Todas las suites (dominio, aplicación, componentes, e2e) quedan en verde tras la feature, incluidas las e2e de 028 re-ancladas.

## Assumptions

- **El propietario normaliza las fechas del CSV a `D/M/YYYY` antes de subirlo** (compromiso 2026-11-30): la exportación cruda de Google Sheets mezcla dialectos (`11-1-2026` mes-día-año con guion y `15/11/2026` día/mes/año con barra, según la muestra); la app no normaliza formatos mezclados.
- **La estructura de las hojas de la común es estable** y compartida por todos los meses (las 7 primeras columnas idénticas a la personal y las 6 derivadas propias de la muestra real de 2026-11-30).
- **Las hojas de la común solo contienen tipos `Gasto` e `Ingreso`** (decisión del propietario 2026-11-30): lo normal son gastos, con algún ingreso posible.
- **La UI de 028 se reutiliza sin cambios de flujo**: solo cambian parseo, mapeo y los mensajes derivados (estructura esperada, motivo de fila ignorada sin importe).
- **Sin cambios de dominio, esquema, migraciones ni seed**: la feature es puro adaptador de entrada + núcleo de aplicación.
- **Los e2e de la feature** operan en su propia combinación cuenta/mes (Cuenta común × mes propio) y con fichero propio, conforme a la convención de aislamiento del proyecto.

## Out of Scope

- Importación masiva del histórico (varias hojas, varios meses/cuentas) y deduplicación entre importaciones — feature futura (heredado de 028).
- Normalización automática de dialectos de fecha mezclados (guion mes-día-año, ISO, etc.): responsabilidad del propietario antes de subir.
- Relajar el dialecto ISO de la variante personal (sigue exactamente como en 028).
- Importación de las columnas derivadas de la hoja (`Balance`, subtotales por categoría) o de configuraciones (heredado de 028).
- Integración directa con Google Drive/Sheets y exportación de datos (heredado de 028).
