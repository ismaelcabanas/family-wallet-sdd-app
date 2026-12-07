# Feature Specification: Categoría visible en el chip de etiqueta del listado de movimientos

**Feature Branch**: `feature/038-categoria-en-listado`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "En esta captura de la aplicación, se puede ver la categoría de cada gasto, pero me parecería más adecuado que apareciese también la categoría padre, qué se te ocurre para incluir esa información?"

**Fuente**: Petición del propietario (2026-12-07). Vocabulario: lo que la petición llama «categoría de cada gasto» es la **etiqueta** del movimiento («Comida fuera de casa» en la captura) y su «categoría padre» es la **categoría** del catálogo — el nivel de agrupación por encima de las etiquetas introducido en 026. Diagnóstico verificado sobre el código: desde 026 cada etiqueta pertenece obligatoriamente a una categoría, pero esa jerarquía solo es visible en `/tags` (árbol contenedor de 027), en el selector «Etiqueta» agrupado de los formularios (alta, edición y reasignación masiva) y en el informe anual de gastos por categorías (015). El listado mensual de la página de cuenta (`/accounts/{id}`) —donde el propietario revisa el mes— muestra en cada fila un único chip con el nombre de la etiqueta: conocer su categoría exige salir de la página o abrir el diálogo de edición. Decisiones cerradas con el propietario en la sesión previa a la especificación: (1) presentación en **un único chip compuesto** «{Categoría} · {Etiqueta}» con la categoría como prefijo en tono subordinado —frente a dos chips, texto secundario bajo la etiqueta o solo tooltip—, elegida por compactidad en una fila que ya convive con nota, chip de naturaleza, importe y acciones; (2) la **categoría genérica «General» no se muestra**, «por el momento» (ruido sin valor informativo; decisión reversible).

**Granularidad** (constitución II): una única user story pequeña con valor propio — ver de un vistazo a qué categoría pertenece cada movimiento del mes.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver la categoría de cada movimiento en el listado (Priority: P1)

Como único usuario de la aplicación, quiero que cada fila del listado mensual de movimientos de la página de cuenta me muestre, junto a la etiqueta, la categoría a la que pertenece —dentro del mismo chip, como prefijo «{Categoría} · {Etiqueta}»—, para saber de un vistazo a qué grupo de gasto responde cada movimiento sin ir a `/tags` ni abrir el diálogo de edición.

**Why this priority**: Es la única historia de la feature y su razón de ser: la jerarquía categoría → etiqueta existe desde 026 pero es invisible en la superficie donde el propietario revisa sus movimientos mes a mes.

**Independent Test**: Se puede probar con una etiqueta perteneciente a una categoría real (no la genérica) usada por movimientos de un mes: al abrir la página de la cuenta de ese mes, las filas con esa etiqueta muestran «{Categoría} · {Etiqueta}» en un único chip; las filas con etiquetas de la genérica «General» y los movimientos sin etiqueta se muestran exactamente como hoy; los agregados no cambian.

**Acceptance Scenarios**:

1. **Given** un movimiento cuya etiqueta pertenece a una categoría distinta de la genérica, **When** abro la página de la cuenta para su mes, **Then** su fila muestra un único chip con el texto «{Categoría} · {Etiqueta}» (p. ej. «Restaurantes · Comida fuera de casa»), con la categoría como prefijo en un tono visualmente subordinado al de la etiqueta y sin ningún chip adicional.
2. **Given** un movimiento cuya etiqueta pertenece a la categoría genérica «General», **When** se renderiza el listado, **Then** su chip muestra únicamente el nombre de la etiqueta, exactamente como hoy (sin prefijo ni separador).
3. **Given** un movimiento sin etiqueta (p. ej. un ingreso «Sin etiqueta»), **When** se renderiza el listado, **Then** la fila no muestra chip de etiqueta, como hoy.
4. **Given** un movimiento cuya etiqueta está desactivada y pertenece a una categoría distinta de la genérica, **When** se renderiza el listado, **Then** su chip conserva el tratamiento de inactiva de 034 (desaturado, borde discontinuo y marca «(inactiva)») y muestra también el prefijo de categoría.
5. **Given** el modo de selección activo (029), **When** se renderiza el listado, **Then** las filas muestran el chip compuesto igual que fuera del modo, y la selección no cambia (las filas de etiquetas protegidas siguen sin casilla y las demás siguen siendo seleccionables).
6. **Given** cualquier cuenta (personales y común) y cualquier mes consultado (también pasados), **When** hay filas con etiquetas de categorías no genéricas, **Then** el chip compuesto aparece igual.
7. **Given** una categoría renombrada o una etiqueta movida de categoría en `/tags`, **When** vuelvo a la página de cuenta, **Then** todas las filas con esa etiqueta muestran el nombre o la categoría vigentes, sin quedarse con los anteriores.
8. **Given** la categoría genérica renombrada (p. ej. a «Otros»), **When** se renderiza el listado, **Then** sus etiquetas siguen mostrándose sin prefijo: la genérica se reconoce por su condición de categoría por defecto, no por su nombre.
9. **Given** las etiquetas protegidas del sistema («Aportación Común», «Ahorro») en su categoría de origen (la genérica), **When** se renderizan sus filas, **Then** muestran el chip como hoy, sin prefijo.
10. **Given** un chip compuesto en el listado, **When** hago clic o toque sobre él, **Then** no ocurre nada: es informativo (no un enlace ni un control) y la gestión de categorías sigue viviendo únicamente en `/tags` (026/027).
11. **Given** cualquier vista agregada (`/summary`, `/annual`, informe anual de gastos) o los KPIs del mes, **When** comparo antes y después de la feature, **Then** todo computa exactamente igual.

---

### Edge Cases

- **Movimiento sin etiqueta** (habitual en ingresos): no hay chip ni categoría que mostrar.
- **Etiqueta en la categoría genérica**: chip como hoy; el prefijo solo aparece con categorías reales.
- **Etiqueta inactiva**: el chip compuesto convive con el tratamiento de inactiva de 034 (título «{Categoría} · {Etiqueta} (inactiva)» y marca accesible); la distinción de inactiva sigue sin depender solo del color.
- **Etiqueta protegida movida a una categoría real** (las protegidas son movibles desde 026): muestra el prefijo como cualquier otra etiqueta — la regla de presentación es uniforme y la protección no afecta a lo que se muestra.
- **Cambio de categoría con movimientos ya registrados** (renombrado de categoría, etiqueta movida, fusión de etiquetas de 004): el listado refleja la situación vigente en la siguiente consulta — la categoría mostrada es la **actual** de la etiqueta, no la del momento en que se registró el movimiento (mismo criterio que el nombre de la etiqueta; no existe histórico de pertenencia).
- **Categoría eliminada**: solo pueden eliminarse categorías vacías (026), de modo que ninguna fila del listado puede quedar sin categoría.
- **Categoría o etiqueta con nombre largo en pantallas estrechas**: el chip muestra siempre el texto completo (sin recorte ni puntos suspensivos), ajustándose en más líneas si hace falta, sin ocultar ni desplazar fuera de la vista la nota, el importe ni las acciones de la fila.
- **Modo selección (029)**: el chip compuesto no altera casillas, recuentos ni la reasignación masiva.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (chip compuesto con la categoría)**: El listado mensual de movimientos de la página de cuenta MUST mostrar, en cada fila cuyo movimiento tenga una etiqueta perteneciente a una categoría distinta de la genérica, **un único chip** con el texto «{Categoría} · {Etiqueta}»: la categoría como prefijo, en un tono visualmente subordinado al de la etiqueta; el separador «·» es la conjetura inicial de estilo y se confirma en el plan. El chip MUST ser legible por lectores de pantalla con categoría y etiqueta. MUST aplicar a todas las cuentas, a cualquier mes consultado, también con el modo de selección activo (029), y a los dos tratamientos de chip existentes (activo e inactivo de 034). Las filas sin etiqueta MUST seguir sin chip.
- **FR-002 (categoría genérica oculta)**: Las etiquetas pertenecientes a la categoría genérica («General») MUST mostrarse **sin prefijo de categoría**, exactamente como hoy. La genérica MUST identificarse por su condición de categoría por defecto y nunca por su nombre visible: renombrarla no cambia este comportamiento. Decisión del propietario «por el momento», reversible mostrando también su prefijo.
- **FR-003 (lectura pura, sin cambios de cálculo)**: La categoría de la etiqueta MUST viajar con la lectura del mes hasta la fila del movimiento: el listado no consulta nada por su cuenta, no recorre el catálogo ni deduce la categoría. La feature es de **lectura pura**: sin cambios de escritura, reglas de dominio, esquema ni migraciones. Ningún cálculo MUST verse alterado: importes, KPIs del mes, `/summary`, `/annual` y el informe anual computan exactamente igual.
- **FR-004 (categoría vigente y refresco tras cambios en `/tags`)**: La categoría mostrada MUST ser la **actual** de la etiqueta en el momento de la consulta (no se almacena en el movimiento). Los cambios de categoría hechos en `/tags` —renombrar una categoría, mover una etiqueta de categoría— MUST reflejarse en el listado de movimientos en la siguiente consulta de la página de cuenta, sin mostrar nombres ni pertenencias obsoletas. 026 acotó el refresco de estas operaciones a `/tags` porque la categoría no vivía en ninguna otra vista; esta feature la hace visible en la página de cuenta y amplía ese alcance.
- **FR-005 (gestión intacta en `/tags`)**: La feature MUST NOT añadir gestión de categorías al listado: el chip es informativo (no un enlace ni un control), y renombrar, mover etiquetas y crear categorías o etiquetas siguen viviendo exclusivamente en `/tags` (026/027).
- **FR-006 (cobertura de tests)**: La feature MUST estar cubierta por tests: componente del listado (chip compuesto con categoría real en el chip activo y en el inactivo; chip sin prefijo en la genérica, también con la genérica renombrada; fila sin etiqueta sin chip; chip compuesto en modo selección; nombre largo legible), lectura del mes (la categoría de la etiqueta llega en cada fila: categoría real, genérica, inactiva y sin etiqueta), refresco tras cambios de categoría, y un e2e del recorrido completo (crear categoría y etiqueta en `/tags` → registrar un movimiento con ella → chip «{Categoría} · {Etiqueta}» en el listado → mover la etiqueta de categoría → el chip refleja el cambio) en combinación cuenta/mes propia (convención de aislamiento e2e; constitución III).
- **FR-007 (documentación)**: Al completar la feature, el roadmap maestro MUST marcar la fila `038-categoria-en-listado` como Completada; la convención de UI (chip compuesto «categoría · etiqueta» y ocultación de la genérica) se registra en AGENTS.md.

### Key Entities

Sin entidades nuevas ni cambios de esquema; cambia lo que se expone de las existentes:

- **Categoría**: su nombre pasa a ser visible en el listado de movimientos como prefijo del chip de su etiqueta; la genérica se distingue por su condición (no por su nombre) y no se muestra.
- **Etiqueta**: su pertenencia a una categoría (obligatoria y única desde 026) pasa a ser visible también en el listado; sus reglas (protección, activación, fusión, movimiento entre categorías) no cambian.
- **Movimiento (fila del listado)**: la lectura del mes pasa a conocer la categoría de la etiqueta de cada fila en el momento del render; el movimiento en sí no cambia (no se almacena la categoría).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Con una sola inspección del listado del mes (sin abrir diálogos ni salir de la página de cuenta), el 100 % de las filas con etiqueta de una categoría no genérica muestra «{Categoría} · {Etiqueta}» y el 0 % de las filas con etiqueta de la genérica muestra prefijo.
- **SC-002**: Conocer la categoría de un movimiento del listado exige 0 interacciones adicionales (hoy requiere al menos navegar a `/tags` o abrir el diálogo de edición).
- **SC-003**: Cero cambios de cálculo: importes, KPIs del mes y agregados (`/summary`, `/annual`, informe anual) producen los mismos valores antes y después de la feature.
- **SC-004**: Tras renombrar una categoría o mover una etiqueta en `/tags`, el 100 % de las filas afectadas muestra el cambio en la siguiente consulta de la página de cuenta (0 filas obsoletas).
- **SC-005**: En una pantalla de 360 px de ancho, una fila con categoría y etiqueta largas muestra el chip completo (pudiendo ocupar más de una línea) y conserva visibles la nota, el importe y las acciones.
- **SC-006**: Todas las suites (dominio, aplicación, componentes, e2e) quedan en verde tras la feature.

## Assumptions

- Estilo por defecto elegido como conjetura informada: un único chip con el aspecto actual (fondo o borde según activa/inactiva), la categoría como prefijo en tono apagado y «·» como separador; el estilo final se confirma en el plan.
- «General» oculta «por el momento» (decisión del propietario, 2026-12-07): revertirla consiste únicamente en mostrar también su prefijo.
- La genérica se identifica por su condición de categoría por defecto (026), no por su nombre: renombrarla no la hace visible.
- La categoría mostrada es la vigente de la etiqueta, sin histórico de pertenencia — coherente con cómo se muestra hoy el nombre de la etiqueta.
- El DTO de la etiqueta de las filas está congelado por 027 (FR-006 de aquella), con el precedente del amend de 034 (`status`): la vía para hacer llegar la categoría hasta la fila se decide y justifica en el plan.
- El refresco de las operaciones de categoría está acotado a `/tags` desde 026; al ser la categoría visible ahora en la página de cuenta, el plan determina cómo alcanza también a esa vista.
- El único listado de movimientos del producto es el de la página de cuenta; las demás vistas con etiquetas son agregadas o formularios (fuera de alcance).
- Un solo usuario sin concurrencia real; el dato leído por render es suficiente.

## Out of Scope

- **Vistas agregadas** (`/summary`, `/annual`): siguen desglosando por etiqueta; la visión por categorías ya existe en el informe anual de gastos (015).
- **Formularios y reasignación masiva** (alta, edición, retag de 029): su selector «Etiqueta» ya está agrupado por categoría (027).
- **Gestión de categorías desde el listado** (renombrar, mover, crear): vive en `/tags` (026/027).
- **Previsualización de importación** (028/036): su tabla de filas no cambia.
- **Mostrar la categoría genérica**: oculta por decisión del propietario (reversible).
- **Histórico de pertenencia** (la categoría del movimiento en la fecha en que se registró).
- **Filtrado o agrupación del listado por categoría** (`007-filtrado-busqueda`, feature futura).
