# Feature Specification: Eliminación de cuentas

**Feature Branch**: `feature/037-eliminar-cuenta`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Como usuario quiero eliminar una cuenta existente para dejar de gestionarla y que me quite ruido del panel/dashboard inicial"

**Fuente**: Petición del propietario (2026-12-06). Recoge la mitad «borrado» que `008-gestion-cuentas-miembros` dejó explícitamente fuera de alcance (su FR-005 y su Out of Scope: «Borrado, desactivación o archivado de miembros y cuentas… el histórico siempre se conserva»), ahora reclamada por una motivación concreta: retirar del panel inicial las cuentas que no se usan.

**Contexto relevante (features completadas)**:

- `012-panel-cuentas`: `/` es el panel con tarjetas lanzadera por cuenta (nombre + etiqueta de tipo, sin datos financieros). El «ruido» que motiva la feature es exactamente la tarjeta de una cuenta que ya no se quiere gestionar.
- `008-gestion-cuentas-miembros` + `020-menu-configuracion-cuenta`: el menú ⋮ de la tarjeta es el **hogar de las opciones de cuenta** (renombrar miembro/cuenta, ingreso regular, aportación, ahorro); la cuenta común tiene ⋮ con «Renombrar cuenta». La eliminación se integra ahí.
- **No existe vía de altas de cuentas** (la mitad «añadir» de 008 sigue aplazada): las cuentas vigentes nacen del seed (2 personales + 1 común). El caso de uso real de hoy es retirar una de las cuentas existentes que no se gestiona.
- De cada cuenta cuelgan: sus **movimientos** (todas), sus **configs** — ingreso regular (018), aportación (019), ahorro (23/033) solo en personales — y, en las personales, el **miembro atribuido** (nombre de la tarjeta derivado «Cuenta de {miembro}»).
- Los agregados (`/summary`, `/annual`, informe anual, KPIs de la página de cuenta) son **vistas derivadas** de los movimientos vigentes: cualquier decisión sobre el destino de los movimientos de una cuenta eliminada cambia esos históricos de forma retroactiva.
- Precedente de conservación del histórico: en tags (004/030) la eliminación no alcanza nunca a lo que tiene histórico (una tag con movimientos se desactiva, no se borra); en cuentas, 008 excluyó el borrado precisamente para no tocar el histórico.

**Granularidad** (constitución II): una única user story pequeña con valor propio — eliminar una cuenta y verla desaparecer del panel. No aplica excepción de agrupación.

## Clarifications

### Pendientes (a cerrar antes o durante `/speckit.clarify`)

- Q: ¿Qué ocurre con los **movimientos históricos** (y configs) de una cuenta al eliminarla? → A: pendiente (ver FR-003). Opciones: borrado físico en cascada; guarda «solo sin movimientos»; archivo/ocultar conservando el histórico en los agregados.
- Q: ¿**Qué cuentas** son eliminables? → A: pendiente (ver FR-004). Opciones: solo personales; también la común (con o sin guardas adicionales).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Eliminar una cuenta para dejar de gestionarla (Priority: P1)

Como único usuario de la aplicación, quiero eliminar una cuenta existente desde el panel de cuentas, para dejar de gestionarla y que su tarjeta deje de darme ruido en el panel inicial, sin que ello rompa el resto de cuentas, vistas ni agregados.

**Why this priority**: Es la única historia de la feature y su razón de ser: hoy una cuenta que no se usa (o que ya no se quiere llevar) ocupa tarjeta y atención en el panel para siempre, porque 008 excluyó el borrado de su alcance y no existe vía alguna de retirarla.

**Independent Test**: Se puede probar eligiendo «Eliminar cuenta» en el menú ⋮ de una tarjeta del panel, confirmando el diálogo y verificando que la tarjeta desaparece sin recarga manual, que las demás cuentas conservan sus movimientos, configs y KPIs intactos, y que las vistas restantes (panel, importación, agregados) quedan coherentes con la semántica de datos elegida en FR-003.

**Acceptance Scenarios**:

1. **Given** el panel de cuentas, **When** abro el menú ⋮ de una tarjeta y elijo «Eliminar cuenta», **Then** se abre un diálogo de confirmación que explica sin ambigüedad el alcance de lo que va a ocurrir (según FR-003) y exige una confirmación explícita.
2. **Given** el diálogo de confirmación abierto, **When** lo cancelo, **Then** no se elimina nada: la tarjeta sigue en el panel y sus datos permanecen intactos.
3. **Given** el diálogo de confirmación abierto, **When** lo confirmo, **Then** la tarjeta desaparece del panel sin recarga manual y la cuenta deja de aparecer en las superficies de selección (p. ej. el selector de cuenta de `/import`).
4. **Given** una cuenta ya eliminada, **When** navego a la URL directa de su página de cuenta, **Then** recibo una página de error clara de «cuenta no encontrada», no un error de aplicación.
5. **Given** otras cuentas con movimientos y configs, **When** elimino una cuenta distinta, **Then** las demás cuentas conservan íntegros sus movimientos, configuraciones, KPIs y agregados.
6. **Given** la semántica de datos cerrada en FR-003, **When** consulto los agregados (`/summary`, `/annual`, informe anual) tras eliminar una cuenta **con movimientos**, **Then** los totales reflejan exactamente la semántica decidida (los movimientos desaparecen de los cálculos, o se conservan, según FR-003) sin descuadres ni filas huérfanas.

---

### Edge Cases

- **Cancelar la confirmación**: ningún efecto; la tarjeta y sus datos quedan intactos (FR-002).
- **Cuenta con configs activas** (ingreso regular, aportación, ahorro — solo personales): las configs se retiran junto con la cuenta (FR-005); su destino sigue la misma semántica que FR-003 y jamás quedan huérfanas operando sobre una cuenta inexistente.
- **Cuenta con movimientos**: el tratamiento es uniforme para todos sus meses/años (sin cherry-picking) y es el decidido en FR-003; el diálogo de confirmación lo anuncia con claridad antes de actuar.
- **Eliminar la cuenta común**: alcance decidido en FR-004; si se permite y existen configs de aportación activas en cuentas personales, la feature MUST definir su guarda o consecuencia (FR-004).
- **Eliminar todas las cuentas / la última**: el panel MUST degradarse con un estado vacío claro, sin errores; el usuario asume conscientemente quedarse sin cuentas gestionables (no hay altas todavía).
- **URL directa a una cuenta eliminada** (enlace viejo, marcador): página de error clara «cuenta no encontrada» (FR-006), igual que un id inexistente hoy.
- **Id de cuenta inexistente o ya eliminada en la acción** (p. ej. doble envío): error claro sin efecto y sin crear estados corruptos.
- **El clic en ⋮ no navega**: la eliminación se dispara desde el menú ⋮ de la tarjeta, que nunca debe activar la navegación lanzadera de la tarjeta (misma salvaguarda de 020/008).
- **Aislamiento e2e**: la spec e2e nueva opera sobre su propia combinación cuenta/mes sin colisionar con las existentes (convención del repo); al eliminar una cuenta del estado compartido, debe elegirse una cuenta cuyo borrado no rompa las combinaciones que las demás specs esperan encontrar.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (vía de eliminación en el panel)**: El sistema MUST permitir eliminar una cuenta existente desde el menú ⋮ de su tarjeta en el panel de cuentas (`/`), extendiendo el patrón 008/020 («el ⋮ es el hogar de las opciones de cuenta») con un ítem «Eliminar cuenta…». El ítem está disponible en las tarjetas de las cuentas alcanzadas por FR-004. El detalle visual (posición del ítem, separación de las opciones de config, iconografía) se congela en el ui-contract del plan.
- **FR-002 (confirmación explícita informada)**: La eliminación MUST exigir un diálogo de confirmación que describa sin ambigüedad el alcance real de la operación según FR-003 — qué desaparece para siempre y qué ocurre con los movimientos y configs de la cuenta — con la advertencia de irreversibilidad cuando aplique. Cancelar MUST no tener ningún efecto. La confirmación es explícita (botón de acción afirmativo distinto de la cancelación), operable por teclado y con foco gestionado por el diálogo.
- **FR-003 (semántica de datos de la cuenta eliminada)**: El sistema MUST aplicar una única semántica uniforme para los **movimientos** y **configs** de la cuenta eliminada: [NEEDS CLARIFICATION: destino de los datos históricos — (A) borrado físico en cascada: cuenta, configs y movimientos desaparecen definitivamente y los agregados históricos se recalculan sin ellos; (B) guarda de seguridad: solo eliminable si no tiene movimientos (la config se retira con la cuenta); una cuenta con histórico no es eliminable y el error lo explica; (C) archivo: la cuenta desaparece del panel y de la gestión pero su histórico sigue computando en los agregados, con reactivación posible. La elección impacta alcance, riesgo de pérdida de datos y las vistas agregadas.]
- **FR-004 (alcance por tipo de cuenta)**: La eliminación MUST acotarse a: [NEEDS CLARIFICATION: qué cuentas son eliminables — (A) solo cuentas personales; (B) cualquier cuenta, incluida la común, con guarda si hay configs de aportación activas en las personales; (C) cualquier cuenta, incluida la común, sin guardas adicionales más allá de la confirmación. La cuenta común es estructural del producto (la aportación de 019 «va» a ella conceptualmente), por lo que su eliminación admite interpretaciones distintas.]
- **FR-005 (miembro y configs sin huérfanos)**: Al retirar una cuenta personal, su **miembro atribuido** y sus **configs** (ingreso regular, aportación, ahorro) MUST retirarse con ella bajo la misma semántica de FR-003: no puede quedar un miembro sin cuenta con presencia en la interfaz, ni una config operando sobre una cuenta desaparecida (sin materializaciones futuras de una cuenta eliminada).
- **FR-006 (consistencia de vistas tras la eliminación)**: Tras una eliminación confirmada, el panel y las superficies de selección (importación) MUST reflejar la desaparición sin recarga manual; la URL directa de la página de la cuenta eliminada MUST mostrar un error claro de «cuenta no encontrada»; el resto de cuentas, sus KPIs y sus agregados MUST permanecer intactos y coherentes con la semántica de FR-003 (sin filas huérfanas ni descuadres entre vistas).
- **FR-007 (patrones de UI del repo)**: Los diálogos de la feature MUST seguir las convenciones del repositorio: montados dentro de la tarjeta estable del panel (excepción documentada del patrón «diálogos por fila», ya usada por 020/008), `useActionState` para el envío, toasts de resultado, revalidación tras el éxito, foco y operabilidad por teclado, y textos de error en español. El clic en ⋮ jamás dispara la navegación lanzadera de la tarjeta.
- **FR-008 (cobertura de tests)**: La feature MUST estar cubierta por tests de dominio/aplicación (reglas y guardas de la eliminación), de componente (diálogo de confirmación y menú), de action y por una spec e2e nueva (flujo crítico: eliminar una cuenta y verificar desaparición del panel, error claro en URL directa e integridad del resto), respetando el aislamiento cuenta/mes de las e2e existentes (constitución III) — incluyendo la elección de una cuenta cuyo destino no rompa las combinaciones que las demás specs esperan.
- **FR-009 (roadmap y documentación)**: Al completar la feature, el roadmap maestro MUST registrar la fila 037 como Completada (con nota de cierre de la semántica elegida), y AGENTS.md MUST recoger la convención resultante (p. ej. destino de datos al eliminar una cuenta, guardas); si la semántica de FR-003 constituye una decisión arquitectónica (p. ej. borrado en cascada de histórico), MUST registrarse como ADR.

### Key Entities

- **Cuenta (existente, ampliada en su gestión)**: Agrupación con tipo (personal/común) y, en las personales, miembro atribuido. Gana la operación de eliminación desde el panel, con confirmación explícita y una semántica de datos única (FR-003) para todo lo que cuelga de ella.
- **Miembro (existente)**: Persona de la unidad familiar, base de los desgloses por miembro y del nombre derivado de las cuentas personales. Se retira junto con su cuenta personal al eliminarla (FR-005); no tiene superficie propia sin cuenta.
- **Movimiento / configs (existentes)**: Su destino al eliminar la cuenta es el objeto de FR-003; los agregados (`/summary`, `/annual`, informe anual) son vistas derivadas y quedan coherentes por construcción con esa decisión.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Eliminar una cuenta toma menos de 30 segundos desde el panel y su tarjeta desaparece sin recarga manual.
- **SC-002**: Tras eliminar cualquier cuenta, el 100 % de los datos de las demás cuentas permanece intacto: movimientos, configs, KPIs y agregados numéricamente idénticos.
- **SC-003**: La coherencia entre panel, páginas de cuenta, importación y agregados tras una eliminación es verificable y sin estados intermedios (nada «a medias»: o la cuenta y sus datos están, o no están, según FR-003).
- **SC-004**: Ninguna eliminación ocurre sin confirmación explícita; cancelar nunca produce cambio alguno (verificable en tests y e2e).
- **SC-005**: Todas las suites (dominio, aplicación, componentes, actions, e2e existentes y la nueva) quedan en verde.

## Assumptions

- **Superficie**: la eliminación vive en el menú ⋮ de la tarjeta del panel (FR-001, patrón 008/020); la cuenta común ya tiene ⋮ (desde 008), así que ambas tarjetas pueden ofrecer el ítem sujeto a FR-004.
- **Miembro**: se retira junto con su cuenta personal (FR-005, decisión por defecto razonada: toda su presencia en la UI fluye a través de la cuenta; no hay listas de miembros ni desgloses que tengan sentido sin ella).
- **Sin altas en esta feature**: la mitad «añadir» de 008 sigue aplazada; el caso real actual es retirar una de las cuentas existentes (las del seed) que no se gestiona. La combinación «eliminar la última cuenta» se degrada a estado vacío, no a error.
- **Sin «restaurar»** salvo que la semántica de FR-003 sea el archivo (C), en cuyo caso la reactivación es parte del alcance con paridad del patrón 004 (desactivar/reactivar tags).
- **Validación en servidor**: la acción de eliminar re-valida la existencia y alcanzabilidad de la cuenta (id inexistente → error claro), como el resto de actions del repo.
- **Seed sin cambios**: el seed sigue creando las 3 cuentas; la eliminación es una operación del usuario sobre datos ya sembrados.
- **Dependencias**: da por construidos 012 (panel), 008/020 (menú ⋮ y diálogos de tarjeta), 018/019/021/023/033 (configs y materializaciones que cuelgan de las cuentas personales) y los agregados 006/009/015. No depende de features futuras.

## Out of Scope

- **Altas de miembros y cuentas** (mitad «añadir» de 008, sigue aplazada).
- **Reordenar tarjetas ni rediseño del panel** (decisión 2026-09-29 de 012 intacta).
- **Reasignar o transferir los movimientos** de la cuenta eliminada a otra cuenta (la semántica de FR-003 se aplica a la cuenta completa, sin cherry-picking ni migración de datos entre cuentas).
- **Borrado de miembros independiente** (sin cuenta de por medio) y **borrado selectivo de meses/configs** de una cuenta.
- **Multiusuario con credenciales, transferencias entre cuentas, regla de reparto** (alcance diferido del maestro).
- **Modo IA / automatización** de la eliminación (el «modo IA» anotado en 2026-11-07 queda al margen; esta feature es la vía manual).
