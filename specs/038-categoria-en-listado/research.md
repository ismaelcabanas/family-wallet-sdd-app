# Research: Categoría visible en el chip de etiqueta del listado de movimientos (038)

**Feature**: 038-categoria-en-listado | **Fecha**: 2026-12-08

---

## Contexto

038 es una feature de **lectura pura**: el chip de etiqueta de cada fila del listado mensual de la página de cuenta (`/accounts/{id}?month=…`) pasa a mostrar la **categoría** de la etiqueta como prefijo — un único chip compuesto «{Categoría} · {Etiqueta}» —, ocultando la genérica «General». La jerarquía categoría → etiqueta existe desde 026 (pertenencia obligatoria y única, `tags.category_id` NOT NULL FK `ON DELETE RESTRICT`) y hoy solo es visible en `/tags` (árbol 027), en el Select «Etiqueta» agrupado de los formularios (027) y en el informe anual por categorías (015). Sin cambios de escritura, dominio, esquema, migraciones, seed ni agregados (FR-003).

Diagnóstico verificado en código: la fila del listado solo conoce `{ id, name, slug, status }` de su etiqueta (`MovementTagDTO`, `src/application/movement/dto.ts:26-31`) — la categoría no viaja con la lectura del mes. El `leftJoin` de `selectMonthRows` (`src/infrastructure/db/DrizzleMovementRepository.ts:82-101`) une `movements → tags` y nunca toca `tag_categories`. Las acciones de categoría revalidan únicamente `/tags` (`move-tag-to-category.action.ts:52`, `rename-category.action.ts:54`) porque 026 las acotó a esa vista.

---

## R1. Vía de llegada de la categoría a la fila: amend de `MovementTagDTO` con `category`

**Decisión**: extender `MovementTagDTO` con un campo anidado `category: MovementTagCategoryDTO | null`, donde `MovementTagCategoryDTO = { name: string; isDefault: boolean }`, y materializarlo en la lectura del mes existente:

- `DrizzleMovementRepository.selectMonthRows()`: añade al SELECT `tagCategoryName: tagCategories.name` y `tagCategorySlug: tagCategories.slug` con un segundo `leftJoin(tagCategories, eq(tagCategories.id, tags.categoryId))` — misma query, dos columnas y un join más sobre una tabla diminuta (una fila por categoría). Cubre las cuatro lecturas del builder compartido (`listByMonthAndAccount`, `listByMonth`, `listByYear`, `listByYearAndAccount` — 035) sin tocar firmas.
- `movement.mapper.ts`: `MovementJoinedRow` gana `tagCategoryName`/`tagCategorySlug: string | null`; `mapJoinedRowToMovementDTO` compone `tag.category = { name, isDefault: isDefaultCategorySlug(tagCategorySlug) }` cuando ambos son no nulos, `null` en caso contrario. `isDefaultCategorySlug` es el módulo puro del dominio (`src/domain/tag-category/DefaultCategory.ts`, espejo de `DEFAULT_CATEGORY_SLUG`) — el adaptador puede importarlo (dependencia hacia el dominio, constitución VII).
- `category: null` solo es posible si el join pierde la fila (estructuralmente imposible: `category_id` NOT NULL + FK `RESTRICT`); la degradación es «sin prefijo», nunca un error.

Es un **amend consciente y documentado del congelamiento de 027** (segundo amend, con el precedente de 034 `status`): la spec lo deja explícitamente al plan (asunción: «El DTO de la etiqueta de las filas está congelado por 027… con el precedente del amend de 034»).

**Rationale**:

- FR-003 exige que la categoría «viaje con la lectura del mes hasta la fila»: el join natural ya vive en esa lectura. La categoría se muestra justo donde `MovementTagDTO` se muestra — su sitio natural es el DTO (mismo argumento que 034 R1 para `status`).
- `isDefault` (y no el slug crudo) en el DTO: paridad con `CategoryDTO` (`src/application/tag-category/dto.ts`, usado por `ActiveTagGroupDTO.category` y el árbol de `/tags`) — la condición de genérica ya viaja así por otras fronteras. La decisión de ocultarla (FR-002, «por el momento», reversible) queda en la UI: el dato no se poda en el mapper.
- El cálculo de `isDefault` a partir del slug vive en UN punto (mapper); la UI nunca ve slugs de categoría ni recalcula nada.
- Coste real del amend: una interfaz pequeña + dos columnas + un join + el mapper; TypeScript estricto señala todos los fixtures que construyen `tag: { … }` (~10 ficheros de tests) — actualización mecánica, paridad exacta del amend de 034.

**Alternativas consideradas**:

- **Composición en lectura estilo 015** (la página lee el catálogo completo y compone un `Map<tagId, {name, isDefault}>` inyectado por props): rechazada — 015 la eligió porque `categoryId` era una relación consumida por un único agregado anual (una sola query mañosa); aquí el dato se consume en cada fila del listado, añade una lectura extra por render y encadena la señal por props (página → listado) para reconciliarla contra `movement.tag.id` — más moving parts que un join en la query que ya existe (Simplicidad Primero, I).
- **Exponer `categorySlug` en el DTO y decidir en el cliente con `isDefaultCategorySlug`** (patrón `isProtectedTagSlug` de 029): rechazado — `isProtectedTagSlug` en el cliente gatea una *acción* (exclusión de selección) que la fila debe poder decidir sola; aquí la genérica es una decisión de *presentación* de un dato ya resuelto. `isDefault` llega computed y la UI no importa lógica nueva.
- **Boolean plano `categoryName`/`categoryIsDefault`** en vez de objeto anidado: rechazado por semántica de nulidad difusa (`categoryIsDefault: false` con `categoryName: null` no significa nada); el objeto `| null` modela «categoría resuelta o no» en un solo campo.

---

## R2. Presentación del chip compuesto (confirma la conjetura de estilo de la spec)

**Decisión** (asunción 1 de la spec: «un único chip con el aspecto actual, la categoría como prefijo en tono apagado y “·” como separador; el estilo final se confirma en el plan»):

- **Chip activo** (idéntico a hoy sin prefijo; con categoría real):

  ```tsx
  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
    {showPrefix ? (
      <span className="text-muted-foreground/80">
        {category.name}
        <span aria-hidden="true"> · </span>
      </span>
    ) : null}
    {movement.tag.name}
  </span>
  ```

- **Chip inactivo (034)**: mismo prefijo dentro del tratamiento desaturado; `title="{Categoría} · {Etiqueta} (inactiva)"`, `data-inactive="true"` y sufijo accesible « (inactiva)» intactos al final del contenido.
- `showPrefix = tag.category !== null && !tag.category.isDefault` — una única regla uniforme para ambos tratamientos, cualquier cuenta/mes y con el modo selección activo (el chip vive en la celda de contenido, ajena al checkbox).
- **Tono subordinado**: `text-muted-foreground/80` (color-mix sobre el token) — subordina el prefijo al nombre en el chip activo (gris medio sobre casi-negro en `bg-secondary`) y también en el inactivo (el conjunto ya es apagado; el prefijo queda un escalón por debajo). Vocabulario existente del repo (`bg-muted/40` en el propio componente) con Tailwind v4; verificado sobre los tokens de ambos temas (`--secondary`/`--secondary-foreground`/`--muted-foreground` en `globals.css`).
- **Separador «·»** (confirma la conjetura): dentro del span del prefijo (hereda el tono) y `aria-hidden` — el nombre accesible del chip es «{Categoría} {Etiqueta}» limpio, sin anuncios raros del punto medio (FR-001: legible con categoría y etiqueta; ambos textos viajan).
- **Sin recorte** (edge case de nombre largo, SC-005): el chip ya envuelve por defecto (la fila es `flex flex-wrap`, el contenedor `min-w-0 flex-col`); no se añade `truncate` ni `whitespace-nowrap` — el texto completo puede ocupar más líneas.
- **Sin atributos data nuevos** ni `title` nuevo en el chip activo: las aserciones (unit y e2e) usan texto exacto del chip; el ancla estable de 034 (`data-inactive`) sigue siendo la única.
- **Genérica oculta (FR-002)**: cae por `showPrefix` — la condición viaja en `isDefault` (derivada del slug, nunca del nombre visible: renombrar «General» a «Otros» no la muestra; escenario 8). Revertir la decisión del propietario es quitar la guarda en un solo sitio.
- **Protegidas**: regla uniforme — «Aportación Común»/«Ahorro» nacen en la genérica (sin prefijo por `isDefault`) y, si el propietario las mueve a una categoría real, muestran el prefijo como cualquier etiqueta (edge case de la spec; la protección no afecta a lo que se muestra).

**Alternativas consideradas**: dos chips (rechazado por la decisión cerrada del propietario — ruido en una fila ya densa); texto secundario bajo la etiqueta (rompe la compactidad de la fila); solo `title`/tooltip (FR-001 exige visibilidad directa, no interacción); `opacity-75` (equivalente pero dependiente del color heredado en vez de un token propio); recorte con `truncate` (contradice el edge case de nombre largo).

---

## R3. Revalidación ampliada (FR-004): las acciones de categoría refrescan la página de cuenta

**Decisión**: `moveTagToCategory` y `renameCategory` pasan de `revalidatePath("/tags")` a **`revalidatePath("/", "layout")`** — exactamente el mecanismo que ya usan todas las operaciones de etiquetas visibles fuera de `/tags` (`rename-tag`, `merge-tags`, `deactivate/reactivate-tag`, `create-tag`: Select «Etiqueta» de la página de cuenta, ver 027). `deleteCategory` se queda en `/tags`: solo elimina categorías **vacías** (026, `CategoryNotEmptyError`), de modo que ninguna fila de ningún listado puede referenciarla — no hay nada que refrescar fuera del catálogo.

- Tests afectados: `move-tag-to-category.action.test.ts:50` y `rename-category.action.test.ts:44` (aserción `toHaveBeenCalledWith("/tags")` → `("/", "layout")`); `delete-category.action.test.ts` sin cambios.
- **Collateral cubierto y bienvenido**: desde 027 el Select «Etiqueta» de la página de cuenta agrupa por categorías (`ListGroupedActiveTags` → `tagGroups`), pero `renameCategory` solo revalidaba `/tags` — los nombres de grupo del Select quedaban obsoletos en la página de cuenta hasta otra revalidación. Con el layout, renombrar/mover refresca chips **y** grupos del Select en la misma pasada. Es la ampliación de alcance que la propia spec anuncia («026 acotó el refresco… esta feature la hace visible en la página de cuenta y amplía ese alcance»).

**Rationale**: la revalidación por layout es el patrón probado del repo para «este dato cambió y vive en varias vistas» (034 lo usa para el estado de las etiquetas y su e2e verifica el refresco del chip al volver a la cuenta); acotar a `/accounts/[accountId]` con layout seguiría necesitando el layout para el resto de vistas con etiquetas — más frágil y sin ganancia.

**Alternativas consideradas**: `revalidatePath("/accounts/[accountId]", "page")` + `/tags` (rechazado: no cubre `/summary` ni el informe anual, que también muestran nombres de etiquetas/categorías vía 015, y obliga a enumerar rutas); no revalidar nada nuevo (viola FR-004/SC-004).

---

## R4. Alcance intacto por diseño (FR-003/FR-005)

**Decisión**: sin cambios en dominio (`Tag`, `TagCategory`, `DefaultCategory`, errores), casos de uso, puertos, esquema/migraciones/seed (la columna `tags.category_id` existe desde 0008), formularios (Select ya agrupado, 027), `/summary`, `/annual`, informes, importador (028/036), materializaciones y KPIs. El amend de R1 es de presentación: los agregados que consumen `MovementDTO` ignoran `tag.category` (lo llevan encima, no lo leen — paridad del amend 034). La página de cuenta (`src/app/accounts/[accountId]/page.tsx`) no cambia: la misma lectura sirve el dato nuevo.

---

## R5. e2e: última posición alfabética, combinación propia, sin limpieza

**Decisión**: nuevo `e2e/ver-categoria-en-listado.spec.ts` — **cuenta 2 (Cuenta de Miembro B) × 2026-11**, serial dentro del fichero (convención AGENTS.md), fichero cuyo nombre lo coloca **último** en el orden alfabético que `workers: 1` impone (hoy el último es `retag-masivo.spec.ts`, «r»; «v…» corre tras él).

- **Combinación verificada libre**: cuenta 2 usa 2026-02 (retag-masivo), 2026-03 (panel-cuentas), 2026-04 (pagina-cuenta), 2026-05 (aportacion-manual), 2026-08/09 (edicion/gestion-tags), 2025-03/07/11 y 2024-08 (kpi-ahorro-anual), 2027-01/07 (cuenta-resultados-anual) y el mes en curso (porcentaje-ahorro, descuento-gastos-comunes, cuenta-kpi-gasto-personal, aportacion-comun). **Ningún spec toca 2026-11 ni lee agregados de ese mes/año-cuenta tras él** (corre el último).
- **Recorrido** (FR-006): crear categoría real + etiqueta propia en `/tags` («Nueva etiqueta» sin padre crea la categoría; con padre crea la etiqueta en ella, 027) → registrar un gasto con esa etiqueta en la cuenta × mes → la fila muestra «{Categoría} · {Etiqueta}» (exacto) y una fila con etiqueta del seed (genérica) muestra el chip sin prefijo → mover la etiqueta a una segunda categoría en `/tags` → al volver a la página de cuenta, el chip muestra la categoría nueva (FR-004/SC-004).
- **Residuo sin limpieza** (deliberado): el movimiento, la etiqueta y las categorías quedan — ningún spec corre después; `pretest:e2e` recrea la BD en cada tanda. Riesgo para el futuro: un spec nuevo con nombre u/v/w/… correría tras él — la convención de «combinación cuenta/mes propia» ya lo protege (los residuos viven en cuenta 2 × 2026-11 + catálogo con dos categorías propias).
- **Robustez ante el residuo ajeno**: al abrir cuenta 2 × 2026-11, los materializadores pueden crear filas ajenas (ingreso regular si la config activa cubre ese mes, aportación/ahorro del mes — verificados inofensivos: sin chip o chip de genérica sin prefijo); todas las aserciones filtran por nota propia o texto exacto del chip compuesto.
- **Auditoría de los chips existentes (cero regresión esperada)**: todas las etiquetas del seed viven en la genérica (backfill 0008) → chips pixel-idénticos. Los únicos movimientos con etiqueta en categoría real durante la tanda son de specs propios que limpian (categorias-tags G8, jerarquia J5) o restauran (move a General), y sus aserciones de fila usan `toContainText` («Mercadona» en G5, «Netflix» en J4) — el prefijo no las rompe. `etiquetas-inactivas` usa etiquetas de la genérica y `title` «{nombre} (inactiva)» sin prefijo — intacto.

**Rationale**: constitución III (flujo crítico e2e) + convención de aislamiento; la posición última elimina la única familia de riesgo real (residuos que rompen contadores exactos de catálogo: G1 «14 etiquetas»/G2 «2 grupos»/G8 «15 etiquetas» de categorias-tags, J1 `nth(1)` de jerarquia) sin obligar a una limpieza imposible (las etiquetas no se borran, solo se desactivan/fusionan — un residuo en General rompería los cardinales de categorias-tags si corriéramos antes).

**Alternativas consideradas**: nombre natural `categoria-en-listado.spec.ts` (posición «c», antes de categorias-tags) con limpieza total — rechazado: la etiqueta propia residual en General rompería los cardinales exactos de G1/G8 aunque se moviera y borrara la categoría (la fusión deja la etiqueta inactiva en el catálogo); usar cuenta 1 (2026-11 también libre ahí) — equivalente, cuenta 2 elegida por maximizar la distancia de los specs de cuenta 1 (jerarquia/categorias/etiquetas-inactivas).

---

## R6. Mapa de tests (FR-006)

**Decisión** (co-localizados junto al SUT):

- **Repositorio** (`DrizzleMovementRepository.test.ts`): la lectura del mes sirve la categoría — etiqueta en categoría real → `tag.category = { name, isDefault: false }`; en la genérica → `{ name: "General", isDefault: true }` (también con la genérica **renombrada** — slug intacto); sin etiqueta → `tag === null`. Paridad en las lecturas del builder compartido (mes+cuenta y, al menos una, mes/año).
- **Componentes (jsdom)** (`grouped-movement-list.test.tsx`, describe 038):
  - chip activo con categoría real: texto «{Categoría} · {Etiqueta}», prefijo con `text-muted-foreground/80`, sin `title`, sin `data-inactive`;
  - chip inactivo con categoría real (034): prefijo + `title` «{Categoría} · {Etiqueta} (inactiva)» + sufijo sr-only al final;
  - genérica oculta (y genérica renombrada — `isDefault: true` con otro nombre): chip exactamente como hoy (sin prefijo, sin separador);
  - fila sin etiqueta: sin chip;
  - chip compuesto visible en modo selección con la fila seleccionable;
  - protegida movida a categoría real: muestra prefijo (regla uniforme);
  - nombres largos: el chip conserva el texto completo (sin `truncate`).
- **Actions**: `move-tag-to-category` y `rename-category` revalidan `("/", "layout")` (FR-004); `delete-category` sigue en `/tags`.
- **e2e**: ver R5.
- **Fixtures del amend**: todo constructor de `MovementTagDTO` en tests (~10 ficheros: application/movement, UI de listado y diálogos de movimiento) añade `category` — el typecheck los señala; actualización mecánica (`category: { name: "General", isDefault: true }` por defecto, `null` para corruptos).

**Rationale**: espejo del mapa de 034 adaptado a feature de lectura pura; las reglas de dominio, mapeo de errores y formularios ya tienen cobertura y no cambian.

---

## Resumen de NEEDS CLARIFICATION (resueltos)

La Technical Context no arrastraba incógnitas de stack (feature de presentación sobre el monolito existente). Las decisiones que la spec dejaba al plan quedan resueltas: **R1** (amend del DTO con `category: { name, isDefault } | null`, segundo leftJoin, `isDefault` computed en el mapper), **R2** (estilo definitivo del chip compuesto: prefijo `text-muted-foreground/80`, separador «·» aria-hidden, title compuesto solo en inactivo), **R3** (mecanismo de refresco: revalidación de layout en move/rename) y **R5** (aislamiento e2e por posición alfabética última + combinación propia).
