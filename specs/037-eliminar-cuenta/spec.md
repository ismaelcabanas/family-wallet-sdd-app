# Feature Specification: Eliminación de cuentas

**Feature Branch**: `feature/037-eliminar-cuenta`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Como usuario quiero eliminar una cuenta existente para dejar de gestionarla y que me quite ruido del panel/dashboard inicial"

**Fuente**: Petición del propietario (2026-12-06). Recoge la mitad «borrado» que `008-gestion-cuentas-miembros` dejó explícitamente fuera de alcance (su FR-005 y su Out of Scope: «Borrado, desactivación o archivado de miembros y cuentas… el histórico siempre se conserva»), ahora reclamada por una motivación concreta: retirar del panel inicial las cuentas que no se usan. El propietario cierra en la propia especificación una **excepción consciente y documentada** a ese precedente: el borrado de cuentas es **físico, en cascada e irreversible** (decisión 2026-12-06, ADR en FR-009).

**Contexto relevante (features completadas)**:

- `012-panel-cuentas`: `/` es el panel con tarjetas lanzadera por cuenta (nombre + etiqueta de tipo, sin datos financieros). El «ruido» que motiva la feature es exactamente la tarjeta de una cuenta que ya no se quiere gestionar.
- `008-gestion-cuentas-miembros` + `020-menu-configuracion-cuenta`: el menú ⋮ de la tarjeta es el **hogar de las opciones de cuenta** (renombrar miembro/cuenta, ingreso regular, aportación, ahorro); la cuenta común tiene ⋮ con «Renombrar cuenta». La eliminación se integra ahí.
- **No existe vía de altas de cuentas** (la mitad «añadir» de 008 sigue aplazada): las cuentas vigentes nacen del seed (2 personales + 1 común). El caso de uso real de hoy es retirar una de las cuentas existentes que no se gestiona.
- De cada cuenta cuelgan: sus **movimientos** (todas), sus **configs** — ingreso regular (018), aportación (019), ahorro (023/033) solo en personales — y, en las personales, el **miembro atribuido** (nombre de la tarjeta derivado «Cuenta de {miembro}»).
- Los agregados (`/summary`, `/annual`, informe anual, KPIs de la página de cuenta) son **vistas derivadas** de los movimientos vigentes: cualquier decisión sobre el destino de los movimientos de una cuenta eliminada cambia esos históricos de forma retroactiva.
- Precedente de conservación del histórico: en tags (004/030) la eliminación no alcanza nunca a lo que tiene histórico (una tag con movimientos se desactiva, no se borra); en cuentas, 008 excluyó el borrado precisamente para no tocar el histórico.

**Granularidad** (constitución II): una única user story pequeña con valor propio — eliminar una cuenta y verla desaparecer del panel. No aplica excepción de agrupación.

## Clarifications

### Session 2026-12-06

- Q: ¿Qué ocurre con los **movimientos históricos** (y configs) de una cuenta al eliminarla? → A: **Borrado físico en cascada** (opción A): cuenta, configs, registros de meses y todos sus movimientos desaparecen definitivamente; los agregados históricos (`/summary`, `/annual`, informe anual) se recalculan sin ellos de forma retroactiva. Irreversible. Excepción consciente del precedente «el histórico siempre se conserva» de 008/004.
- Q: ¿**Qué cuentas** son eliminables? → A: **Cualquiera, incluida la común, sin guardas** (opción C) más allá de la confirmación explícita: máxima libertad, máxima responsabilidad — el usuario es único y responde de sus decisiones. Eliminar la común no toca los datos de las demás cuentas.
- Q: ¿El diálogo de confirmación debe mostrar recuentos reales de lo que se va a eliminar o basta un texto estático? → A: **Texto estático** (opción A): enumera cualitativamente el alcance (todos los movimientos, configs, miembro, recálculo de agregados, irreversibilidad) sin recuentos dinámicos leídos en servidor ni confirmación reforzada por tecleo del nombre; el panel sigue sin lecturas de datos por tarjeta (paridad 012).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Eliminar una cuenta para dejar de gestionarla (Priority: P1)

Como único usuario de la aplicación, quiero eliminar una cuenta existente desde el panel de cuentas, para dejar de gestionarla y que su tarjeta deje de darme ruido en el panel inicial, sin que ello rompa el resto de cuentas, vistas ni agregados.

**Why this priority**: Es la única historia de la feature y su razón de ser: hoy una cuenta que no se usa (o que ya no se quiere llevar) ocupa tarjeta y atención en el panel para siempre, porque 008 excluyó el borrado de su alcance y no existe vía alguna de retirarla.

**Independent Test**: Se puede probar eligiendo «Eliminar cuenta» en el menú ⋮ de una tarjeta del panel, confirmando el diálogo y verificando que la tarjeta desaparece sin recarga manual, que las demás cuentas conservan sus movimientos, configs y KPIs intactos, y que las vistas restantes (panel, importación, agregados) quedan coherentes con el borrado en cascada de FR-003.

**Acceptance Scenarios**:

1. **Given** el panel de cuentas, **When** abro el menú ⋮ de una tarjeta y elijo «Eliminar cuenta», **Then** se abre un diálogo de confirmación que explica sin ambigüedad el alcance: la cuenta desaparecerá para siempre **junto con todos sus movimientos, configuraciones y (en personales) su miembro**, y que la operación es irreversible.
2. **Given** el diálogo de confirmación abierto, **When** lo cancelo, **Then** no se elimina nada: la tarjeta sigue en el panel y sus datos permanecen intactos.
3. **Given** el diálogo de confirmación abierto, **When** lo confirmo, **Then** la tarjeta desaparece del panel sin recarga manual y la cuenta deja de aparecer en las superficies de selección (p. ej. el selector de cuenta de `/import`).
4. **Given** una cuenta ya eliminada, **When** navego a la URL directa de su página de cuenta, **Then** recibo una página de error clara de «cuenta no encontrada», no un error de aplicación.
5. **Given** otras cuentas con movimientos y configs, **When** elimino una cuenta distinta, **Then** las demás cuentas conservan íntegros sus movimientos, configuraciones, KPIs y agregados.
6. **Given** una cuenta con movimientos en varios meses/años, **When** la elimino y confirmo, **Then** sus movimientos desaparecen definitivamente (todos los meses, sin cherry-picking) y los agregados (`/summary`, `/annual`, informe anual) recalculan sus totales **sin** ellos, sin filas huérfanas ni descuadres entre vistas.
7. **Given** configs de aportación activas en cuentas personales, **When** elimino la **cuenta común** y confirmo, **Then** la cuenta común desaparece con todos sus movimientos y las cuentas personales conservan sus datos y configs operativos con sus reglas vigentes (sin guardas: el usuario desactiva las aportaciones con las herramientas existentes de 019 si deja de querer aportar).

---

### Edge Cases

- **Cancelar la confirmación**: ningún efecto; la tarjeta y sus datos quedan intactos (FR-002).
- **Cuenta con movimientos**: el borrado en cascada es uniforme para **todos sus meses/años** (sin cherry-picking) y definitivo; el diálogo de confirmación lo anuncia antes de actuar (FR-002/FR-003).
- **Cuenta con configs activas** (ingreso regular, aportación, ahorro — solo personales): se eliminan en la misma cascada (FR-005); jamás quedan configs huérfanas materializando sobre una cuenta desaparecida.
- **Eliminar la cuenta común con aportaciones activas**: permitido sin guardas (FR-004); las configs de aportación de las cuentas personales **no se tocan** — siguen materializando gastos propios con la etiqueta «Aportación Común» bajo sus reglas vigentes, apuntando conceptualmente a una cuenta desaparecida; es el usuario quien las desactiva con las herramientas existentes (019) si deja de querer aportar.
- **Atomicidad**: la cascada es todo-o-nada — o desaparece la cuenta con todo lo que cuelga de ella, o no desaparece nada; no existen estados intermedios (cuenta sin movimientos, configs huérfanas, miembro sin cuenta).
- **Irreversibilidad real**: sin papelera ni restauración; la confirmación explícita es la única protección. No existe «deshacer» en la feature ni se planifica.
- **Eliminar todas las cuentas / la última**: el panel MUST degradarse con un estado vacío claro, sin errores; el usuario asume conscientemente quedarse sin cuentas gestionables (no hay altas todavía).
- **URL directa a una cuenta eliminada** (enlace viejo, marcador): página de error clara «cuenta no encontrada» (FR-006), igual que un id inexistente hoy.
- **Id de cuenta inexistente o ya eliminada en la acción** (p. ej. doble envío): error claro sin efecto y sin crear estados corruptos.
- **El clic en ⋮ no navega**: la eliminación se dispara desde el menú ⋮ de la tarjeta, que nunca debe activar la navegación lanzadera de la tarjeta (misma salvaguarda de 020/008).
- **Aislamiento e2e**: la spec e2e nueva opera sin romper las combinaciones cuenta/mes que las demás specs esperan encontrar (convención del repo, BD determinista compartida con `workers: 1`). Como el borrado es global para la cuenta (afecta a todos los meses) y las 3 cuentas del seed sostienen specs existentes, el plan probablemente necesite una **cuenta sembrada adicional dedicada** a esta spec (con re-anclaje de las e2e que comprueban el contenido exacto del panel, p. ej. `panel-cuentas.spec.ts`); la alternativa de ordenar la spec al final del run es frágil. La decisión concreta es del plan.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (vía de eliminación en el panel)**: El sistema MUST permitir eliminar una cuenta existente desde el menú ⋮ de su tarjeta en el panel de cuentas (`/`), extendiendo el patrón 008/020 («el ⋮ es el hogar de las opciones de cuenta») con un ítem «Eliminar cuenta…». El ítem está disponible en las tarjetas de las cuentas alcanzadas por FR-004. El detalle visual (posición del ítem, separación de las opciones de config, iconografía) se congela en el ui-contract del plan.
- **FR-002 (confirmación explícita informada)**: La eliminación MUST exigir un diálogo de confirmación que describa sin ambigüedad el alcance real de la operación: la cuenta desaparecerá **definitivamente junto con todos sus movimientos, configuraciones y (en personales) su miembro**, los agregados históricos se recalcularán sin esos datos y **no habrá forma de deshacerlo**. Cancelar MUST no tener ningún efecto. La confirmación es explícita (botón de acción afirmativo distinto de la cancelación), operable por teclado y con foco gestionado por el diálogo. El contenido informativo del diálogo es un **texto estático** que enumera el alcance (decisión 2026-12-06): sin recuentos dinámicos de movimientos o meses —el panel no añade lecturas de datos por tarjeta (paridad con 012)— y sin confirmación reforzada por tecleo del nombre de la cuenta.
- **FR-003 (borrado físico en cascada)**: La eliminación confirmada MUST ser un **borrado físico en cascada, uniforme y atómico**: la cuenta, sus configs (ingreso regular, aportación, ahorro), sus registros de meses y **todos sus movimientos —de todos los meses y años, sin cherry-picking—** desaparecen definitivamente, junto con el miembro atribuido de una cuenta personal (FR-005). La cascada es todo-o-nada (sin estados intermedios) e **irreversible** (sin papelera ni restauración). Los agregados históricos (`/summary`, `/annual`, informe anual) recalculan a partir de ese momento **sin** los movimientos eliminados — un cambio retroactivamente visible que el diálogo de confirmación anuncia (FR-002). Es una excepción consciente y documentada del precedente «el histórico siempre se conserva» (008/004), decidida por el propietario el 2026-12-06.
- **FR-004 (alcance por tipo de cuenta)**: La eliminación MUST alcanzar a **cualquier cuenta, incluida la común, sin guardas adicionales** más allá de la confirmación explícita de FR-002 (decisión del propietario 2026-12-06: máxima libertad — el usuario es único y responde de sus decisiones). Eliminar la cuenta común MUST NOT tocar dato alguno de las demás cuentas: sus configs de aportación (019) y el resto de sus datos permanecen operativos con sus reglas vigentes (apuntan conceptualmente a una cuenta desaparecida; desactivarlas es decisión del usuario con las herramientas existentes).
- **FR-005 (miembro y configs en la cascada)**: Al eliminar una cuenta personal, su **miembro atribuido** y sus **configs** (ingreso regular, aportación, ahorro) MUST eliminarse en la misma cascada (FR-003): no puede quedar un miembro sin cuenta con presencia en la interfaz, ni una config operando sobre una cuenta desaparecida (sin materializaciones futuras de una cuenta eliminada). Eliminar una cuenta distinta MUST no tocar los miembros ni configs de las demás.
- **FR-006 (consistencia de vistas tras la eliminación)**: Tras una eliminación confirmada, el panel y las superficies de selección (importación) MUST reflejar la desaparición sin recarga manual; la URL directa de la página de la cuenta eliminada MUST mostrar un error claro de «cuenta no encontrada»; el resto de cuentas, sus KPIs y sus agregados MUST permanecer intactos, con los agregados globales recalculados exclusivamente por la desaparición de los movimientos de la cuenta eliminada (sin filas huérfanas ni descuadres entre vistas).
- **FR-007 (patrones de UI del repo)**: Los diálogos de la feature MUST seguir las convenciones del repositorio: montados dentro de la tarjeta estable del panel (excepción documentada del patrón «diálogos por fila», ya usada por 020/008), `useActionState` para el envío, toasts de resultado, revalidación tras el éxito, foco y operabilidad por teclado, y textos de error en español. El clic en ⋮ jamás dispara la navegación lanzadera de la tarjeta.
- **FR-008 (cobertura de tests)**: La feature MUST estar cubierta por tests de dominio/aplicación (reglas y guardas de la eliminación), de componente (diálogo de confirmación y menú), de action y por una spec e2e nueva (flujo crítico: eliminar una cuenta y verificar desaparición del panel, error claro en URL directa e integridad del resto), respetando el aislamiento cuenta/mes de las e2e existentes (constitución III) — incluyendo la elección de una cuenta cuyo destino no rompa las combinaciones que las demás specs esperan.
- **FR-009 (roadmap y documentación)**: Al completar la feature, el roadmap maestro MUST registrar la fila 037 como Completada (con nota de cierre), AGENTS.md MUST recoger la convención resultante (borrado físico en cascada de cuentas con confirmación explícita, alcance sin guardas) y la decisión de FR-003 — excepción consciente del precedente de conservación del histórico — MUST registrarse como **ADR**.

### Key Entities

- **Cuenta (existente, ampliada en su gestión)**: Agrupación con tipo (personal/común) y, en las personales, miembro atribuido. Gana la operación de eliminación desde el panel, con confirmación explícita y borrado físico en cascada (FR-003) de todo lo que cuelga de ella, alcanzando a cualquier cuenta (FR-004).
- **Miembro (existente)**: Persona de la unidad familiar, base de los desgloses por miembro y del nombre derivado de las cuentas personales. Se elimina en la cascada de su cuenta personal (FR-005); no tiene superficie propia sin cuenta.
- **Movimiento / configs (existentes)**: Se eliminan en la cascada de su cuenta (FR-003); los agregados (`/summary`, `/annual`, informe anual) son vistas derivadas y recalculan sin ellos por construcción.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Eliminar una cuenta toma menos de 30 segundos desde el panel y su tarjeta desaparece sin recarga manual.
- **SC-002**: Tras eliminar cualquier cuenta, el 100 % de los datos de las demás cuentas permanece intacto: movimientos, configs, KPIs y agregados numéricamente idénticos.
- **SC-003**: La eliminación es completa y atómica: de la cuenta eliminada no queda rastro en panel, páginas, selectores ni agregados (que recalculan sin sus movimientos), sin estados intermedios.
- **SC-004**: Ninguna eliminación ocurre sin confirmación explícita; cancelar nunca produce cambio alguno (verificable en tests y e2e).
- **SC-005**: Todas las suites (dominio, aplicación, componentes, actions, e2e existentes y la nueva) quedan en verde.

## Assumptions

- **Superficie**: la eliminación vive en el menú ⋮ de la tarjeta del panel (FR-001, patrón 008/020); la cuenta común ya tiene ⋮ (desde 008), así que ambas tarjetas ofrecen el ítem.
- **Miembro**: se elimina junto con su cuenta personal dentro de la cascada (FR-005, decisión cerrada 2026-12-06: toda su presencia en la UI fluye a través de la cuenta; no hay listas de miembros ni desgloses que tengan sentido sin ella).
- **Sin altas en esta feature**: la mitad «añadir» de 008 sigue aplazada; el caso real actual es retirar una de las cuentas existentes (las del seed) que no se gestiona. La combinación «eliminar la última cuenta» se degrada a estado vacío, no a error.
- **Sin «restaurar»**: la eliminación es definitiva; papelera, restauración y exportación previa de los datos quedan fuera de alcance (la confirmación explícita es la única protección).
- **Validación en servidor**: la acción de eliminar re-valida la existencia de la cuenta (id inexistente o ya eliminada → error claro), como el resto de actions del repo.
- **Seed**: sigue sembrando las 3 cuentas reales de la unidad familiar; el plan puede añadir una cuenta sembrada adicional dedicada al aislamiento de la e2e nueva (ver Edge Cases), con re-anclaje de las e2e que comprueban el contenido exacto del panel.
- **Dependencias**: da por construidos 012 (panel), 008/020 (menú ⋮ y diálogos de tarjeta), 018/019/021/023/033 (configs y materializaciones que cuelgan de las cuentas personales) y los agregados 006/009/015. No depende de features futuras.

## Out of Scope

- **Altas de miembros y cuentas** (mitad «añadir» de 008, sigue aplazada).
- **Reordenar tarjetas ni rediseño del panel** (decisión 2026-09-29 de 012 intacta).
- **Reasignar o transferir los movimientos** de la cuenta eliminada a otra cuenta (la cascada se aplica a la cuenta completa, sin cherry-picking ni migración de datos entre cuentas).
- **Papelera, restauración o exportación previa** de la cuenta o de sus datos (la eliminación es definitiva).
- **Borrado de miembros independiente** (sin cuenta de por medio) y **borrado selectivo de meses/configs** de una cuenta.
- **Multiusuario con credenciales, transferencias entre cuentas, regla de reparto** (alcance diferido del maestro).
- **Modo IA / automatización** de la eliminación (el «modo IA» anotado en 2026-11-07 queda al margen; esta feature es la vía manual).
