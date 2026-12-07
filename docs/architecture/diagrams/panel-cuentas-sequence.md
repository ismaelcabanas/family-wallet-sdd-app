# Secuencia — Panel de cuentas (feature 012)

Happy path: abrir `/` y entrar a una cuenta desde el panel de tarjetas. `/` es un lanzador (nombre + tipo, sin datos financieros) renderizado dinámicamente por petición (`await connection()`); lee `ListAccounts` y, desde 020/019, `GetRegularIncome` y `GetCommonContribution` por cada cuenta personal para hidratar el estado de los ítems del menú ⋮ de configuración.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant P as "/ page.tsx (server)"
    participant LA as ListAccounts
    participant GRI as GetRegularIncome (018)
    participant AR as "«port» AccountRepository"
    participant DB as DrizzleAccountRepository + libSQL
    participant A as "/accounts/[accountId] page.tsx (server, 011)"

    U->>P: GET / (p. ej. ?month= residual ignorado)
    P->>P: await connection() (cuentas actuales por petición)
    P->>LA: execute()
    LA->>AR: findAll()
    AR->>DB: select accounts join members order by id
    DB-->>LA: AccountDTO[]
    LA-->>P: AccountDTO[]
    P->>GRI: execute(AccountId) por cada cuenta personal (020)
    GRI-->>P: RegularIncomeDTO | null
    P->>P: render: GlobalNav(active=panel) + AccountCardGrid(accounts, regularIncomes)
    P-->>U: HTML del panel (sin datos financieros; ⋮ solo en personales desde 020)
    U->>P: clic en la tarjeta «Cuenta de Miembro B»
    P-->>U: navegación a /accounts/2 (Link, sin ?month=)
    U->>A: GET /accounts/2 (mes actual por defecto, 011)
    A-->>U: página de la cuenta (stepper, [personales: KPIs del mes], listado agrupado; sin balance ni cierre desde 025) con GlobalNav(active=panel, month)
```

Notas (decisiones de 012, `specs/012-panel-cuentas/research.md`):

- **`await connection()`**: sin ella, Next 16 prerenderizaría el panel en build y congelaría las cuentas (research §3). La página no lee `searchParams`: `/?month=` residual se ignora por diseño.
- **`GlobalNav({ active, month? })` de servidor renderizada por cada página** (no en `layout.tsx`): los layouts no reciben `searchParams` y la variante cliente exigiría `<Suspense>` (research §1). Propaga el mes visible; `/annual` pasa `${year}-01` (paridad con su antiguo nav local).
- **`AccountCardGrid`**: proyección de `AccountDTO` sin cálculo (FR-002); el destino `/accounts/{id}` va sin `?month=` porque la página de cuenta aplica su mes actual por defecto. Desde 020 es client component: el estado del ítem del menú se deriva del prop `regularIncomes` (función pura `regularIncomeMenuStatus`), nunca se consulta desde el cliente.

## Variante — configurar el ingreso regular desde la tarjeta (feature 020)

Happy path de 020: el menú ⋮ de la tarjeta de una cuenta personal abre el diálogo de configuración del ingreso regular (el mismo de 018) y la posterior consulta de la página de la cuenta materializa el ingreso exactamente una vez (base: `specs/020-menu-configuracion-cuenta/plan.md` §Diagramas de diseño).

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario (miembro)
    participant P as "/ page.tsx (server)"
    participant G as AccountCardGrid (client)
    participant M as Menú ⋮ (Radix)
    participant D as RegularIncomeConfigDialog (client)
    participant A as configureRegularIncome (action)
    participant UC as ConfigureRegularIncome (aplicación, intacto)
    participant AP as "/accounts/[accountId] page.tsx"
    participant MRI as MaterializeRegularIncomes (intacto)

    U->>P: GET /
    P->>UC2: GetRegularIncome por cada cuenta personal (2 SELECT)
    P-->>G: accounts + regularIncomes (props)
    U->>M: ⋮ «Configuración de Cuenta de Miembro A»
    M-->>U: ítem «Ingreso regular · Sin configurar»
    U->>M: selecciona el ítem (menú cierra; no navega)
    G->>D: monta {configOpen ? diálogo : null} — instancia fresca de useActionState
    U->>D: 2.000,00 € · día 1 · nota vacía → «Guardar» (intent save)
    D->>A: FormData { accountId, amount, dayOfMonth, note, intent }
    A->>UC: execute({ …, currentMonth })
    UC-->>A: RegularIncomeDTO (activa)
    A->>A: revalidatePath("/", "layout") → re-render RSC de /
    A-->>D: { status: "success", message: "Ingreso regular guardado" }
    D-->>U: toast «Ingreso regular guardado» + cierre
    Note over G: al reabrir ⋮, el ítem muestra «Activa» (prop revalidado)
    U->>AP: GET /accounts/1 (mes en curso)
    AP->>MRI: ensureForAccountAndMonth(accountId, month, currentMonth) — antes de leer (ADR 0016)
    AP-->>U: listado del mes con el ingreso materializado exactamente 1 (comportamiento 018 intacto)
```

Notas de la variante (decisiones de 020, `specs/020-menu-configuracion-cuenta/research.md`):

- **Patrón stretched-link**: el `<Link>` de la tarjeta se estira con `after:inset-0` y el trigger ⋮ queda por encima (`relative z-10`): el clic en ⋮ nunca navega y el resto de la tarjeta sí; HTML válido (el botón no está dentro del `<a>`).
- **El menú solo donde hay opciones**: hoy únicamente cuentas personales (ítems «Ingreso regular» y «Aportación»); es el hogar de las opciones de cuenta.
- **Diálogo por tarjeta** (excepción consciente de «diálogos por fila»): el catálogo de cuentas es estable, no desaparece tras `revalidatePath`; instancia fresca de `useActionState` por apertura (patrón 014/018).
- **La página de cuenta es vista operativa (025)**: stepper + KPIs (personales) + listado; la materialización sigue disparándose solo allí, antes del `Promise.all` (ADR 0016); la configuración ya no vive en ella.

## Variante — configurar la aportación común desde la tarjeta (feature 019)

Espejo de la variante de 020 con el segundo ítem del menú ⋮: `/` lee además `GetCommonContribution` por cada cuenta personal (mismo bucle serial que `GetRegularIncome`) y pasa `commonContributions` como prop a `AccountCardGrid`. El ítem «Aportación» (bajo «Ingreso regular») muestra su estado vía la función pura `commonContributionMenuStatus(contribution, regularIncome)` — «Requiere ingreso regular» (deshabilitado, sin diálogo) / «Sin configurar» / «Activa» / «Desactivada» — y abre `CommonContributionConfigDialog` dentro de la tarjeta (misma excepción documentada). El diálogo guarda vía `configureCommonContribution` (Zod + intents `save`/`deactivate`, `revalidatePath("/", "layout")`) y la posterior consulta de la página de la cuenta materializa el gasto propio exactamente una vez (`MaterializeCommonContributions` tras `MaterializeRegularIncomes`; secuencia completa en [aportacion-comun-secuencia.md](./aportacion-comun-secuencia.md), ADR 0017).

## Variante — renombrar desde la tarjeta (feature 008)

Desde 008 el ⋮ existe en las **3 tarjetas**: en las personales «Renombrar miembro» es el primer ítem (identidad antes que configuración) y la común gana ⋮ con único ítem «Renombrar cuenta». El nombre mostrado de una cuenta personal es siempre el derivado «Cuenta de {miembro}» (`personalAccountDisplayName` aplicada en `DrizzleAccountRepository.findAll` → `AccountDTO.name`, ADR 0020); la UI jamás lo concatena.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario (propietario)
    participant G as AccountCardGrid (client)
    participant M as Menú ⋮ personal
    participant D as RenameMemberDialog (client)
    participant A as renameMember (action)
    participant UC as RenameMember (aplicación)
    participant Port as "«port» MemberRepository"
    participant Dom as Member.rename (dominio)
    participant DB as DrizzleMemberRepository + libSQL

    U->>G: GET / (tarjeta «Cuenta de Miembro A»)
    U->>M: ⋮ «Configuración de Cuenta de Miembro A»
    M-->>U: ítem «Renombrar miembro» (primero)
    U->>M: selecciona (menú cierra; no navega)
    G->>D: monta {renameOpen ? diálogo : null} — useActionState fresco
    U->>D: «Isma» → «Guardar»
    D->>A: FormData { memberId, name: "Isma" }
    A->>A: Zod (trim, min 1)
    A->>UC: execute({ id, name: "Isma" })
    UC->>Port: findById(id)
    Port-->>UC: Member(«Miembro A»)
    UC->>Dom: member.rename("Isma") → nueva instancia validada
    UC->>Port: findByName("Isma") (nocase)
    Port-->>UC: null (sin duplicado)
    UC->>Port: update(renamed)
    Port->>DB: UPDATE members SET name='Isma' WHERE id=… (carrera → DuplicateMemberNameError)
    DB-->>UC: Member(«Isma») — accounts/movimientos intactos
    UC-->>A: Member
    A->>A: revalidatePath("/", "layout") → re-render de /, cuenta, /summary, /annual
    A-->>D: { status: "success", message: "Miembro renombrado" }
    D-->>U: toast «Miembro renombrado» + cierre
    Note over G: la tarjeta muestra el derivado «Cuenta de Isma» (AccountDTO.name del re-render;<br/>sin escritura sobre accounts — FR-004); balances y notas históricas intactos
```

Notas de la variante (decisiones de 008, `specs/008-gestion-cuentas-miembros/`):

- **Diálogo por tarjeta** (misma excepción de 020): catálogo estable, instancia fresca por apertura, input controlado anti-reset de React 19 (patrón 004).
- **Renombrar la cuenta común** (`RenameAccount`) es la misma secuencia contra `AccountRepository`/`Account.rename`, con las guardas extra `AccountNotRenamableError` (personal) y duplicado consultando solo nombres almacenados (las personales, con NULL, nunca matchean).
- **Sin escrituras en cascada**: renombrar no toca `accounts` (personales a NULL desde la migración `0007`), movimientos, tags, configs ni balances; la propagación a vistas es por revalidación de layout.

## Variante — eliminar la cuenta desde la tarjeta (feature 037)

Happy path de 037: el último ítem del menú ⋮ de **ambos** menús (personal y común, separado por `DropdownMenuSeparator`, `variant="destructive") abre `DeleteAccountDialog`, cuya confirmación dispara el borrado físico en cascada dentro de una única transacción (ADR 0026). El **diálogo se monta a nivel del grid** — no dentro de la tarjeta, como los diálogos de renombrado/config — porque la propia tarjeta desaparece en el commit de la revalidación y un diálogo anclado a ella perdería el estado de `useActionState` (toast y cierre nunca llegarían; convención «Diálogos por fila»).

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario (propietario)
    participant G as AccountCardGrid (client)
    participant M as Menú ⋮ (Radix)
    participant D as DeleteAccountDialog (client, nivel grid)
    participant A as deleteAccount (action)
    participant UC as DeleteAccount (aplicación)
    participant Port as "«port» AccountRepository"
    participant DB as DrizzleAccountRepository + libSQL (tx)

    U->>G: GET / (tarjeta «Cuenta de Miembro C»)
    U->>M: ⋮ «Configuración de Cuenta de Miembro C»
    M-->>U: … config 018/019/023 · separador · «Eliminar cuenta…» (último, destructivo)
    U->>M: selecciona (menú cierra; no navega)
    G->>D: setDeleteTarget(account) — diálogo montado a nivel del grid (no en la tarjeta)
    D-->>U: texto estático por account.type (alcance + irreversibilidad, sin recuentos)
    U->>D: «Eliminar» (form + hidden accountId)
    D->>A: deleteAccount(prevState, formData)
    A->>A: Zod accountId (falla → error genérico, sin tocar nada)
    A->>UC: execute(AccountId)
    UC->>Port: findById(id)
    Port-->>UC: Account (null → AccountNotFoundError → error + revalidación: doble envío idempotente)
    UC->>Port: deleteCascade(account)
    Port->>DB: db.transaction (todo-o-nada):
        DB->>DB: DELETE movements (account_id)
        DB->>DB: DELETE regular_income_months → regular_incomes
        DB->>DB: DELETE common_contribution_months → common_contributions
        DB->>DB: DELETE savings_allocation_months → savings_allocations
        DB->>DB: DELETE accounts (id)
        DB->>DB: DELETE members (memberId — solo personal)
    DB-->>UC: void
    UC-->>A: void
    A->>A: revalidatePath("/", "layout")
    A-->>D: { status: "success", message: "Cuenta eliminada" }
    D-->>U: toast «Cuenta eliminada» + cierre
    Note over G: la tarjeta desaparece del panel sin recarga (revalidación en el mismo commit);<br/>URL directa → 404, selector de /import y agregados la reflejan (vistas derivadas)
```

Notas de la variante (decisiones de 037, `specs/037-eliminar-cuenta/`, ADR 0026):

- **Orden SQL congelado en el adaptador**: los `*_months` se borran explícitamente antes que su config (independiente del `PRAGMA foreign_keys` del driver); los enlaces blandos `movement_id` desaparecen con su fila de registro; todas las condiciones acotan por `account_id`/`id` (aislamiento del resto de cuentas).
- **Sin guardas de negocio** (FR-004, decisión del propietario): cualquier cuenta, incluida la común; la única validación es la existencia (`AccountNotFoundError`, re-validada por envío).
- **Revalidación también en el camino `AccountNotFoundError`**: el doble envío sobre una tarjeta obsoleta hace desaparecer la tarjeta aunque la action «falle» (paridad `delete-movement`).
- **e2e con cuenta sacrificial SQL** («Miembro C» × `2027-08`, creada en `beforeAll` y desmontada con teardown idempotente en `afterAll`): las 26 specs existentes no se re-anclan — la cuenta solo existe durante `eliminar-cuenta.spec.ts`.
