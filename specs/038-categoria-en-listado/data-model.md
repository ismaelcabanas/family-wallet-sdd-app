# Data Model: Categoría visible en el chip de etiqueta del listado de movimientos (038)

**Feature**: 038-categoria-en-listado | **Fecha**: 2026-12-08

---

## Resumen del modelo

Sin entidades nuevas, sin cambios de esquema ni de dominio. La feature amplía **un DTO de lectura** (`MovementTagDTO` gana `category: MovementTagCategoryDTO | null`) para que la categoría de la etiqueta —obligatoria y única desde 026, hoy visible solo en `/tags`, Select agrupado e informe anual— viaje con la lectura del mes hasta la fila del listado. Es el segundo amend consciente del congelamiento de 027 (precedente: `status` en 034; ver research R1). Cero cambios de cálculo: importes, KPIs del mes, `/summary`, `/annual` y el informe anual computan exactamente igual (FR-003, SC-003).

---

## Diagrama de clases (diseño)

```mermaid
classDiagram
    direction LR

    class Movement {
        <<entidad, dominio — sin cambios>>
        accountId / type / date / note
        amount: Money
        nature: ExpenseNature
        tagId: TagId?
    }

    class Tag {
        <<entidad, dominio — sin cambios>>
        id / name / slug
        status: TagStatus
        categoryId: TagCategoryId
    }

    class TagCategory {
        <<entidad, dominio — sin cambios>>
        id / name / slug
    }

    class DefaultCategory {
        <<módulo puro, dominio — sin cambios>>
        +isDefaultCategorySlug(slug) boolean
        DEFAULT_CATEGORY_SLUG = "general"
    }

    class MovementTagCategoryDTO {
        <<DTO, aplicación — [nuevo]>>
        name: string
        isDefault: boolean
    }

    class MovementTagDTO {
        <<DTO, aplicación — [ampliado]>>
        id: number
        name: string
        slug: string
        status: TagStatus
        category: MovementTagCategoryDTO? [nuevo]
    }

    class MovementDTO {
        <<DTO, aplicación — forma intacta>>
        id / accountId / type / date / note
        amountCents / nature
        tag: MovementTagDTO?
    }

    class ListMovements {
        <<caso de uso — sin cambios>>
        +execute(accountId, month) Promise~MovementDTO[]~
    }

    class MovementRepository {
        <<puerto — sin cambios>>
        +listByMonthAndAccount(accountId, month)
        +listByMonth(month)
        +listByYear(year)
        +listByYearAndAccount(accountId, year)
    }

    class DrizzleMovementRepository {
        <<adaptador outbound — [ampliado]>>
        selectMonthRows(): +tagCategoryName, +tagCategorySlug
        leftJoin tagCategories (nuevo)
    }

    class mapJoinedRowToMovementDTO {
        <<mapper — [ampliado]>>
        MovementJoinedRow: +tagCategoryName/Slug
        compone tag.category (isDefault via
        isDefaultCategorySlug)
    }

    class GroupedMovementList {
        <<componente client — [ampliado]>>
        chip compuesto «{Categoría} · {Etiqueta}»
        prefijo: text-muted-foreground/80
        genérica (isDefault) oculta
    }

    Movement "1" --> "0..1" Tag : tagId
    Tag "1" --> "1" TagCategory : categoryId (NOT NULL, RESTRICT)
    MovementTagDTO --> MovementTagCategoryDTO : category [nuevo]
    MovementTagCategoryDTO ..> DefaultCategory : isDefault derivado de slug (en el mapper)
    MovementDTO --> MovementTagDTO : tag
    ListMovements ..> MovementRepository : usa
    MovementRepository <|.. DrizzleMovementRepository : implementa
    DrizzleMovementRepository ..> mapJoinedRowToMovementDTO : mapea filas joined
    DrizzleMovementRepository ..> Movement : lee
    GroupedMovementList ..> MovementDTO : pinta chips
```

---

## Entidades y cambios

### `MovementTagDTO` (ampliado) + `MovementTagCategoryDTO` (nuevo) — el único cambio de modelo

```ts
export interface MovementTagCategoryDTO {
  name: string;
  isDefault: boolean;
}

export interface MovementTagDTO {
  id: number;
  name: string;
  slug: string;
  status: TagStatus;
  category: MovementTagCategoryDTO | null; // nuevo
}
```

- **Origen del dato**: `tag_categories.name` y `tag_categories.slug` (existentes desde 0008) leídas por un segundo `leftJoin` de la lectura de movimientos.
- **Punto único de construcción**: `mapJoinedRowToMovementDTO` (`src/infrastructure/db/mappers/movement.mapper.ts`) — `MovementJoinedRow` gana `tagCategoryName`/`tagCategorySlug: string | null`; `category` se compone solo si ambos son no nulos (paridad de la lógica `hasTag` existente); `isDefault: isDefaultCategorySlug(tagCategorySlug)` (dominio puro, importado por el adaptador — dependencia hacia el dominio).
- **`category: null`**: solo si el join pierde la fila (imposible por construcción: `category_id` NOT NULL + FK `ON DELETE RESTRICT`) → degradación silenciosa a «sin prefijo», nunca error.
- **Cobertura**: las cuatro lecturas del builder `selectMonthRows` (`listByMonthAndAccount`, `listByMonth`, `listByYear`, `listByYearAndAccount`) sirven la categoría sin cambiar firmas.
- **Amend del congelamiento 027**: excepción documentada (precedente 034 `status`, research R1). Los agregados (`/summary`, `/annual`, informe anual, KPIs) reciben el campo y lo ignoran: **ningún cálculo lo consume** (FR-003, SC-003).
- `MovementDTO` intacto en forma; `TagDTO` (Select de formularios) y `ActiveTagGroupDTO` ya exponen la categoría — sin cambios.

### Categoría (presentación de un atributo existente)

| Atributo | Valor |
|---|---|
| Visibilidad nueva | nombre como prefijo del chip de su etiqueta en la fila del listado (todas las cuentas, cualquier mes, modo selección incluido) |
| Genérica | oculta (FR-002): reconocida por `isDefault` (slug `general`), **nunca por su nombre visible** — renombrarla no la hace aparecer (escenario 8) |
| Invariantes | pertenencia única y obligatoria (026) intacta; renombrable sin perder papel; solo eliminable si vacía (ninguna fila puede quedar sin categoría — edge case de la spec) |
| Regla de presentación | uniforme: la categoría mostrada es la **actual** de la etiqueta (sin histórico de pertenencia — mismo criterio que el nombre de la etiqueta); las protegidas movidas a categoría real muestran prefijo (edge case) |

### Etiqueta (sin cambios de reglas)

Protección, activación, fusión, movimiento entre categorías intactos. Su categoría pasa a ser visible en el listado; el prefijo convive con el tratamiento de inactiva de 034 (title «{Categoría} · {Etiqueta} (inactiva)», borde discontinuo, `data-inactive`).

### Movimiento (fila del listado — sin cambios de entidad)

La lectura del mes conoce la categoría de la etiqueta de cada fila en el momento del render (FR-003: la fila no consulta nada por su cuenta ni recorre el catálogo). No se persiste la categoría en el movimiento.

### Reglas de validación (sin cambios — referidas)

- Escritura: `resolveTagId` exige etiqueta existente y activa — intacta.
- Retag masivo (029): filas con chip compuesto seleccionables igual (la exclusión es solo para protegidas, por slug).
- Creación de categorías/etiquetas: `/tags` (027), única vía (FR-005).

### Matriz de decisión del render (fila × categoría de la etiqueta)

| `movement.tag` | Chip | Selección (029) |
|---|---|---|
| `null` (ingreso sin etiqueta) | sin chip | seleccionable |
| `category: null` (join degradado — imposible por FK) | chip como hoy (sin prefijo) | seleccionable |
| `category.isDefault === true` (genérica, renombrada o no) | chip como hoy: **solo** `{name}` (sin prefijo ni separador) — activo `bg-secondary`, inactivo dashed + marca 034 | seleccionable |
| `category.isDefault === false` (categoría real) | chip compuesto «{Categoría} · {Etiqueta}» (prefijo `text-muted-foreground/80`, «·» aria-hidden); inactivo añade title compuesto + « (inactiva)» | seleccionable |
| protegida (`isProtectedTagSlug`) | como cualquiera de las filas anteriores según su categoría (nacen en la genérica; movida a real → prefijo) | sin checkbox (hueco) — sin cambios |

### Casos límite congelados

- **Cambio de categoría con movimientos ya registrados** (renombrado, movimiento de etiqueta, fusión): el listado refleja la situación vigente en la siguiente consulta — garantizado por la revalidación de layout de `moveTagToCategory`/`renameCategory` (FR-004, research R3) y por el join vivo por render.
- **Nombre largo en pantalla estrecha** (SC-005): el chip muestra el texto completo envolviendo en más líneas (sin `truncate`/`whitespace-nowrap`); nota, importe y acciones permanecen en la fila (`flex flex-wrap`).
- **Categoría eliminada**: imposible con etiquetas dentro (026) → ninguna fila pierde su categoría.
- **Modo selección**: el chip compuesto no altera casillas, recuentos ni la reasignación masiva (edge case).

---

## Persistencia

**Sin cambios**: ni migraciones, ni esquema Drizzle, ni seed (FR-003). `tag_categories` y `tags.category_id` existen desde la migración `0008` (backfill del 100 % de las etiquetas a la genérica; el seed siembra la genérica por slug desde 026).

```mermaid
erDiagram
    movements ||--o{ tags : "tag_id (join de lectura existente)"
    tags }o--|| tag_categories : "category_id (join de lectura NUEVO)"
    tag_categories {
        integer id PK
        text name
        text slug UK "general = genérica (DEFAULT_CATEGORY_SLUG)"
    }
    tags {
        integer id PK
        text name
        text slug UK
        text status "active | inactive"
        integer category_id FK "NOT NULL, ON DELETE RESTRICT"
    }
    movements {
        integer id PK
        integer tag_id FK "nullable"
    }
```

---

## Glosario

| Término | Significado |
|---|---|
| Categoría | Nivel de agrupación por encima de las etiquetas (026): pertenencia única y obligatoria como atributo de la etiqueta |
| Categoría genérica | La categoría por defecto, identificada por slug `general` (`DEFAULT_CATEGORY_SLUG`): renombrable sin perder su papel, no eliminable, **oculta en el listado** por decisión del propietario (reversible) |
| Chip compuesto | El chip de la fila del listado con el prefijo «{Categoría} · {Etiqueta}» (único chip, categoría subordinada) |
| Prefijo | Span con el nombre de la categoría (`text-muted-foreground/80`) + separador «·» (`aria-hidden`) dentro del chip existente |
| `MovementTagCategoryDTO` | `{ name, isDefault }` — categoría resuelta que viaja en `MovementTagDTO.category`; `isDefault` se computa del slug en el mapper, nunca del nombre visible |
| Categoría vigente | La categoría **actual** de la etiqueta en el momento de la consulta (sin histórico de pertenencia), refrescada por revalidación de layout en move/rename (amend del alcance de 026) |
| Amend del DTO | Segunda extensión consciente de `MovementTagDTO` (tras `status` en 034), excepción documentada del congelamiento de 027 (research R1) |
