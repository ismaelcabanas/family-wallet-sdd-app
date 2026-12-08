# Implementation Plan: Categoría visible en el chip de etiqueta del listado de movimientos

**Branch**: `feature/038-categoria-en-listado` | **Date**: 2026-12-08 | **Spec**: [specs/038-categoria-en-listado/spec.md](./spec.md)

**Input**: Feature specification from `/specs/038-categoria-en-listado/spec.md`

## Summary

Feature de **lectura pura**: el chip de etiqueta de cada fila del listado mensual de la página de cuenta pasa a mostrar la **categoría** de la etiqueta como prefijo — un único chip compuesto «{Categoría} · {Etiqueta}» con la categoría en tono subordinado (`text-muted-foreground/80`, separador «·» aria-hidden) — en el chip activo y en el inactivo de 034, en todas las cuentas y meses, también con el modo selección activo (029). La **categoría genérica «General» no se muestra** (decisión del propietario «por el momento», reversible): se reconoce por su condición (`isDefault`, derivado del slug en el mapper — nunca del nombre visible). El objetivo es ver de un vistazo a qué grupo responde cada movimiento sin salir de la página ni abrir la edición.

Enfoque técnico: **amend de `MovementTagDTO` con `category: MovementTagCategoryDTO | null`** (`{ name, isDefault }` — segundo amend del congelamiento de 027, con el precedente de `status` en 034, justificado en research R1 frente a la composición en lectura estilo 015): el dato viaja en la lectura del mes existente (`selectMonthRows` añade un segundo `leftJoin` a `tag_categories` y dos columnas; el mapper compone `isDefault` con `isDefaultCategorySlug` del dominio puro) y la UI lo presenta sin consultas, cálculos ni estado nuevo. Además, **FR-004 amplía el alcance de revalidación de 026**: `moveTagToCategory` y `renameCategory` pasan de `revalidatePath("/tags")` a `revalidatePath("/", "layout")` (paridad con las operaciones de etiquetas de 027; `deleteCategory` se queda en `/tags` — solo elimina categorías vacías). Sin cambios de dominio, casos de uso, puertos, esquema, migraciones, seed, formularios ni agregados. Ver [research.md](./research.md) R1-R6.

## Technical Context

**Language/Version**: TypeScript 5 (estricto) sobre Node.js LTS — Next.js (App Router, monolito)

**Primary Dependencies**: Next.js (App Router, Server Components), Drizzle ORM + SQLite (dev) / Turso libSQL (prod), Tailwind CSS v4 + shadcn/ui, Vitest + Testing Library, Playwright

**Storage**: SQLite/Turso vía Drizzle — **sin cambios** (`tag_categories` y `tags.category_id` existen desde la migración 0008; ni migraciones ni seed)

**Testing**: Vitest (`test.projects`: `node` dominio/aplicación/infra/actions, `ui` jsdom componentes) co-localizado con el SUT; repositorios contra libsql `:memory:` con migraciones reales; Playwright e2e contra `build + start` con BD determinista (`e2e.sqlite`, `workers: 1`, orden alfabético de ficheros)

**Target Platform**: Web (navegador), despliegue local y Vercel + Turso

**Project Type**: Web app monolítica (hexagonal + DDD táctico)

**Performance Goals**: N/A (uso individual; lectura del mes sin queries nuevas — dos columnas y un join más sobre una tabla de una fila por categoría, en el SELECT existente)

**Constraints**: lectura pura (SC-003: cero cambios de cálculo); la UI no consulta nada por su cuenta ni recorre el catálogo (FR-003); el chip es informativo — sin gestión de categorías en el listado (FR-005); la genérica se identifica por condición, nunca por nombre (FR-002)

**Scale/Scope**: 1 usuario, 3 cuentas, histórico mensual; alcance acotado a un DTO de lectura + repositorio de lectura + mapper, un componente UI, dos actions (solo revalidación) y un único fichero e2e nuevo

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Estado | Notas |
|---|---|---|
| I. Simplicidad Primero | ✅ | Cero proyectos/paquetes/capas/patrones nuevos; un campo anidado en un DTO existente, un join y dos columnas en el SELECT existente, un span en el chip existente y dos cambios de `revalidatePath`. La alternativa (composición estilo 015) tenía más moving parts (research R1) |
| II. Spec-Driven Development | ✅ | Spec 038 aprobada con decisiones cerradas del propietario (chip compuesto, genérica oculta); este plan es el paso `/speckit.plan`; una única US pequeña con valor propio |
| III. Calidad Verificada | ✅ | FR-006 fija el mapa de tests: repositorio (libsql `:memory:`), componente (jsdom), actions (revalidación) y e2e del recorrido completo con combinación cuenta/mes propia y posición alfabética última (R5); gates lint+typecheck+test |
| IV. TypeScript Estricto + Zod | ✅ | Sin fronteras de datos nuevas que validar (ningún input de usuario cambia); el typecheck señala todos los fixtures que construyen `MovementTagDTO` (~10 ficheros, actualización mecánica — paridad del amend 034); sin `any` |
| V. SQLite con Drizzle | ✅ | Sin cambios de esquema: `tag_categories`/`tags.category_id` existen desde 0008; el SELECT del repositorio incorpora el join vía Drizzle |
| VI. Producto en español, código en inglés | ✅ | UI/literales en español («·», «(inactiva)» intacto); identificadores en inglés (`category`, `isDefault`, `tagCategoryName`); glosario en data-model |
| VII. Hexagonal + DDD | ✅ | Dominio y application intactos salvo un campo de DTO de lectura (la aplicación ya compone DTOs con tipos del dominio; paridad `status`/`ExpenseNature`); el adaptador outbound importa el módulo puro `isDefaultCategorySlug` (dependencia hacia el dominio); la UI solo presenta el dato que viaja con la lectura (FR-003); sin duplicar lógica de negocio en componentes — la decisión de ocultar la genérica es presentación pura de un dato ya resuelto |

**Re-evaluación post-Phase 1**: sin cambios — el diseño (data-model, contracts) no añade dependencias ni consultas en la UI, no toca reglas de escritura, esquema ni agregados; el amend del DTO está acotado a presentación y la revalidación ampliada reusa el mecanismo establecido de layout. Sin violaciones que justificar: **Complexity Tracking vacío**.

## Project Structure

### Documentation (this feature)

```text
specs/038-categoria-en-listado/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/
│   └── ui-contract.md   # Phase 1 output (/speckit.plan command)
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── domain/                                      # núcleo puro — SIN CAMBIOS (Tag/TagCategory/DefaultCategory intactos)
├── application/
│   └── movement/
│       └── dto.ts                               # [ampliado] MovementTagCategoryDTO (nuevo) + MovementTagDTO.category (amend 027, 2.º tras 034)
├── app/
│   └── accounts/[accountId]/page.tsx            # SIN CAMBIOS (la lectura existente ya sirve la categoría)
└── infrastructure/
    ├── db/
    │   ├── DrizzleMovementRepository.ts         # [ampliado] selectMonthRows: +tagCategoryName/TagSlug, leftJoin tag_categories (4 lecturas cubiertas)
    │   ├── DrizzleMovementRepository.test.ts    # [ampliado] tag.category servido (real / genérica / genérica renombrada / sin etiqueta)
    │   └── mappers/
    │       └── movement.mapper.ts               # [ampliado] MovementJoinedRow + tag.category con isDefault (isDefaultCategorySlug)
    └── primary/
        ├── actions/
        │   ├── move-tag-to-category.action.ts        # [ampliado] revalidatePath("/", "layout") (FR-004)
        │   ├── move-tag-to-category.action.test.ts   # [ampliado] aserción de revalidación
        │   ├── rename-category.action.ts             # [ampliado] revalidatePath("/", "layout") (FR-004)
        │   └── rename-category.action.test.ts        # [ampliado] aserción de revalidación
        └── ui/
            ├── grouped-movement-list.tsx             # [ampliado] chip compuesto «{Categoría} · {Etiqueta}» (FR-001/FR-002)
            └── grouped-movement-list.test.tsx        # [ampliado] describe 038 + fixtures con category

e2e/
└── ver-categoria-en-listado.spec.ts             # [nuevo] cuenta 2 × 2026-11, última posición alfabética (research R5)

AGENTS.md                                        # [ampliado, en la implementación] convención 038: chip compuesto + genérica oculta (FR-007)
specs/001-family-wallet/spec.md                  # [en el cierre] fila 038 marcada Completada (FR-007)
```

**Structure Decision**: estructura hexagonal existente del monolito (constitución VII); la feature amplía módulos en su lugar (un DTO, el builder de lectura y el mapper del repositorio, dos actions existentes con cambio de revalidación, un componente UI co-localizado con su test) y añade un único fichero nuevo de e2e. Sin directorios nuevos. Los fixtures de `MovementTagDTO` de los suites existentes (~10 ficheros de application/movement y UI) se actualizan mecánicamente guiados por el typecheck (paridad del amend 034, research R6).

## Diagramas de diseño

### Componentes que intervienen

```mermaid
flowchart BT
    subgraph Dominio["Dominio (puro — sin cambios)"]
        Tag["Tag + TagStatus\ncategoryId: TagCategoryId"]
        TagCategory["TagCategory\nname / slug"]
        DefaultCategory["DefaultCategory (módulo puro)\nisDefaultCategorySlug(slug)"]
    end

    subgraph Aplicacion["Aplicación (puertos + casos de uso)"]
        ListMovements["ListMovements (sin cambios)"]
        MovementPort["«puerto» MovementRepository\nlistByMonthAndAccount / listByMonth / listByYear / listByYearAndAccount"]
        MovementTagDTO["MovementTagDTO [ampliado]\n+ category: { name, isDefault } | null"]
    end

    subgraph AdaptadoresIn["Adaptadores inbound"]
        AccountPage["accounts/[accountId]/page.tsx\n(sin cambios: misma lectura)"]
        MovementList["grouped-movement-list.tsx\n[ampliado] chip compuesto"]
        MoveAction["move-tag-to-category.action\n[ampliado] revalidatePath(/, layout)"]
        RenameAction["rename-category.action\n[ampliado] revalidatePath(/, layout)"]
    end

    subgraph AdaptadoresOut["Adaptadores outbound"]
        DrizzleMovementRepo["DrizzleMovementRepository\n[ampliado] selectMonthRows:\n+tagCategoryName/Slug, leftJoin tag_categories"]
        MovementMapper["mapJoinedRowToMovementDTO\n[ampliado] tag.category\n(isDefault via isDefaultCategorySlug)"]
        Drizzle["Drizzle + SQLite/Turso\nleftJoin movements→tags→tag_categories"]
    end

    ListMovements --> MovementPort
    ListMovements --> MovementTagDTO
    AccountPage --> ListMovements
    AccountPage --> MovementList
    MovementList --> MovementTagDTO
    MoveAction --> Drizzle
    RenameAction --> Drizzle
    MovementPort -. implementado por .-> DrizzleMovementRepo
    DrizzleMovementRepo --> MovementMapper
    DrizzleMovementRepo --> Drizzle
    Drizzle --> Tag
    Drizzle --> TagCategory
    MovementMapper --> MovementTagDTO
    MovementMapper --> DefaultCategory

    style Dominio fill:#e8f5e9
    style Aplicacion fill:#e3f2fd
    style AdaptadoresIn fill:#fff8e1
    style AdaptadoresOut fill:#fce4ec
```

### Secuencia — happy path

Ver la categoría en el chip y el refresco tras mover la etiqueta en `/tags` (US-1, escenarios 1/2/7 de la spec):

```mermaid
sequenceDiagram
    autonumber
    actor User as Usuario
    participant Page as accounts/[accountId]/page.tsx
    participant UC as ListMovements
    participant Repo as DrizzleMovementRepository
    participant DB as SQLite/Turso (joins)
    participant List as grouped-movement-list.tsx
    participant Action as move-tag-to-category.action
    participant UseCase as MoveTagToCategory

    User->>Page: GET /accounts/{id}?month=YYYY-MM
    Page->>UC: execute(accountId, month)
    UC->>Repo: listByMonthAndAccount(accountId, month)
    Repo->>DB: SELECT movements.*, tags…, tag_categories.name, tag_categories.slug [nuevo]<br/>LEFT JOIN tags ON tags.id = movements.tag_id<br/>LEFT JOIN tag_categories ON tag_categories.id = tags.category_id [nuevo]
    DB-->>Repo: filas joined (categoría incluida)
    Repo-->>UC: MovementDTO[] (tag.category = { name, isDefault } viaja con la lectura — FR-003)
    UC-->>Page: MovementDTO[]
    Page-->>List: render con movements
    Note over List: tag.category ≠ null && !isDefault → chip compuesto «{Categoría} · {Etiqueta}»<br/>(prefijo text-muted-foreground/80, «·» aria-hidden);<br/>genérica (isDefault) y sin etiqueta: chip exactamente como hoy (FR-002)
    User->>Action: mover la etiqueta de categoría en /tags
    Action->>UseCase: execute({ tagId, categoryId })
    UseCase-->>Action: ok (categoría vigente actualizada)
    Action->>Action: revalidatePath("/", "layout") [nuevo — FR-004]
    User->>Page: vuelve a /accounts/{id}?month=… (RSC fresco)
    Note over Page,List: la misma lectura sirve la categoría nueva:<br/>100 % de filas afectadas actualizadas, 0 obsoletas (SC-004)
```

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

Sin violaciones constitucionales. El segundo amend de `MovementTagDTO` no es una violación sino una excepción de convenio de feature (congelamiento 027) decidida y justificada en research R1 y data-model — sin coste arquitectónico: presentación de la categoría de la etiqueta en el punto exacto donde el DTO ya se consume, con el precedente documentado del amend `status` de 034. La revalidación ampliada de las actions de categoría reusa el mecanismo de layout establecido (paridad 027) y corrige una latencia latente de los grupos del Select de la página de cuenta (research R3).
