import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@libsql/client";

const HISTORIED_TAG = "Libros";
const UNUSED_TAG = "Juguetes";
const MOVEMENT_NOTE = "Libros de agosto (fixture 030)";
const MONTH = "2026-08";
const CREATED_AT = "2026-12-01T00:00:00.000Z";

function tagCatalog(page: Page) {
  return page.getByRole("region", { name: "Catálogo de etiquetas" });
}

function tagRow(page: Page, name: string) {
  return tagCatalog(page).getByRole("listitem").filter({ hasText: name });
}

function movementList(page: Page) {
  return page.getByRole("region", { name: "Movimientos del mes" });
}

async function openTagMenu(page: Page, name: string) {
  await page.getByRole("button", { name: `Acciones de ${name}`, exact: true }).click();
  return page.getByRole("menu");
}

async function createTagFromCatalog(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "Nueva etiqueta" }).click();
  const dialog = page.getByRole("dialog", { name: "Nueva etiqueta" });
  await dialog.getByLabel("Nombre").fill(name);
  await dialog.getByRole("combobox", { name: "Categoría" }).click();
  await page.getByRole("option", { name: "General", exact: true }).click();
  await dialog.getByRole("button", { name: "Crear" }).click();
  await expect(page.getByText("Etiqueta creada")).toBeVisible({ timeout: 10_000 });
  await expect(dialog).not.toBeVisible();
}

async function deactivateTagFromCatalog(page: Page, name: string): Promise<void> {
  const menu = await openTagMenu(page, name);
  await menu.getByRole("menuitem", { name: "Desactivar…" }).click();

  const dialog = page.getByRole("alertdialog", { name: "Desactivar etiqueta" });
  await dialog.getByRole("button", { name: "Desactivar" }).click();

  await expect(page.getByText("Etiqueta desactivada")).toBeVisible({ timeout: 10_000 });
  await expect(dialog).not.toBeVisible();
  await expect(tagRow(page, name)).toHaveText(/Inactiva/, { timeout: 10_000 });
}

async function deleteTagFromCatalog(page: Page, name: string): Promise<void> {
  const menu = await openTagMenu(page, name);
  await menu.getByRole("menuitem", { name: "Eliminar…" }).click();

  const dialog = page.getByRole("alertdialog", { name: "Eliminar etiqueta" });
  await dialog.getByRole("button", { name: /^Eliminar$/ }).click();

  await expect(page.getByText("Etiqueta eliminada")).toBeVisible({ timeout: 10_000 });
  await expect(tagRow(page, name)).toHaveCount(0, { timeout: 10_000 });
}

async function wipeFixtureState(): Promise<void> {
  const client = createClient({ url: "file:./e2e.sqlite" });
  try {
    await client.execute({
      sql: "DELETE FROM movements WHERE note = ?",
      args: [MOVEMENT_NOTE],
    });
    await client.execute({
      sql: "DELETE FROM tags WHERE lower(name) IN (lower(?), lower(?))",
      args: [HISTORIED_TAG, UNUSED_TAG],
    });
  } finally {
    client.close();
  }
}

async function createFixtureState(): Promise<void> {
  await wipeFixtureState();
  const client = createClient({ url: "file:./e2e.sqlite" });
  try {
    const tag = await client.execute({
      sql: `INSERT INTO tags (name, slug, status, category_id)
            VALUES (?, 'libros', 'inactive', (SELECT id FROM tag_categories WHERE slug = 'general'))`,
      args: [HISTORIED_TAG],
    });
    await client.execute({
      sql: `INSERT INTO movements (account_id, type, date, note, amount_cents, nature, tag_id, created_at)
            VALUES (3, 'expense', '${MONTH}-12', ?, 1500, 'shared', ?, ?)`,
      args: [MOVEMENT_NOTE, Number(tag.lastInsertRowid), CREATED_AT],
    });
  } finally {
    client.close();
  }
}

async function viewTexts(page: Page, url: string, regions: string[]): Promise<string[]> {
  await page.goto(url);
  return Promise.all(
    regions.map((name) => page.getByRole("region", { name, exact: true }).innerText()),
  );
}

test.describe("eliminación de etiquetas sin uso (030)", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    await createFixtureState();
  });

  test.afterAll(async () => {
    await wipeFixtureState();
  });

  test("E1: la inactiva con histórico no ofrece la eliminación (esc. 5, FR-002)", async ({
    page,
  }) => {
    await page.goto("/tags");

    await expect(tagRow(page, HISTORIED_TAG)).toHaveText(/Inactiva/);

    const menu = await openTagMenu(page, HISTORIED_TAG);
    await expect(menu.getByRole("menuitem")).toHaveText(["Mover a categoría…", "Reactivar"]);
  });

  test("E2: la activa sin «Eliminar…» se desactiva primero y entonces ofrece Reactivar + Eliminar… (esc. 1/6, FR-001)", async ({
    page,
  }) => {
    await page.goto("/tags");
    await createTagFromCatalog(page, UNUSED_TAG);

    const activeMenu = await openTagMenu(page, UNUSED_TAG);
    await expect(activeMenu.getByRole("menuitem")).toHaveText([
      "Mover a categoría…",
      "Renombrar…",
      "Fusionar en otra…",
      "Desactivar…",
    ]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await deactivateTagFromCatalog(page, UNUSED_TAG);

    const inactiveMenu = await openTagMenu(page, UNUSED_TAG);
    await expect(inactiveMenu.getByRole("menuitem")).toHaveText([
      "Mover a categoría…",
      "Reactivar",
      "Eliminar…",
    ]);
  });

  test("E3: diálogo con los textos congelados y Cancelar no tiene efecto (esc. 2/3, FR-004)", async ({
    page,
  }) => {
    await page.goto("/tags");

    const menu = await openTagMenu(page, UNUSED_TAG);
    await menu.getByRole("menuitem", { name: "Eliminar…" }).click();

    const dialog = page.getByRole("alertdialog", { name: "Eliminar etiqueta" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(
      `"${UNUSED_TAG}" desaparecerá del catálogo de forma definitiva: no hay papelera ni forma de deshacerlo.`,
    );
    await expect(dialog).toContainText(
      "No tiene movimientos asociados, así que ninguna cifra cambiará.",
    );

    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).not.toBeVisible();
    await expect(tagRow(page, UNUSED_TAG)).toBeVisible();
  });

  test("E4: confirmar tuesta, hace desaparecer la fila sin navegación y las vistas numéricas quedan idénticas (esc. 4/8, FR-006)", async ({
    page,
  }) => {
    const summaryRegions = ["Resumen global de Agosto de 2026"];
    const annualRegions = ["Cuenta de resultados de 2026", "Desglose de gastos por tag"];
    const summaryBefore = await viewTexts(page, `/summary?month=${MONTH}`, summaryRegions);
    const annualBefore = await viewTexts(page, "/annual?year=2026", annualRegions);

    await page.goto("/tags");
    const menu = await openTagMenu(page, UNUSED_TAG);
    await menu.getByRole("menuitem", { name: "Eliminar…" }).click();

    const dialog = page.getByRole("alertdialog", { name: "Eliminar etiqueta" });
    await dialog.getByRole("button", { name: /^Eliminar$/ }).click();

    await expect(page.getByText("Etiqueta eliminada")).toBeVisible({ timeout: 10_000 });
    await expect(tagRow(page, UNUSED_TAG)).toHaveCount(0, { timeout: 10_000 });
    expect(page.url()).toContain("/tags");

    expect(await viewTexts(page, `/summary?month=${MONTH}`, summaryRegions)).toEqual(summaryBefore);
    expect(await viewTexts(page, "/annual?year=2026", annualRegions)).toEqual(annualBefore);
  });

  test("E5: el nombre queda liberado — recrear con el mismo nombre es una creación nueva (esc. 7)", async ({
    page,
  }) => {
    await page.goto("/tags");
    await createTagFromCatalog(page, UNUSED_TAG);

    await deactivateTagFromCatalog(page, UNUSED_TAG);
    await deleteTagFromCatalog(page, UNUSED_TAG);
  });

  test("E6: borrar el movimiento del fixture habilita la eliminación de la antigua con histórico (FR-002 dinámico)", async ({
    page,
  }) => {
    await page.goto(`/accounts/3?month=${MONTH}`);
    await expect(
      movementList(page).getByRole("listitem").filter({ hasText: MOVEMENT_NOTE }),
    ).toBeVisible({ timeout: 10_000 });

    await movementList(page)
      .getByRole("button", { name: `Eliminar ${MOVEMENT_NOTE}` })
      .first()
      .click();
    const movementDialog = page.getByRole("alertdialog", { name: "Eliminar movimiento" });
    await movementDialog.getByRole("button", { name: /^Eliminar$/ }).click();
    await expect(
      movementList(page).getByRole("listitem").filter({ hasText: MOVEMENT_NOTE }),
    ).toHaveCount(0, { timeout: 10_000 });

    await page.goto("/tags");
    const menu = await openTagMenu(page, HISTORIED_TAG);
    await expect(menu.getByRole("menuitem", { name: "Eliminar…" })).toBeVisible();
    await menu.getByRole("menuitem", { name: "Eliminar…" }).click();

    const tagDialog = page.getByRole("alertdialog", { name: "Eliminar etiqueta" });
    await tagDialog.getByRole("button", { name: /^Eliminar$/ }).click();

    await expect(page.getByText("Etiqueta eliminada")).toBeVisible({ timeout: 10_000 });
    await expect(tagRow(page, HISTORIED_TAG)).toHaveCount(0, { timeout: 10_000 });
  });
});
