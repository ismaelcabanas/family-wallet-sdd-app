# Feature Specification: Eliminación de etiquetas sin uso

**Feature Branch**: `feature/030-eliminacion-etiquetas`

**Created**: 2026-12-27

**Status**: Draft

**Input**: User description: "para 030-eliminacion-etiquetas" — Eliminación de etiquetas sin uso para que desaparezcan del listado del catálogo (`/tags`): hoy 004 solo permite desactivar (y las desactivadas siguen visibles con «Reactivar»); la eliminación solo puede alcanzar a etiquetas sin movimientos asociados, preservando el histórico.

**Fuente**: Petición del propietario (2026-11-10, fila `030-eliminacion-etiquetas` del roadmap maestro). Da por construidas `004-gestion-tags` (mantenimiento del catálogo: renombrar, fusionar, desactivar, reactivar — sin vía de eliminación), `026-categorias-tags`/`027-gestion-etiquetas` (jerarquía categorías/etiquetas del catálogo) y `034-diferenciar-tags-inactivas` (etiquetas inactivas visibles en el listado de movimientos, declarada en su día como preparación de esta feature). Ratifica el edge case del roadmap maestro (US5: «¿Qué pasa si se elimina una tag que tiene movimientos asociados? — Se desactiva en lugar de borrarse físicamente, preservando el histórico») como guarda dura.

**Decisiones del propietario**:

- **(2026-12-27)** La eliminación se integra con la desactivación como **etapa final del ciclo de vida de la etiqueta** (modelo archivo/papelera): «Eliminar…» se ofrece solo en las filas **inactivas sin uso**, junto a «Reactivar»; una etiqueta activa sin uso se desactiva primero y se elimina después. El menú de las filas activas no cambia. Se estudió y descartó fusionar desactivar y eliminar en un único flujo: rehace la UI y re-ancla las e2e de 004 (completada y testeada) y deja un único botón cuyo efecto real depende de un estado oculto (el uso), obligando a diálogos ramificados.
- **(2026-12-27)** Guarda dura ratificada del maestro: la eliminación solo alcanza a etiquetas **sin ningún movimiento asociado**; una etiqueta con histórico jamás es eliminable (su salida es y sigue siendo la desactivación).

**Contexto relevante (features completadas)**:

- `004-gestion-tags`: `/tags` ofrece renombrar, fusionar, desactivar y reactivar; las desactivadas permanecen visibles con «Reactivar» — el catálogo solo crece (creación inline de 017 y vía única de 027) y nunca mengua: una etiqueta creada por error, duplicada ya fusionada o sembrada y nunca usada queda ahí para siempre.
- `026-categorias-tags`/`027-gestion-etiquetas`: el catálogo es un **árbol contenedor** (categorías con las etiquetas sangradas dentro); el menú ⋮ de cada etiqueta ofrece «Mover a categoría…» como primer ítem más las operaciones de 004; los diálogos se montan a nivel del listado (convención «diálogos por fila»); la fila protegida «Aportación Común» solo ofrece «Mover a categoría…» (paridad de «el menú comunica las operaciones alcanzables»).
- `034-diferenciar-tags-inactivas`: las etiquetas inactivas viajan con la lectura del mes (chip desaturado con «(inactiva)», `data-inactive`) y en edición se muestran como valor no elegible; preparación explícita de 030.
- **Etiquetas protegidas**: «Aportación Común» (019/021/032) y «Ahorro» (033), ligadas a las materializaciones automáticas que las localizan por slug; protegidas de renombrar/fusionar/desactivar (004/033) y del retag masivo (029). Al no poder desactivarse, jamás alcanzan el estado inactivo — la etapa de eliminación no las toca (doble barrera).
- La etiqueta es única por movimiento desde 014: «sin uso» = ningún movimiento la referencia, en ningún mes ni año.
- **Precedentes de borrado físico**: la etiqueta absorbida de una fusión (004) desaparece tras reasignar sus movimientos; 037 eliminó cuentas en cascada con confirmación explícita. Aquí no hay nada que reasignar ni ninguna dependencia que limpiar: la etiqueta no tiene movimientos.

**Granularidad** (constitución II): una única user story pequeña con valor propio — eliminar una etiqueta inactiva sin uso y verla desaparecer del catálogo. No aplica excepción de agrupación.

## Clarifications

### Session 2026-12-27

- Q: ¿Fusionar desactivar y eliminar en un único flujo («Eliminar…» que degrada a desactivar cuando la etiqueta tiene histórico)? → A: **No** (opción «etapa tras desactivar»): la fusión rehace la UI y re-ancla las e2e de 004 y deja un único botón cuyo efecto depende de un estado oculto (el uso), obligando a diálogos ramificados con un affordance que no dice lo que hará. La desactivación queda como antesala reversible y la eliminación como salida definitiva solo desde la inactividad — ciclo de vida: activa ⇄ inactiva (004) → eliminada (esta feature, solo sin uso).
- Q: ¿Se ofrece «Eliminar…» también en etiquetas activas sin uso? → A: **No**: solo en filas inactivas sin uso; el menú de las activas no cambia (cero rework de 004). Una activa sin uso se desactiva primero y se elimina después.
- Q: ¿Guardas exactas (las «a cerrar en clarify» de la fila del roadmap)? → A: la eliminación alcanza solo a etiquetas **inactivas y sin movimientos asociados**; la fila inactiva con histórico no ofrece la eliminación (paridad del edge case del maestro); las protegidas «Aportación Común» y «Ahorro» jamás son alcanzables porque no pueden desactivarse, y la action re-valida la protección en servidor igualmente.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Eliminar etiquetas inactivas sin uso del catálogo (Priority: P1)

Como único usuario de la aplicación, quiero eliminar del catálogo las etiquetas inactivas que no tienen ningún movimiento asociado, para que las filas que solo acumulan ruido desaparezcan de `/tags` de forma definitiva, con la garantía de que jamás se pierde histórico.

**Why this priority**: Es la única historia de la feature y su razón de ser. Desde 004 el catálogo solo crece: las etiquetas desactivadas (creadas por error, duplicados ya fusionados, sembradas y nunca usadas) permanecen visibles con «Reactivar» para siempre; no existe salida definitiva alguna.

**Independent Test**: Se puede probar desactivando una etiqueta sin movimientos, eliminándola desde su fila inactiva y verificando que desaparece de `/tags` sin recarga manual y que ninguna vista numérica cambia; y comprobando que una etiqueta inactiva **con** movimientos no ofrece la eliminación.

**Acceptance Scenarios**:

1. **Given** una etiqueta inactiva sin movimientos asociados en `/tags`, **When** abro el menú ⋮ de su fila, **Then** veo «Eliminar…» junto a «Reactivar».
2. **Given** el ítem «Eliminar…», **When** lo elijo, **Then** se abre un diálogo de confirmación que identifica la etiqueta por su nombre y anuncia que desaparecerá del catálogo **de forma definitiva** (sin papelera ni deshacer).
3. **Given** el diálogo de confirmación abierto, **When** lo cancelo, **Then** no se elimina nada: la fila inactiva sigue en el catálogo.
4. **Given** el diálogo de confirmación abierto, **When** lo confirmo, **Then** la fila desaparece del catálogo sin recarga manual, con un aviso de resultado, y no queda rastro de la etiqueta en ninguna superficie de oferta.
5. **Given** una etiqueta inactiva **con** movimientos históricos, **When** abro el menú ⋮ de su fila, **Then** no se ofrece la eliminación: el histórico la conserva y su única salida sigue siendo «Reactivar» o permanecer inactiva.
6. **Given** una etiqueta **activa** sin uso, **When** abro el menú ⋮ de su fila, **Then** no veo «Eliminar…» (el menú de las activas no cambia desde 004/027): la saco del catálogo desactivándola primero y eliminándola después.
7. **Given** una etiqueta eliminada, **When** creo de nuevo una etiqueta con el mismo nombre, **Then** se crea con normalidad aplicando las reglas de unicidad vigentes frente a las etiquetas existentes (el nombre quedó liberado).
8. **Given** una etiqueta eliminada, **When** recorro listados de movimientos, KPIs, cierres, resúmenes, cuenta anual e informe anual, **Then** todo permanece numéricamente idéntico: la etiqueta no tenía movimientos y ninguna vista computa etiquetas sin movimientos.

---

### Edge Cases

- **Cancelar la confirmación**: ningún efecto; la fila y la etiqueta quedan intactas (FR-004).
- **Etiqueta inactiva con histórico**: la eliminación no se ofrece (FR-002, paridad 026 — el menú comunica las operaciones alcanzables); la action re-valida la guarda en servidor ante cualquier intento directo.
- **Etiquetas de sistema**: «Aportación Común» y «Ahorro» están protegidas de la desactivación (004/033) y jamás pasan a inactivas, de modo que nunca alcanzan la etapa de eliminación; la action re-valida la protección en servidor como doble barrera por si una vía futura las inactivara. Eliminarlas rompería los materializadores que las localizan por slug (033 sufrió en producción un `TagNotFoundError` con «Ahorro» ausente).
- **Etiqueta ya eliminada** (doble envío, id inexistente): error claro sin efecto ni estados corruptos (re-validación en servidor, paridad del resto de actions).
- **Nombre y slug liberados**: tras la eliminación, el nombre (y su slug) quedan libres — una creación posterior con el mismo nombre es una etiqueta nueva, sujeta a la unicidad case-insensitive frente a las existentes.
- **Categoría tras la eliminación**: la categoría de la etiqueta no se toca; puede quedar vacía (su propia eliminación es la operación de 026, que solo alcanza a vacías — intacta).
- **Formularios en vuelo**: una etiqueta eliminada jamás puede estar seleccionada en un alta/edición en curso: las inactivas no son elegibles en los selectores desde 004, y la eliminación solo vive en el estado inactivo.
- **Atomicidad**: la eliminación es una operación única sobre una fila de catálogo sin dependencias; no existen estados intermedios.
- **Irreversibilidad real**: sin papelera ni restauración; la confirmación explícita es la única protección. Recrear la etiqueta con el mismo nombre es una creación nueva, no una restauración.
- **Aislamiento e2e**: la spec e2e nueva opera en fichero propio; las etiquetas son globales al catálogo, así que crea (y desactiva) su propia etiqueta con nombre único antes de eliminarla, dejando la BD determinista compartida sin residuo.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (vía de eliminación en `/tags`)**: El sistema MUST permitir eliminar una etiqueta inactiva sin uso desde el menú ⋮ de su fila en `/tags`, con un ítem «Eliminar…» ofrecido junto a «Reactivar». El menú de las filas **activas** no cambia (decisión del propietario 2026-12-27: la desactivación es la antesala; una activa sin uso se desactiva primero y se elimina después). El detalle visual (posición del ítem, iconografía, tono del texto) se congela en el ui-contract del plan.
- **FR-002 (guarda de histórico)**: La eliminación MUST alcanzar exclusivamente a etiquetas **inactivas y sin ningún movimiento asociado** (cero referencias, en cualquier mes y año). Una etiqueta con movimientos MUST NOT ser eliminable por ninguna vía — su salida es y sigue siendo la desactivación (edge case del roadmap maestro ratificado). La fila inactiva con histórico no ofrece el ítem (paridad 026: el menú comunica las operaciones alcanzables), y la action MUST re-validar ambas condiciones en servidor ante cualquier intento directo.
- **FR-003 (protección de etiquetas de sistema)**: «Aportación Común» y «Ahorro» MUST estar protegidas de la eliminación: son etiquetas de sistema ligadas a las materializaciones (019/021/032/033), que las localizan por slug — su ausencia rompe la generación. Hoy no pueden desactivarse (004/033), así que jamás alcanzan el estado inactivo; la action re-valida la protección en servidor igualmente (doble barrera por si una vía futura las inactivara).
- **FR-004 (confirmación explícita informada)**: La eliminación MUST exigir un diálogo de confirmación que identifique la etiqueta por su nombre y describa su alcance real: la etiqueta desaparecerá del catálogo **de forma definitiva** (sin papelera ni deshacer) y, al no tener movimientos, ninguna cifra cambiará. Cancelar MUST no tener ningún efecto. La confirmación es explícita (botón afirmativo distinto de la cancelación), operable por teclado y con foco gestionado por el diálogo. El contenido es estático, sin recuentos (paridad 012/037): la guarda «sin uso» es binaria y se comprueba al disparar la acción.
- **FR-005 (borrado físico definitivo)**: La eliminación confirmada MUST ser un borrado físico de la fila del catálogo: la etiqueta desaparece de `/tags` y de cualquier superficie de oferta. Es irreversible (sin papelera ni restauración). No existe nada que reasignar (la etiqueta no tiene movimientos) y no se toca su categoría (puede quedar vacía; su gestión es la operación de 026).
- **FR-006 (consistencia de vistas)**: Tras una eliminación confirmada, el catálogo MUST reflejar la desaparición de la fila sin recarga manual. Ninguna vista numérica (listados de movimientos, KPIs, cierres, resúmenes, cuenta anual, informe anual) cambia — la etiqueta no tenía movimientos y los selectores ya no la ofrecían (era inactiva desde 004).
- **FR-007 (patrones de UI del repo)**: El flujo MUST seguir las convenciones del repositorio: diálogo de confirmación montado a nivel del listado (convención «diálogos por fila», como el resto de diálogos de `/tags`), toast de resultado, revalidación tras el éxito, foco y operabilidad por teclado, error inline en el diálogo ante fallos validables y textos en español. La familia de borrado del repo (eliminar movimiento, eliminar cuenta) es la referencia.
- **FR-008 (cobertura de tests)**: La feature MUST estar cubierta por tests de dominio/aplicación (guardas: solo inactivas, sin uso, protegidas, ya eliminada), de componente (ítem de menú y diálogo de confirmación), de action y por una spec e2e nueva (flujo crítico: desactivar una etiqueta sin uso, eliminarla y verificar desaparición e integridad de las vistas; la inactiva con histórico no ofrece la eliminación), respetando el aislamiento de las e2e existentes (constitución III).
- **FR-009 (roadmap y documentación)**: Al completar la feature, el roadmap maestro MUST marcar la fila 030 como Completada (con nota de cierre del ciclo de vida resultante) y AGENTS.md MUST recoger la convención si fija patrón nuevo (no se espera ADR: el borrado físico de filas de catálogo sin dependencias ya tiene precedente en 004/037).

### Key Entities

- **Tag (existente, ampliada en su gestión)**: Etiqueta con nombre único (case-insensitive), slug derivado, estado (activa/inactiva) y categoría obligatoria (026). Gana la etapa final de su ciclo de vida: la eliminación física, alcanzable solo desde la inactividad y sin ningún movimiento asociado (FR-002). Ciclo resultante: activa ⇄ inactiva (desactivar/reactivar, 004) → eliminada (esta feature, solo sin uso).
- **Categoría (sin cambios)**: Contenedor de etiquetas del catálogo; la eliminación de una etiqueta no la toca (puede quedar vacía; su propia eliminación es la operación de 026).
- **Movimiento (sin cambios)**: La etiqueta sigue siendo única por movimiento (014); la eliminación jamás lo alcanza porque exige cero referencias.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Eliminar una etiqueta inactiva sin uso toma menos de 30 segundos desde `/tags`, incluida su confirmación.
- **SC-002**: El 100 % de las etiquetas con movimientos asociados (activas o inactivas) y el 100 % de las etiquetas de sistema permanecen sin vía de eliminación; el 100 % de las eliminaciones ejecutadas recaen en etiquetas inactivas sin uso.
- **SC-003**: Tras una eliminación, el catálogo refleja la desaparición sin recarga manual y el 100 % de las vistas numéricas permanece idéntico (verificable en tests y e2e).
- **SC-004**: Ninguna eliminación ocurre sin confirmación explícita; cancelar nunca produce cambio alguno; el 100 % de intentos inválidos (con histórico, protegidas, ya eliminadas) se rechaza con mensaje claro y sin cambios parciales.
- **SC-005**: Todas las suites (dominio, aplicación, componentes, actions, e2e existentes y la nueva) quedan en verde.

## Assumptions

- **Superficie**: la eliminación vive en el menú ⋮ de la fila inactiva en `/tags`, con el diálogo montado a nivel del listado (convención «diálogos por fila»); la posición exacta del ítem y el estilo del diálogo se congelan en el ui-contract del plan.
- **Confirmación estática** (paridad 012/037): identifica la etiqueta por nombre y anuncia la definitividad; sin recuentos dinámicos ni confirmación reforzada por tecleo — la guarda «sin uso» hace que la pérdida máxima sea un nombre.
- **Recreación ≠ restauración**: tras eliminar, crear una etiqueta con el mismo nombre es una creación nueva (categoría elegida al crear, slug regenerado con las reglas vigentes); no existe «deshacer».
- **La eliminación no toca**: movimientos (no tiene), categorías (026), configs ni materializaciones (no referencian etiquetas por id — las protegidas se localizan por slug y están fuera de alcance), importación (028 crea etiquetas nuevas), retag masivo (029 solo ofrece activas).
- **Validación en servidor**: la action re-valida estado inactivo, ausencia de movimientos y no-protección; id inexistente o ya eliminada → error claro (paridad del resto de actions del repo).
- **Seed intacto**: las etiquetas sembradas son etiquetas corrientes — alcanzables por la eliminación como cualquier otra si están inactivas y sin uso.
- **Dependencias**: da por construidas 004 (desactivar/reactivar y `/tags`), 026/027 (árbol del catálogo y menús ⋮), 029 (retag masivo, excluye inactivas) y 034 (inactivas visibles en el listado). No depende de features futuras.
- **Literales de UI en español**; escritorio primero, usable en móvil sin optimización específica.
- Los e2e de la feature operan en fichero propio, creando su propia etiqueta con nombre único antes de eliminarla (convención de aislamiento del repo sobre la BD determinista compartida).

## Out of Scope

- **Borrado de etiquetas con histórico** (la salida es la desactivación — 004; edge case del maestro ratificado).
- **Eliminación desde filas activas** o fusión de desactivar/eliminar en un único flujo (decisión del propietario 2026-12-27: descartada).
- **Eliminación masiva/lote** de etiquetas (el modo de selección de 029/031 es para movimientos).
- **Eliminación de categorías** (026 la cubre para vacías; intacta).
- **Papelera, restauración o exportación previa** de la etiqueta.
- Cambios en renombrar/fusionar/desactivar/reactivar (004), en el Select «Etiqueta» de los formularios, en el retag masivo (029), en la importación (028) o en agregados e informes.
- **Modo IA** de la operación (anotado 2026-11-07; esta feature es la vía manual).
