# Implementation Plan: Eliminación de etiquetas sin uso

**Branch**: `feature/030-eliminacion-etiquetas` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/030-eliminacion-etiquetas/spec.md`

## Summary

Eliminar del catálogo (`/tags`) las etiquetas **inactivas sin ningún movimiento asociado** como **etapa final de su ciclo de vida** (activa ⇄ inactiva → eliminada; la desactivación es la antesala reversible — decisión del propietario 2026-12-27). La regla «eliminable ⇔ no es de sistema ∧ está inactiva ∧ sin uso» vive en **un único punto del dominio** (`Tag.deletionBlocker(movementCount): DomainError | null`) con dos consumidores: `ListTagCatalog` deriva de ella el affordance `CatalogTagDTO.isDeletable` (la fila inactiva sin uso ofrece «Eliminar…» junto a «Reactivar»; las activas y las inactivas con histórico no cambian) y el nuevo caso de uso `DeleteTag` la re-valida en servidor antes de escribir. El puerto `TagRepository` gana dos métodos: `countMovementsByTag()` (una lectura agregada `GROUP BY tag_id` que sirve al catálogo sin N+1 y al caso de uso) y `deleteIfUnused(tag)` (borrado físico con la condición «sin uso» **en la propia sentencia** — `DELETE … WHERE id = ? AND NOT EXISTS (…)` — porque la FK `RESTRICT` no es contrato del driver y `MergeTags` permite que una inactiva gane movimientos). La action `deleteTag` (Zod + `TagActionState` reutilizado + `revalidatePath("/tags")` en éxito y en «ya no existe») y el `DeleteTagDialog` (AlertDialog estático, montado a nivel del listado, error inline) completan la vía. **Sin migraciones, sin cambios de esquema ni de seed, sin ADR** (FR-009). Las vistas numéricas no cambian por construcción (la etiqueta no tenía movimientos). La e2e nueva usa una etiqueta **con histórico creada por SQL** (fixture + teardown idempotente) y una etiqueta **sin uso creada por la vía de usuario**, sin residuo y sin re-anclar las 27 specs existentes.

## Technical Context

**Language/Version**: TypeScript estricto (Node.js LTS), Next.js ^16 App Router, React 19.

**Primary Dependencies**: solo las existentes — Drizzle ORM ~0.44 (`and`, `eq`, `isNotNull`, `notExists`, `sql`, `groupBy`) + libSQL, Zod v4 (frontera), Tailwind + shadcn/ui (`AlertDialog`, `DropdownMenuItem variant="destructive"`, `DropdownMenuSeparator` ya versionados), sonner. **Ninguna dependencia nueva**.

**Storage**: SQLite/Turso vía Drizzle — **sin cambios de esquema, migraciones ni seed**. Tablas en runtime: `tags` (lectura y `DELETE` condicionado), `movements` (lectura agregada `GROUP BY tag_id` sobre `idx_movements_tag_id`). La FK `movements.tag_id ON DELETE RESTRICT` (ADR 0014) permanece como auditoría final.

**Testing**: Vitest con `test.projects` (`node`: dominio/aplicación/db/actions; `ui` jsdom: componentes) + Playwright e2e (`workers: 1`, BD determinista `e2e.sqlite`). Matriz de cobertura por nivel en research §10.

**Target Platform**: monolito Next.js (local `npm run dev` + Vercel/Turso); sin estado en filesystem serverless.

**Project Type**: web-app familiar de uso individual (adaptadores inbound: catálogo existente + server action nueva).

**Performance Goals**: eliminar una etiqueta toma < 30 s desde `/tags` incl. confirmación (SC-001); la operación es 1 lectura por id + 1 lectura agregada + 1 `DELETE`; el catálogo añade 1 lectura agregada por render (sin N+1).

**Constraints**: irreversibilidad sin papelera (FR-005); guarda dura de histórico — con movimientos jamás se elimina por ninguna vía (FR-002, SC-002); etiquetas de sistema protegidas (FR-003); confirmación estática sin recuentos (FR-004, paridad 012/037); menú de las activas intacto (FR-001); e2e con etiquetas propias y sin residuo sobre la BD determinista compartida (FR-008).

**Scale/Scope**: catálogo de ~15–20 etiquetas, un único usuario; una eliminación por envío; blast radius del puerto: 9 dobles completos de `TagRepository` en tests de aplicación (2 métodos cada uno) y los literales de `CatalogTagDTO` de 5 ficheros de tests UI (`isDeletable`) — mecánico, garantizado por typecheck (research §7).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principio | Estado pre-diseño | Notas |
|---|---|---|---|
| I | Simplicidad Primero | ✅ PASS | Monolito único, cero dependencias nuevas, sin migraciones ni seed. Ficheros productivos nuevos: 1 caso de uso, 1 action, 1 diálogo, 1 e2e (+tests co-localizados); el resto son amends puntuales (entidad + errores, puerto + repo, DTO + catálogo, `tag-catalog.tsx`, AGENTS.md, diagrama). Sin proyectos/paquetes/puertos nuevos: la regla es un método de la entidad existente y el borrado un método más del puerto del agregado (research §1–§3). Sin ADR (FR-009). |
| II | Spec-Driven Development | ✅ PASS | Este plan deriva de `specs/030-eliminacion-etiquetas/spec.md` (clarify 2026-12-27 con las tres decisiones cerradas: etapa tras desactivar, guarda dura de histórico, protección de sistema). Una única US pequeña con valor propio (granularidad ✓). `/speckit.tasks` a continuación. |
| III | Calidad Verificada | ✅ PASS | Gates CI vigentes; la regla de eliminabilidad se cubre en dominio, la re-validación en aplicación, el `DELETE` condicionado contra libsql `:memory:` con migraciones, la action y los componentes con sus tests; flujo crítico con e2e nueva (FR-008) sin romper las 26 existentes (research §6). SC-001..SC-005 verificables (quickstart). |
| IV | TypeScript Estricto End-to-End | ✅ PASS | `deletionBlocker(movementCount: number): DomainError \| null`, `countMovementsByTag(): Promise<Map<number, number>>`, `deleteIfUnused(tag: Tag): Promise<boolean>` tipados con la entidad; `CatalogTagDTO.isDeletable: boolean`; `TagActionState` unión discriminada reutilizada; Zod en la action; sin `any`; blast radius de dobles cubierto por el compilador (research §7). |
| V | Persistencia SQLite con Drizzle | ✅ PASS | Persistencia exclusivamente vía `TagRepository` → `DrizzleTagRepository` (lectura agregada Drizzle + `DELETE` Drizzle con `notExists`); sin SQL directo salvo en la e2e (fixture de setup/teardown, precedente 037 — no vía de producción); **sin migraciones**: el esquema no cambia. |
| VI | Producto en español, código en inglés | ✅ PASS | Literales congelados en contracts («Eliminar…», «Eliminar etiqueta», textos del diálogo, «Etiqueta eliminada», «La etiqueta ya no existe.», errores de guarda); identificadores en inglés (`DeleteTag`, `deletionBlocker`, `deleteIfUnused`, `DeleteTagDialog`); glosario en data-model §8. |
| VII | Arquitectura Hexagonal + DDD Táctico | ✅ PASS | La regla de ciclo de vida vive en la **entidad de dominio** (pura: solo importa `SystemTags` y errores del mismo módulo); la aplicación la consulta para el affordance y la re-valida antes de escribir, a través del puerto ampliado; la condición de integridad viaja además en la sentencia del adaptador outbound; la action es adaptador fino (Zod → use case → revalidate); la UI solo renderiza `isDeletable` y el estado de la action (sin lógica). Sin eventos/CQRS/EDA. |

## Project Structure

### Documentation (this feature)

```text
specs/030-eliminacion-etiquetas/
├── plan.md                      # This file (/speckit.plan command output)
├── research.md                  # Phase 0 output (/speckit.plan command)
├── data-model.md                # Phase 1 output (/speckit.plan command)
├── quickstart.md                # Phase 1 output (/speckit.plan command)
├── contracts/
│   ├── ui-contract.md           # Menús ⋮ (activa intacta, inactiva ± «Eliminar…»), diálogo estático, errores inline (FR-001/002/004/007)
│   └── delete-tag-action.md     # Contrato de la action: estados, mensajes, revalidación acotada (FR-002/006)
└── tasks.md                     # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── domain/tag/
│   ├── Tag.ts                               # AMEND: +deletionBlocker(movementCount): DomainError | null (única regla)
│   ├── TagErrors.ts                         # AMEND: +TagNotInactiveError, +TagInUseError
│   └── Tag.test.ts                          # AMEND/EXT: matriz del bloqueante (protegida/activa/en uso/eliminable)
├── application/
│   └── tag/
│       ├── DeleteTag.ts                     # NUEVO: execute({ id }) → findById → deletionBlocker → deleteIfUnused
│       ├── DeleteTag.test.ts                # NUEVO: inexistente / cada bloqueante sin escribir / eliminable / carrera
│       ├── TagRepository.ts                 # AMEND: +countMovementsByTag(), +deleteIfUnused(tag)
│       ├── InMemoryCatalogTagRepository.ts  # AMEND: doble con movementCounts + deleted
│       ├── dto.ts                           # AMEND: CatalogTagDTO.isDeletable: boolean
│       ├── ListTagCatalog.ts                # AMEND: 3.ª lectura en el Promise.all; isDeletable vía deletionBlocker
│       └── ListTagCatalog.test.ts           # AMEND/EXT: isDeletable por combinación estado × uso × protección
├── infrastructure/
│   ├── db/
│   │   ├── DrizzleTagRepository.ts          # AMEND: countMovementsByTag (GROUP BY) + deleteIfUnused (NOT EXISTS)
│   │   └── DrizzleRepositories.test.ts      # AMEND/EXT: bloque DrizzleTagRepository (conteo, borrado, no-borrado, RangeError)
│   └── primary/
│       ├── actions/
│       │   ├── tag-actions.schema.ts        # AMEND: +deleteTagSchema
│       │   ├── delete-tag.action.ts         # NUEVO: Zod + DeleteTag + revalidatePath("/tags") (éxito y not-found)
│       │   └── delete-tag.action.test.ts    # NUEVO: éxito/revalidación, Zod, not-found, guardas, error genérico
│       └── ui/
│           ├── delete-tag-dialog.tsx        # NUEVO: AlertDialog estático + useActionState + error inline + toast
│           ├── delete-tag-dialog.test.tsx   # NUEVO (jsdom): textos, cancelar, submit, éxito, error inline, pending
│           ├── tag-catalog.tsx              # AMEND: «Eliminar…» (separador + destructive) en inactivas eliminables; diálogo a nivel del listado
│           └── tag-catalog.test.tsx         # AMEND: ítems congelados por fila; abre el diálogo; literales con isDeletable
├── app/tags/page.tsx                        # INTACTO (ListTagCatalog conserva la firma)
└── (resto de tests de aplicación con dobles de TagRepository)   # AMEND mecánico: +2 métodos en 8 dobles locales (research §7)
e2e/
└── eliminar-etiquetas.spec.ts               # NUEVO: fixture SQL «Libros» (inactiva con histórico, cuenta 3 × 2026-08) + «Juguetes»
                                             #  por UI; E1–E6; teardown idempotente en afterAll
docs/architecture/
├── diagrams/gestion-tags-secuencia.md       # AMEND en implementación: variante «Eliminar una etiqueta inactiva sin uso (030)»
└── overview.md                              # AMEND en implementación: delete-tag-dialog.tsx en la lista de UI de /tags
AGENTS.md                                     # AMEND: bloque de convención «Eliminación de etiquetas sin uso (030)»
specs/001-family-wallet/spec.md               # AMEND: fila 030 → Completada con nota de cierre del ciclo de vida (FR-009)
```

**Structure Decision**: estructura vigente del monolito hexagonal (AGENTS.md). Cuatro ficheros productivos nuevos (caso de uso, action, diálogo, e2e) y amends puntuales (entidad + errores, puerto + repositorio, DTO + catálogo, `tag-catalog.tsx`, dobles de test, docs); páginas, esquema, migraciones y seed **intactos**. La e2e crea su etiqueta con histórico por SQL dentro de la spec (research §6) — el seed del repo no cambia y las 27 specs existentes no se re-anclan.

## Diagramas de diseño

### Componentes que intervienen

```mermaid
flowchart TB
    subgraph Primary["Adaptadores inbound"]
        Catalog["TagCatalog (AMEND: «Eliminar…» en filas inactivas con isDeletable; diálogo a nivel del listado)"]
        Dialog["DeleteTagDialog (NUEVO: AlertDialog estático, useActionState, error inline)"]
        Action["deleteTag action (NUEVO: Zod → DeleteTag → revalidatePath('/tags'))"]
    end

    subgraph Application["Aplicación (pura)"]
        ListUC["ListTagCatalog (AMEND: isDeletable = deletionBlocker(count) === null)"]
        UC["DeleteTag (NUEVO: findById → deletionBlocker → deleteIfUnused)"]
        Port["TagRepository (puerto, AMEND: +countMovementsByTag, +deleteIfUnused)"]
    end

    subgraph Domain["Dominio"]
        Tag["Tag (AMEND: +deletionBlocker(movementCount))"]
        Errors["TagNotInactiveError · TagInUseError (nuevos)<br/>ProtectedTagError · TagNotFoundError (existentes)"]
    end

    subgraph Outbound["Adaptador outbound"]
        Drizzle["DrizzleTagRepository (AMEND: GROUP BY tag_id · DELETE … AND NOT EXISTS)"]
    end

    ListUC -->|"findAll / countMovementsByTag"| Port
    ListUC -.->|"isDeletable por etiqueta"| Catalog
    Catalog -->|"⋮ «Eliminar…» + tag DTO"| Dialog
    Dialog -->|"form + hidden tagId"| Action
    Action -->|"execute({ id })"| UC
    UC -->|"findById / countMovementsByTag / deleteIfUnused"| Port
    Port -.->|implementa| Drizzle
    UC -.->|"consulta la regla"| Tag
    ListUC -.->|"consulta la regla"| Tag
    Tag -.->|devuelve| Errors
    UC -.->|lanza si no existe| Errors
```

> Dependencias siempre hacia el dominio (constitución VII). La regla de ciclo de vida vive en `Tag` y la consultan los dos casos de uso (affordance y guarda); la aplicación solo conoce el contrato del puerto («cuéntame cuántos movimientos tiene cada etiqueta» / «borra esta etiqueta si nadie la usa»); la UI no calcula nada (lee `isDeletable`); la condición de integridad viaja además en la sentencia del adaptador outbound.

### Secuencia — happy path (eliminar una etiqueta inactiva sin uso)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant P as "/tags page.tsx (server)"
    participant C as TagCatalog (client)
    participant D as DeleteTagDialog (AlertDialog)
    participant A as deleteTag (Server Action)
    participant UC as DeleteTag (aplicación)
    participant R as DrizzleTagRepository

    P->>R: ListTagCatalog: findAll() ∥ countMovementsByTag()
    R-->>P: tags + Map<tagId, movimientos>
    P->>P: CatalogTagDTO.isDeletable = tag.deletionBlocker(count) === null
    P-->>C: grupos renderizados (solo las inactivas sin uso ofrecen «Eliminar…»)
    U->>C: ⋮ de la fila inactiva → «Eliminar…»
    C->>D: monta instancia fresca a nivel del listado (tag: CatalogTagDTO)
    U->>D: «Eliminar» (submit del form, hidden tagId)
    D->>A: deleteTag(prevState, formData)
    A->>A: Zod tagId (falla → error, sin tocar nada)
    A->>UC: execute({ id: TagId })
    UC->>R: findById(id)
    R-->>UC: Tag (null → TagNotFoundError «La etiqueta ya no existe.» → revalida + error)
    UC->>R: countMovementsByTag()
    R-->>UC: counts
    UC->>UC: tag.deletionBlocker(counts.get(id) ?? 0)
    Note over UC: protegida / activa / en uso → lanza su error de dominio (sin escribir)
    UC->>R: deleteIfUnused(tag)
    R->>R: DELETE tags WHERE id = ? AND NOT EXISTS (movements con ese tag_id)
    R-->>UC: true (false en carrera → TagInUseError)
    A->>A: revalidatePath("/tags")
    A-->>D: { status: "success", message: "Etiqueta eliminada" }
    D->>D: onClose() + toast.success
    Note over C,P: la fila desaparece del catálogo sin recarga (URL intacta).<br/>Ninguna vista numérica cambia — la etiqueta no tenía movimientos
```

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

Sin violaciones. Notas de complejidad asumida (no excepciones constitucionales):

- **La regla de eliminabilidad en la entidad** (`Tag.deletionBlocker`) en vez de guardas inline en el caso de uso: no es una abstracción nueva, es un método de una entidad existente que evita escribir la misma regla dos veces (affordance + guarda); el conteo entra como parámetro porque es un dato relacional.
- **`deleteIfUnused` condicionado** en vez de un `DELETE` plano: una cláusula `NOT EXISTS` que hace que la integridad del histórico (SC-002) no dependa del `PRAGMA foreign_keys` ni de la ventana entre lectura y borrado (research §3); paridad con las escrituras condicionadas del repo (029/032/033).
- **SQL directo en la e2e** (`@libsql/client` sobre `e2e.sqlite`): fixture de setup/teardown, no vía de persistencia de producción (constitución V intacta; precedente `eliminar-cuenta.spec.ts` de 037).
- **Sin ADR** (FR-009): el borrado físico de filas de catálogo sin dependencias tiene precedente en 004 (absorbida de la fusión) y 037; la decisión de ciclo de vida queda en la spec y en el roadmap.

## Constitution Check (post-diseño, tras Phase 1)

| # | Principio | Estado post-diseño | Notas |
|---|---|---|---|
| I | Simplicidad Primero | ✅ PASS | Confirmado en el diseño: un método de entidad + dos de puerto + un flag de DTO resuelven todo; sin migración (el esquema ya materializa las unicidades y la FK), sin puerto nuevo, sin ADR. |
| II | Spec-Driven Development | ✅ PASS | research/data-model/contracts/quickstart trazan FR-001..FR-009, escenarios 1–8 y Edge Cases (matriz research §10, glosario data-model §8); las tres decisiones de clarify quedan congeladas en contratos; `/speckit.tasks` pendiente (siguiente paso del flujo). |
| III | Calidad Verificada | ✅ PASS | Cobertura por nivel (research §10): dominio (matriz del bloqueante), aplicación (re-validación sin escribir, carrera), integración libsql `:memory:` (conteo agregado, borrado, no-borrado), action (revalidación en éxito y not-found), componentes (diálogo estático, menús por fila), e2e con fixture SQL + teardown idempotente — y las 27 specs existentes intactas (research §6). |
| IV | TypeScript estricto + Zod | ✅ PASS | `deletionBlocker` devuelve `DomainError | null` (unión cerrada de errores de dominio); `Map<number, number>` y `boolean` en el puerto; `CatalogTagDTO.isDeletable` obligatorio; Zod coerce-int-positive en la action; dobles actualizados por el compilador. |
| V | Drizzle/SQLite | ✅ PASS | Sin migraciones ni seed: el esquema no cambia; lectura agregada y `DELETE` Drizzle dentro del adaptador del puerto; SQL directo solo como fixture e2e (setup/teardown). |
| VI | Español / inglés | ✅ PASS | Literales nuevos congelados en contracts (ítem de menú, diálogo, toasts, errores por condición); glosario ES↔EN (sin uso, eliminable, impedimento, fixture con histórico, borrado condicionado — data-model §8). |
| VII | Hexagonal + DDD táctico | ✅ PASS | Dirección de dependencias verificada en los diagramas: action → use case → puerto → adaptador; la regla vive en el dominio y la consultan aplicación y (vía DTO) UI; la UI renderiza un flag y textos estáticos (sin lógica); la condición SQL vive en el adaptador outbound. Diagrama de clases congelado en data-model §7. |
