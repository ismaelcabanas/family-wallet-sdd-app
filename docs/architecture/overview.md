# Visión General de la Arquitectura — Family Wallet

Documento de referencia técnica para la arquitectura Hexagonal (Ports & Adapters) + DDD Táctico en un monolito Next.js (App Router) utilizando Drizzle ORM y TypeScript. La UI se construye con Tailwind CSS + shadcn/ui (ADR 0005).

---

## 1. Mapeo de Capas y Estructura de Directorios

El código reside en `src/` organizado por capas concéntricas aisladas:

```text
src/
├── domain/                      <-- NÚCLEO: Dominio Puro (Sin dependencias externas)
│   ├── shared/
│   │   ├── DomainError.ts       <-- Excepción base de dominio
│   │   └── calendar.ts          <-- lastDayOfMonth(month): función pura de calendario (018)
│   ├── member/
│   │   ├── Member.ts            <-- Entidad
│   │   ├── MemberId.ts          <-- Value Object (ID con brand)
│   │   └── MemberErrors.ts
│   ├── account/
│   │   ├── Account.ts           <-- Entidad (invariante memberId según type)
│   │   ├── AccountId.ts · AccountType.ts
│   │   └── AccountErrors.ts
│   ├── movement/                <-- Raíz del agregado principal
│   │   ├── Movement.ts          <-- Factory create/recreate/rehydrate, inmutable (ADR 0011)
│   │   ├── Money.ts             <-- VO céntimos enteros (ADR 0007)
│   │   ├── MonthlyClosure.ts    <-- VO cierre mensual calculado (ADR 0010)
│   │   ├── GlobalMonthlySummary.ts <-- VO resumen global del mes: compone MonthlyClosure + desglose por miembro (ADR 0012)
│   │   ├── AnnualIncomeStatement.ts <-- VO cuenta de resultados anual: compone 12 GlobalMonthlySummary + ingresos por miembro + saldo acumulado + medias /12 (ADR 0013)
│   │   ├── MovementId.ts · MovementType.ts · ExpenseNature.ts
│   │   ├── MovementErrors.ts    <-- InvalidMoneyError, InvalidMovementError, MovementNotFoundError
│   │   └── *.test.ts            <-- Tests co-localizados junto al SUT
│   ├── tag/
│   │   ├── Tag.ts                <-- Entidad congelada; +rename/withStatus desde 004 (rename conserva id/slug/status — ADR 0018); +categoryId obligatoria y moveToCategory desde 026 (ADR 0022)
│   │   ├── TagId.ts · TagStatus.ts
│   │   ├── TagSlug.ts            <-- deriveTagSlug(name): re-exporta deriveSlug de shared/slug.ts desde 026 (ADR 0015/0022)
│   │   ├── SystemTags.ts          <-- CONTRIBUTION_TAG_SLUG + isProtectedTagSlug: protección por slug de etiquetas de sistema (004, ADR 0018; 019 importa la constante)
│   │   └── TagErrors.ts         <-- DuplicateTagNameError (lanzado desde 017), InactiveTagError, ProtectedTagError (004), ...
│   ├── tag-category/            <-- 026 (ADR 0022)
│   │   ├── TagCategory.ts       <-- Entidad congelada (create/rehydrate/rename; slug inmutable)
│   │   ├── TagCategoryId.ts     <-- VO brand espejo de TagId
│   │   ├── DefaultCategory.ts   <-- DEFAULT_CATEGORY_SLUG="general" + isDefaultCategorySlug (espejo de SystemTags)
│   │   └── TagCategoryErrors.ts <-- Invalid/Duplicate/NotFound/Protected/NotEmpty CategoryError (5 errores, mensajes ES congelados)
│   └── regular-income/          <-- 018 (ADR 0016)
│       ├── RegularIncome.ts     <-- Entidad ingreso regular (update/deactivate/activate, dueDateForMonth con clamp a lastDayOfMonth)
│       ├── RegularIncomeId.ts
│       └── RegularIncomeErrors.ts <-- InvalidRegularIncomeError, SharedAccountIncomeError, RegularIncomeNotFoundError
 │   └── common-contribution/     <-- 019 (ADR 0017)
 │       ├── CommonContribution.ts <-- Entidad aportación (ciclo espejo de RegularIncome; dueDateForMonth = día 1 fijo)
 │       ├── ContributionPercentage.ts <-- VO puntos base 1–10 000; appliedToCents half-up entero floor((cents×bp+5 000)/10 000)
 │       ├── CommonContributionId.ts
 │       └── CommonContributionErrors.ts <-- InvalidCommonContributionError, SharedAccountContributionError, CommonContributionNotFoundError, MissingRegularIncomeError
 │   └── savings/                 <-- 023 (apartado informativo, sin movimiento)
 │       ├── SavingsAllocation.ts <-- Entidad ahorro por miembro (ciclo espejo de CommonContribution SIN dueDateForMonth: no hay movimiento)
 │       ├── SavingsPercentage.ts <-- VO entero 1–100 (sin puntos base; decimales irrepresentables); appliedToCents half-up floor((cents×pct+50)/100)
 │       ├── SavingsAllocationId.ts
 │       └── SavingsAllocationErrors.ts <-- InvalidSavingsAllocationError, SharedAccountSavingsError, SavingsAllocationNotFoundError, MissingRegularIncomeError (propia del módulo)
│
├── application/                 <-- ORQUESTACIÓN: Casos de Uso y PUERTOS (depende solo de domain)
│   ├── movement/
│   │   ├── CreateMovement.ts    <-- Caso de uso (reglas FR-005/FR-006)
│   │   ├── UpdateMovement.ts    <-- findById -> recreate (preserva id/createdAt) -> update (ADR 0011)
│   │   ├── DeleteMovement.ts    <-- findById -> delete físico (ADR 0011)
│   │   ├── BulkRetagMovements.ts <-- Reasignación masiva de etiqueta (029, ADR 0023): deduplica ids (vacío → InvalidMovementError), valida destino (existe+activa, semántica resolveTagId; protegida → ProtectedTagError) → retagMovements → {updatedCount, skippedCount}
│   │   ├── movement-inputs.ts   <-- Resolutores de naturaleza y tag única (sin default desde 014) compartidos por alta y edición
│   │   ├── ListMovements.ts     <-- Query mes+cuenta
│   │   ├── GetMonthlyClosure.ts <-- Query cierre del mes vía puerto + VO (ADR 0010)
│   │   ├── GetGlobalMonthlySummary.ts <-- Query resumen global del mes: listByMonth + findAll vía puertos + VO (ADR 0012)
 │   │   ├── GetAnnualIncomeStatement.ts <-- Query cuenta de resultados anual: listByYear + cuentas + miembros vía puertos + VO (ADR 0013)
│   │   ├── GetAnnualAccumulatedSavings.ts <-- Query KPI «Ahorro acumulado» del año (035): listByYearAndAccount + findDeductedMonthsOfYear en paralelo → 12× MonthlyClosure.fromMovements + netMonthBalanceCents (solo lectura, sin materializar)
│   │   ├── net-month-balance.ts <-- Helper puro compartido de la fórmula condicional 033 del «Saldo del mes» (035): monthBalance − (backedByMovement ? 0 : amountCents); lo consumen la página y GetAnnualAccumulatedSavings
│   │   ├── dto.ts               <-- CreateMovementDTO, UpdateMovementDTO, MovementDTO, AccountDTO (con memberId), TagDTO, MonthlyClosureDTO, GlobalMonthlySummaryDTO, AnnualIncomeStatementDTO, BulkRetagInputDTO/BulkRetagResultDTO (029), AnnualAccumulatedSavingsDTO (035)
│   │   └── MovementRepository.ts<-- PUERTO DE SALIDA (interfaz; incluye listByMonth y listByYear, ADR 0012/0013; listByYearAndAccount espejo año+cuenta desde 035; sumSharedExpenseCents desde 021, ADR 0019; retagMovements operación masiva UPDATE único con pertenencia cuenta+mes en el WHERE desde 029, ADR 0023)
│   ├── account/
│   │   ├── AccountRepository.ts <-- PUERTO (findAll/findById/findByName/update; getBalance jubilado en 025, ADR 0009 anotado)
│   │   └── ListAccounts.ts
│   ├── tag/
│   │   ├── TagRepository.ts     <-- PUERTO (findBySlug; findByName espejo de lower(name) + save desde 017, ADR 0015; +findById/findAll/update/mergeInto transaccional desde 004, ADR 0018; save/update persisten categoryId desde 026)
│   │   ├── ListGroupedActiveTags.ts <-- Etiquetas activas agrupadas por categoría → ActiveTagGroupDTO[] pre-ordenado sin grupos vacíos (027; jubila ListActiveTags: genérica primera, resto es-ES, etiquetas por nombre)
│   │   ├── dto.ts                <-- CatalogTagDTO { id, name, slug, status, isProtected } (004); +TagCatalogGroupDTO (026); +ActiveTagGroupDTO (027)
│   │   ├── CreateTag.ts         <-- Vía de creación del catálogo (017): trim, duplicado case-insensitive, slug derivado + colisiones -2/-3…, alta activa; desde 026 nace en la genérica (FR-007, ADR 0022); desde 027 acepta categoryId? explícita validada (sin ella → genérica, retrocompatible)
│   │   ├── ListTagCatalog.ts    <-- Catálogo agrupado por categorías → TagCatalogGroupDTO[] pre-ordenado (026; jubila ListTags: genérica primero, resto es, activas primero)
│   │   ├── MoveTagToCategory.ts <-- Mueve una etiqueta de categoría (misma categoría = no-op; sin protección extra, 026)
│   │   ├── RenameTag.ts          <-- findById → protección → rename → duplicado con autoexclusión → update (004)
│   │   ├── MergeTags.ts          <-- valida ambas, distintas, ninguna protegida (absorbida ni resultante) → mergeInto (004)
│   │   ├── DeactivateTag.ts · ReactivateTag.ts <-- withStatus con protección/idempotencia y colisión de reactivación (004)
│   ├── tag-category/            <-- 026 (ADR 0022)
│   │   ├── CategoryRepository.ts <-- PUERTO (findAll/findById/findBySlug/findByName/save/update/delete/countTags)
│   │   ├── CreateCategory.ts · RenameCategory.ts · DeleteCategory.ts <-- ciclo de vida mínimo (genérica protegida por slug; borrado solo si 0 etiquetas)
│   │   ├── InMemoryCategoryRepository.ts <-- doble de tests
│   │   └── dto.ts                <-- CategoryDTO { id, name, isDefault }
│   ├── member/
│   │   └── MemberRepository.ts  <-- PUERTO
│   ├── import/                  <-- 028 (PoC importación hoja mensual)
│   │   ├── sheet-import-plan.ts <-- Núcleo puro buildSheetImportPlan: clasificación (≠13 celdas → error de fila), exclusión config (concepto «Aportación Común» exacto o tipo «Ahorro»), dialecto importe ^\d{1,9}(\.\d{1,2})?$ a céntimos por cadenas, fechas (vacía → día 1 del mes, ajena → error), nota fusionada «Concepto — Descripción», tabla de mapeo fija (Gasto→personal, Gasto Común→shared, Gasto Fijo→personal, Ingreso→ingreso etiqueta opcional), etiqueta (match activa case-insensitive / colisión inactiva → error / nueva en la genérica) y Movement.create por fila con TagId(-1) centinela
│   │   ├── BuildSheetImportPreview.ts <-- Caso de uso: plan → SheetImportPreviewDTO (accountName mostrado; nunca escribe)
│   │   ├── ConfirmSheetImport.ts      <-- Caso de uso: recalcula el plan fresco; errores o 0 movimientos → {status:"invalid"} sin persistir (FR-005)
│   │   ├── SheetImportRepository.ts   <-- PUERTO persist(ExecutableImportPlan) — la tx vive en el adaptador (paridad mergeInto/registerMaterialization)
│   │   └── dto.ts                     <-- SheetPreviewRowDTO, SheetImportTotalsDTO, SheetImportPreviewDTO
│   ├── regular-income/          <-- 018 (ADR 0016)
│       ├── RegularIncomeRepository.ts <-- PUERTO (findByAccountId, save upsert, isMaterialized, registerMaterialización transaccional)
│       ├── ConfigureRegularIncome.ts  <-- Upsert siempre-activo; nota default «Ingreso regular de {miembro}»; edición no resetea activación
│       ├── DeactivateRegularIncome.ts · GetRegularIncome.ts
│       ├── MaterializeRegularIncomes.ts <-- ensureForAccountAndMonth: guardas activación ≤ mes ≤ currentMonth, materializa por mes consultado
│       └── dto.ts                     <-- RegularIncomeDTO
 │   └── common-contribution/     <-- 019 (ADR 0017)
 │       ├── CommonContributionRepository.ts <-- PUERTO (findByAccountId, save upsert, isMaterialized, registerMaterialización transaccional)
 │       ├── ConfigureCommonContribution.ts  <-- Guardas: cuenta personal + ingreso regular existente (MissingRegularIncomeError) + appliedToCents ≥ 1; reactivación resetea activación
 │       ├── DeactivateCommonContribution.ts · GetCommonContribution.ts
 │       ├── MaterializeCommonContributions.ts <-- Segundo materializador perezoso (patrón ADR 0016): generación neta + re-sincronización del mes en curso + retirada (021, ADR 0019; guardas §1.2.1 de la spec) + ensure de etiqueta por slug «aportacion-comun»
 │       └── dto.ts                          <-- CommonContributionDTO
 │   └── savings/                  <-- 023 (deducción informativa; ADR 0016/0017 aplicados sin movimiento)
  │       ├── SavingsAllocationRepository.ts <-- PUERTO (findByAccountId, save upsert, isDeducted, registerDeduction tx ON CONFLICT DO NOTHING, findDeductedAmount; findDeductedMonthsOfYear → DeductedMonthEntry {month, amountCents, backedByMovement} con LEFT JOIN de existencia desde 035)
 │       ├── ConfigureSavingsAllocation.ts  <-- Guardas: cuenta personal + ingreso regular existente + appliedToCents ≥ 1; reactivación resetea activación
 │       ├── DeactivateSavingsAllocation.ts · GetSavingsAllocation.ts
 │       ├── MaterializeSavingsAllocations.ts <-- Tercer materializador perezoso: registra deducción con importe CONGELADO en savings_allocation_months; SIN re-sync del mes en curso (base plana) y sin tocar movements
 │       ├── GetMonthSavings.ts    <-- Lectura del KPI: MonthSavingsDTO {configured, amountCents} = fila del registro, nunca recálculo
 │       └── dto.ts                <-- SavingsAllocationDTO
│
├── app/                         <-- ADAPTADOR INBOUND (FINO): solo lo que Next.js rutea
│   ├── page.tsx                 <-- Panel de cuentas: await connection() + ListAccounts + GetRegularIncome/GetCommonContribution/GetSavingsAllocation por cuenta personal → GlobalNav + AccountCardGrid (accounts + regularIncomes + commonContributions + savingsAllocations, features 012 + 020 + 019 + 023)
 │   ├── accounts/[accountId]/page.tsx <-- Página de cuenta (/accounts/{id}?month=): 404 explícito si no existe (adaptador fino, patrón ADR 0008); GlobalNav active="panel"; vista operativa desde 025: MonthStepper → [personales: AccountMonthKpis sticky 5 métricas desde 035] → GroupedMovementList (con CTA «Nuevo movimiento»), SIN balance ni panel de cierre (componentes jubilados en 025); la configuración NO vive aquí desde 020 (menú ⋮ de la tarjeta en /); desde 018 materializa ingresos regulares, desde 019 aportaciones comunes y desde 023 deducciones de ahorro, los tres ANTES del Promise.all de lecturas en tres awaits secuenciales (único disparador, ADR 0016/0017; GetMonthlyClosure solo en personales con lectura condicionada, fuente interna de KPIs: GetMonthSavings lee la fila congelada y la página compone las restas de composición netMonthBalanceCents (helper compartido 035, condicional 033) y personalExpenseCents = cierre − aportación − ahorro, 024/033; desde 035 añade la 6.ª lectura GetAnnualAccumulatedSavings(account.id, year) para la 5.ª métrica «Ahorro acumulado»)
│   ├── summary/page.tsx         <-- Resumen global del mes (/summary?month=): adaptador fino igual que '/' (ADR 0012); GlobalNav active="summary"
│   ├── annual/page.tsx          <-- Cuenta de resultados anual (/annual?year=): adaptador fino, patrón ADR 0008 (ADR 0013); GlobalNav active="annual"
│   ├── tags/page.tsx            <-- Vista de administración del catálogo (/tags, 004/026): GlobalNav active="tags" (sin contexto temporal) + ListTagCatalog → TagCatalog (árbol contenedor 027)
│   ├── import/page.tsx          <-- Asistente de importación de la hoja mensual (/import, 028): GlobalNav active="import" + ListAccounts + buildMonthWindow(currentMonth(), 24) → ImportSheetWizard
│   ├── layout.tsx · globals.css
│
└── infrastructure/
    ├── db/                      <-- ADAPTADOR OUTBOUND: Persistencia Drizzle
    │   ├── schema/              <-- members, accounts, tags, movements (tag_id FK 0..1 desde 014; movement_tags eliminada), regular_incomes + regular_income_months UNIQUE(config, mes) desde 018 (ADR 0016), common_contributions + common_contribution_months UNIQUE(config, mes) desde 019 (ADR 0017; migración 0004 añade además la etiqueta «Aportación Común»; movement_id blando sin FK desde 021 — migración 0005, ADR 0019), savings_allocations + savings_allocation_months UNIQUE(config, mes) con amount_cents congelado desde 023 (migración 0006, sin seed)
    │   ├── client.ts            <-- file: dev / libsql:// prod (env), reutilizado en dev por HMR
    │   ├── mappers/             <-- fila Drizzle <-> entidad de dominio
    │   ├── DrizzleMovementRepository.ts   (db.batch atómico movimiento+tags; findById/update pone updated_at, delete físico — ADR 0011; sumSharedExpenseCents SUM sellada 021, ADR 0019; retagMovements única UPDATE tag_id+updated_at con IN ids ∧ cuenta ∧ rango de mes, recuento por rowsAffected — 029, ADR 0023; listByYearAndAccount espejo año+cuenta sobre selectMonthRows desde 035)
    │   ├── DrizzleAccountRepository.ts    (findAll/findById/findByName/update; getBalance jubilado en 025)
    │   ├── DrizzleTagRepository.ts (findByName espejo de lower(name), save INSERT con traducción del constraint a DuplicateTagNameError — 017; +findById/findAll/update y mergeInto transaccional UPDATE movements → DELETE tag sin tocar updated_at — 004, ADR 0018) · DrizzleMemberRepository.ts
    │   ├── DrizzleRegularIncomeRepository.ts (018, ADR 0016: upsert por account_id; registerMaterialization = tx registro meses ON CONFLICT DO NOTHING + movimiento en la misma tx)
    │   ├── DrizzleCommonContributionRepository.ts (019, ADR 0017: espejo del de 018 sobre common_contributions/common_contribution_months; 021 añade enlace blando movement_id con resolución perezosa legacy + withdrawMaterialization en tx — ADR 0019)
    │   ├── DrizzleSavingsAllocationRepository.ts (023: upsert por account_id sobre savings_allocations; registerDeduction = tx de un solo INSERT en savings_allocation_months ON CONFLICT DO NOTHING RETURNING — sin movimiento ni reserva de ids; 035: findDeductedMonthsOfYear LEFT JOIN movements por existencia del enlace, fila huérfana computa como congelada)
    │   ├── DrizzleSheetImportRepository.ts (028: implementación del puerto SheetImportRepository — una única db.transaction todo-o-nada: INSERT tags nuevas con slug único contra el catálogo y genérica, luego Movement.create autoritativo + INSERT movements; cualquier error revierte todo, FR-005)
    │   ├── seed-data.ts         <-- Datos precargados tipados (miembros, cuentas, 13 tags con «Aportación Común» desde 019)
    │   └── test-support.ts      <-- createTestDb(): libsql :memory: + migraciones
    └── primary/                 <-- ADAPTADOR INBOUND: Server Actions y UI
        ├── actions/
        │   ├── movement-form.schema.ts    <-- Schema Zod del formulario compartido alta/edición (FR-002)
        │   ├── create-movement.action.ts  <-- 'use server': Zod (FormData) -> use case -> estado por campo (ADR 0008); revalida '/' y '/accounts/[accountId]' (patrón "page")
        │   ├── create-tag.action.ts       <-- 'use server' (017, ADR 0015): createTag(name) -> CreateTagResult {ok,tag|message}; desde 027 el DTO incluye categoryId/categoryName (fusión del extra en su grupo); revalidatePath('/', 'layout')
        │   ├── create-tag-entry.action.ts  <-- 'use server' (027): action despachadora de la única vía de creación — Zod {name, categoryId?}; sin categoryId → CreateCategory («Categoría creada»), con ella → CreateTag («Etiqueta creada»); revalidatePath('/', 'layout') (create-category.action jubilada)
        │   ├── update-movement.action.ts  <-- 'use server': compone el aviso "movido de mes" (FR-007; sin cambio de cuenta desde 014), la UI solo lo muestra; doble revalidación
        │   ├── delete-movement.action.ts  <-- 'use server': schema mínimo movementId; doble revalidación
        │   ├── bulk-retag.schema.ts      <-- Schema Zod de la reasignación masiva (ids como campos repetidos) + BulkRetagActionState (029)
        │   ├── bulk-retag.action.ts      <-- 'use server' (029, ADR 0023): getAll("movementIds") → BulkRetagMovements; mensajes congelados singular/plural/con-descartes; revalidatePath('/', 'layout')
        │   ├── configure-regular-income.action.ts <-- 'use server' (018): Zod + intents save/deactivate; revalidatePath('/', 'layout') — el re-render de / sincroniza el estado del ítem del menú de la tarjeta (020) y el de la página de cuenta dispara la materialización (ADR 0016)
        │   ├── contribution-form.schema.ts   <-- Patrón porcentual + parsePercentageToBasisPoints por manipulación de cadenas (019)
        │   ├── configure-common-contribution.action.ts <-- 'use server' (019): espejo de la de 018 (Zod, intents, revalidatePath '/', 'layout'; ADR 0017)
        │   ├── savings-form.schema.ts       <-- INTEGER_PERCENTAGE_PATTERN ^\d{1,3}$ + parseIntegerPercentage por manipulación de cadenas (023; «12,5» cae en formato)
        │   ├── configure-savings-allocation.action.ts <-- 'use server' (023): espejo de la de 019 con intents save/deactivate y mapeo de errores del módulo savings
        │   ├── tag-actions.schema.ts  <-- Schemas Zod de las 4 fronteras de catálogo + TagActionState (004)
        │   ├── rename-tag.action.ts · merge-tags.action.ts · deactivate-tag.action.ts <-- 'use server' (004): useActionState-style, mapeo de errores de dominio, revalidatePath('/', 'layout')
        │   ├── reactivate-tag.action.ts <-- 'use server' (004): action directa → ReactivateTagResult {ok} (familia ADR 0015)
        │   ├── sheet-csv.ts          <-- Parser CSV propio RFC 4180 estricto (028, cero dependencias): SHEET_COLUMNS congelada (13 cabeceras de la hoja mensual como datos) + parseSheetCsv(text) → SheetCellsRow[] | error de fichero congelado (estructura/CSV ilegible/sin movimientos)
        │   └── import-sheet.action.ts <-- 'use server' (028): action directa (familia ADR 0015 — el File viaja como argumento desde estado del cliente, SC-004): Zod args + guard 512 KB/.csv → dispatch por intent (preview → BuildSheetImportPreview sin revalidar; confirm → ConfirmSheetImport re-parseando y re-validando en servidor; revalidatePath('/', 'layout') solo en el éxito de confirmación)
        └── ui/
            ├── components/ui/   <-- shadcn/ui (copiado y versionado)
            ├── global-nav.tsx   <-- Navegación global de servidor (Panel · Resumen global · Cuenta de resultados · Etiquetas · Importar; aria-current, mes por prop con currentMonth() por defecto, features 012 + 004 + 028)
            ├── account-card-grid.tsx <-- Client del panel de cuentas (/): tarjeta lanzadera con patrón stretched-link (div.relative + Link after:inset-0) y menú ⋮ de configuración SOLO en cuentas personales (ítems «Ingreso regular», «Aportación» y «Ahorro» con estado derivado de regularIncomeMenuStatus/commonContributionMenuStatus/savingsMenuStatus — deshabilitado «Requiere ingreso regular» sin ingreso 018 —, diálogos montados por tarjeta; hogar de las opciones de cuenta — 012 + 020 + 019 + 023)
            ├── movement-form.tsx (MovementFormFields con modos alta/edición: cuenta fijada o Select, naturaleza dinámica; sin wrapper embebido desde 013; captación inline «+ Nueva etiqueta» junto al Select desde 017 — action directa + useTransition, ADR 0015; Select «Etiqueta» agrupado por categoría con SelectGroup/SelectLabel desde 027 — prop tagGroups: ActiveTagGroupDTO[], cabeceras no seleccionables)
            ├── create-movement-dialog.tsx (diálogo de alta del CTA «Nuevo movimiento», feature 013; calco del patrón de 003 con createMovement; extraTags sobrevive al remonte de la tanda desde 017)
            ├── grouped-movement-list.tsx (client de /accounts/[id]: agrupa por fecha el orden de ListMovements, fila rediseñada tags/nota/importe, CTA «Nuevo movimiento» en cabecera y estado vacío, diálogos de alta/edición/eliminación al nivel del listado, vacío interno; único listado tras 012; desde 029 modo de selección — ADR 0023: estado selectionMode/selectedIds, barra contextual, Checkbox por fila con área ≥ 44 px, filas protegidas sin checkbox vía isProtectedTagSlug del dominio, BulkRetagDialog a nivel del listado y salida limpia del modo al éxito)
            ├── bulk-retag-dialog.tsx (029: confirmación informada «Se cambiará la etiqueta de N movimientos.», Select «Nueva etiqueta» agrupado filtrando protegidas y sin «Sin etiqueta», controlado con restauración por ref — SC-004, guard de éxito blindado por envío — patrón 014; hidden inputs accountId/month/movementIds repetidos)
            ├── edit-movement-dialog.tsx · delete-movement-dialog.tsx
            ├── empty-state.tsx        <-- Estado vacío reutilizable (account-balance.tsx jubilado en 025)
            ├── month-selector.tsx        <-- Selector de mes cliente reutilizable (router.replace, ADR 0012)
            ├── month-stepper.tsx         <-- Selector ‹ › + picker de la página de cuenta (router.replace preservando accountId; › y picker acotados al mes actual real)
            ├── year-selector.tsx         <-- Selector de año cliente reutilizable (router.replace, ADR 0013)
            ├── global-summary-panel.tsx  <-- Panel del resumen global: KPIs + desgloses por tag y por miembro (solo formatea)
            ├── annual-statement-panel.tsx <-- Panel de la cuenta anual: tabla mensual Ene–Dic + desglose por tag (solo formatea, ADR 0013; monthly-closure-panel.tsx jubilado en 025)
            ├── regular-income-config-dialog.tsx <-- Diálogo «Ingreso regular» (extraído de regular-income-panel en 020): useActionState(configureRegularIncome) con intents save/deactivate, vacío o precargado según config; única vía de desactivación desde 020; lo abre el ítem del menú ⋮ de la tarjeta
            ├── common-contribution-config-dialog.tsx <-- Diálogo «Aportación a la cuenta común» (019): espejo estructural del de 018 con un único campo «Porcentaje (%)» (formatBasisPointsForInput); lo abre el ítem «Aportación» del menú ⋮
            ├── savings-config-dialog.tsx <-- Diálogo «Ahorro mensual» (023): espejo del de 019 con input entero (inputMode numeric, String(percentage)); lo abre el ítem «Ahorro» del menú ⋮
            ├── account-month-kpis.tsx (server component sticky de las cuentas personales, 022; desde 035 dl de 5 métricas: aportación común · gasto personal · ahorro del mes · saldo del mes NETO del ahorro · ahorro acumulado del año con subtext «Año {year}» — col-span-2 sm:col-span-1, formatSignedCents y rojo si < 0 (restas y Σ compuestos por la página vía helper netMonthBalanceCents y GetAnnualAccumulatedSavings; el componente solo formatea)
            ├── tag-catalog.tsx (client de /tags, 004/026/027/030: árbol contenedor — cada categoría rounded-lg border con cabecera y filas sangradas dentro —, chips de estado y distintivo «Sistema», menú ⋮ por fila y por categoría (desde 030 «Eliminar…» solo en inactivas con isDeletable, separador + destructive), host de los diálogos a nivel del listado — convención de fila —, Reactivar como action directa + useTransition con toast; único botón «Nueva etiqueta» que abre CreateTagDialog — create-category-dialog jubilado en 027)
            ├── create-tag-dialog.tsx (027: nombre + categoría padre opcional; useActionState(createTagEntry) — inferencia de tipo en la frontera; inputs controlados y Select con restauración por ref tras el auto-reset de React 19, SC-004)
            ├── rename-tag-dialog.tsx (004: input controlado — React 19 resetea los no controlados al resolver la action; error conserva el nombre tecleado, SC-004)
            ├── merge-tags-dialog.tsx (004: Select destino excluye propia y protegidas, inactivas con sufijo; confirmación integrada texto+destructivo, FR-008)
            ├── deactivate-tag-dialog.tsx (004: AlertDialog con consecuencia explícita sin cifras, FR-008)
            ├── delete-tag-dialog.tsx (030: AlertDialog estático «Eliminar etiqueta» con textos congelados de definitividad — plantilla delete-category-dialog; useActionState(deleteTag) + hidden tagId, error inline role="alert" con el diálogo abierto (el listado sobrevive), éxito → cierre + toast «Etiqueta eliminada»; lo abre el ítem «Eliminar…» de las filas inactivas con isDeletable)
            ├── import-sheet-wizard.tsx (028: asistente cliente de dos pasos de /import — Selects Cuenta/Mes controlados, File en estado del cliente, importSheetAction directa en useTransition, invalidación de la previsualización al cambiar cuenta/mes/fichero, botones «Previsualizar importación»/«Confirmar importación (N movimientos)»/«Volver», estado importado con enlace a /accounts/{id}?month=; la UI solo renderiza SheetImportPreviewDTO)
            └── format.ts        <-- Intl es-ES ÚNICAMENTE aquí (ADR 0007); shiftMonth deriva calendario (helper puro; monthEndIsoDate jubilado en 025); currentMonth() del adaptador parametriza la aplicación (018/019); formatBasisPointsForInput para el input de porcentaje (019)
```

---

## 2. Invariantes y Reglas de Dependencia

### Matriz de Permisos de Importación

| Capa | Puede Importar De... | Prohibido Importar De... |
| :--- | :--- | :--- |
| domain | Nada interno ni librerías de terceros (solo TS puro). | application, infrastructure, next, drizzle-orm, zod, react. |
| application | domain. | infrastructure, next, drizzle-orm, react. |
| infrastructure | domain, application, librerías externas (Drizzle, Zod, React, Next.js). | Ninguna restricción de capa, pero no contiene regla de negocio. |

> **Checklist de Validación Rápida**: Si un archivo en `src/domain/` o `src/application/` tiene `import { ... } from 'drizzle-orm'` o `'next/server'`, ES UN ERROR ARQUITECTÓNICO.

---

## 3. Patrones de Implementación

### A. Dominio (`src/domain/`)

* **Entidades y Agregados**: Clases o tipos inmutables/mutables controlados mediante métodos explícitos.
* **Value Objects**: Garantizan validación de inmutabilidad (ej. `Money` valida que el importe tenga 2 decimales y no sea negativo si no aplica).
* **Manejo de Errores**: Excepciones de dominio personalizadas que extienden de `DomainError`.

### B. Aplicación y Puertos (`src/application/`)

* **Puertos de Salida (Interfaces)**:
  Ejemplo en `src/application/movement/MovementRepository.ts`:
  - Interfaz `MovementRepository` con `create(movement)`, `listByMonthAndAccount(accountId, month)`, `listByMonth(month)` (lectura global del mes, ADR 0012), `listByYear(year)` (lectura global del año, ADR 0013), `findById(id)`, `update(movement)` y `delete(id)` (ADR 0011).
  - Los puertos hablan el idioma del dominio (entidades/VOs) o DTOs simples (`dto.ts`), nunca tipos de Drizzle.
* **Caso de Uso (Servicio de Aplicación)**:
  Recibe los puertos inyectados por constructor y orquesta la lógica (p. ej. `CreateMovement` aplica las reglas de naturaleza FR-005 y de tag por defecto FR-006).

### C. Persistencia con Drizzle ORM (`src/infrastructure/db/`)

Drizzle se trata puramente como un detalle de infraestructura.

1. **Esquema de BD separado del Dominio**:
   Las tablas de Drizzle en `schema/*.ts` representan la estructura relacional de la BD (SQLite/Turso), NO las entidades de dominio.
2. **Mapeadores (Mappers)**:
   Los repositorios concretos leen la BD mediante Drizzle y mapean los registros a objetos de Dominio antes de retornarlos.

Ejemplo en `src/infrastructure/db/DrizzleMovementRepository.ts`:

- Implementa `MovementRepository`.
- Usa `mapMovementToRow(movement)` para mapear el dominio a la tabla Drizzle.
- Inserta movimiento + tags en un único `db.batch` (atómico en libSQL); el listado usa un rango semicerrado `[YYYY-MM-01, mesSiguiente-01)` sargable sobre el índice `(account_id, date)`.

### D. Adaptadores de Entrada: Next.js App Router

Los Route Handlers (si surgieran), Server Actions y componentes actúan como adaptadores Inbound:

> **Nota de enrutamiento**: Next.js App Router SOLO rutea ficheros dentro de `src/app/`. Los Route Handlers (`route.ts`) y las páginas viven ahí como **adaptadores finos** que validan y delegan la lógica a `src/application/`; no contienen reglas de negocio. Las Server Actions y el resto de componentes UI residen en `src/infrastructure/primary/` al no depender del enrutamiento basado en ficheros.

1. Reciben el Request o FormData.
2. Validan las fronteras con Zod.
3. Instancian el Repositorio de Infraestructura y el Caso de Uso.
4. Ejecutan el Caso de Uso.
5. Capturan errores de dominio y los traducen a respuestas HTTP o estados de UI.

---

## 4. Estrategia de Testing

* **Tests co-localizados junto a su SUT** (`*.test.ts` / `*.test.tsx` en el mismo directorio que el módulo); los e2e en `e2e/`.
* **Vitest con `test.projects`** (config en `vitest.config.mts`):
  * Proyecto `node`: dominio, aplicación, repositorios Drizzle y Server Actions (`*.test.ts`).
  * Proyecto `ui` (jsdom + @vitejs/plugin-react + @testing-library): componentes (`src/infrastructure/primary/ui/**/*.test.tsx`); setup con jest-dom y stub de `ResizeObserver`.
* **Pruebas Unitarias (`domain` y `application`)**: lógica de negocio con dobles en memoria de los puertos (sin BD ni contexto de Next.js).
* **Pruebas de Integración (`infrastructure`)**: repositorios contra libsql `:memory:` aplicando las migraciones versionadas de `drizzle/` (`test-support.ts`).
* **Pruebas de Componentes (UI)**: la Server Action se mockea con `vi.mock` y el estado de `useActionState` se controla desde el test.
* **Pruebas E2E (Playwright)**: flujo crítico de registro contra `build + start` con una BD aislada y determinista (`e2e.sqlite`, recreada por `pretest:e2e`); serie dentro de cada spec porque comparten estado de BD; también en CI (ADR 0006).

## 5. Diagramas

- [Diagramas C4 (contexto, contenedores, componentes)](./diagrams/c4.md)
- [Secuencia del flujo crítico "registrar movimiento"](./diagrams/registro-movimiento-sequence.md) (ADR 0008)
- [Secuencia de la página de cuenta](./diagrams/pagina-cuenta-sequence.md) (feature 011; 016: composición list-first; 025: vista operativa sin balance ni cierre)
- [Secuencia del panel de cuentas](./diagrams/panel-cuentas-sequence.md) (feature 012: `/` como lanzador de cuentas)
- [Secuencia del resumen global mensual](./diagrams/resumen-global-sequence.md) (ADR 0012)
- [Secuencia de la cuenta de resultados anual](./diagrams/cuenta-anual-sequence.md) (ADR 0013)
- [Secuencia del ingreso regular: configurar → consultar mes → materialización](./diagrams/ingreso-regular-secuencia.md) (ADR 0016, feature 018)
- [Secuencia de la aportación común: configurar porcentaje → consultar mes → materialización](./diagrams/aportacion-comun-secuencia.md) (ADR 0017, feature 019; variante de re-sincronización del mes en curso y retirada de 021 — ADR 0019)
- [Secuencia del mantenimiento del catálogo de etiquetas: fusión](./diagrams/gestion-tags-secuencia.md) (ADR 0018, feature 004)
- [Secuencia de la importación de la hoja mensual: subida → previsualización → confirmación → listado](./diagrams/importacion-hoja-secuencia.md) (feature 028)
- [Clases del modelo de dominio](./diagrams/domain-model.md)
