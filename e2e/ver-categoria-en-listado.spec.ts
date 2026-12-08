import { expect, test, type Page } from "@playwright/test";

const ACCOUNT_URL = "/accounts/2?month=2026-11";
const ACCOUNT_NAME = "Cuenta de Miembro B";

const CATEGORY_A = "Restaurantes";
const CATEGORY_B = "Comida";
const TAG_NAME = "Comida fuera de casa";
const OWN_NOTE = "Gasto e2e categoría";
const SEED_TAG_NOTE = "Gasto e2e ocio";
const SEED_TAG = "Ocio";

function movementList(page: Page) {
  return page.getByRole("region", { name: "Movimientos del mes" });
}

async function openCreateTagDialog(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "Nueva etiqueta" }).click();
  const dialog = page.getByRole("dialog", { name: "Nueva etiqueta" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Nombre").fill(name);
}

async function createCategoryByInference(page: Page, name: string): Promise<void> {
  await openCreateTagDialog(page, name);
  await page.getByRole("dialog", { name: "Nueva etiqueta" }).getByRole("button", { name: "Crear" }).click();

  await expect(page.getByText("Categoría creada")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("dialog", { name: "Nueva etiqueta" })).not.toBeVisible();
}

async function createTagWithParent(page: Page, name: string, parent: string): Promise<void> {
  await openCreateTagDialog(page, name);
  const dialog = page.getByRole("dialog", { name: "Nueva etiqueta" });
  await dialog.getByRole("combobox", { name: "Categoría" }).click();
  await page.getByRole("option", { name: parent, exact: true }).click();
  await dialog.getByRole("button", { name: "Crear" }).click();

  await expect(page.getByText("Etiqueta creada")).toBeVisible({ timeout: 10_000 });
  await expect(dialog).not.toBeVisible();
}

async function registerMovement(
  page: Page,
  fields: { note: string; amount: string; date: string; tag: string },
): Promise<void> {
  await page.getByRole("button", { name: "Nuevo movimiento" }).click();
  const dialog = page.getByRole("dialog", { name: "Nuevo movimiento" });
  await expect(dialog).toBeVisible();

  await page.getByLabel("Fecha", { exact: true }).fill(fields.date);
  await page.getByLabel("Nota", { exact: true }).fill(fields.note);
  await page.getByLabel("Importe (€)").fill(fields.amount);
  await page.getByRole("radio", { name: "Personal", exact: true }).check();

  await page.getByRole("combobox", { name: "Etiqueta" }).click();
  await page.getByRole("option", { name: fields.tag, exact: true }).click();

  await page.getByRole("button", { name: "Guardar y cerrar" }).click();
  await expect(page.getByText("Movimiento guardado").last()).toBeVisible({ timeout: 10_000 });
  await expect(dialog).not.toBeVisible();

  await expect(
    movementList(page)
      .getByRole("listitem")
      .filter({ hasText: fields.note })
      .first(),
  ).toBeVisible({ timeout: 10_000 });
}

test.describe("categoría visible en el chip del listado (flujo crítico)", () => {
  test.describe.configure({ mode: "serial" });

  test("V1: crear categoría real y etiqueta propia en /tags", async ({ page }) => {
    await page.goto("/tags");
    await expect(page.getByRole("heading", { name: "Etiquetas", exact: true })).toBeVisible();

    await createCategoryByInference(page, CATEGORY_A);
    await createCategoryByInference(page, CATEGORY_B);
    await createTagWithParent(page, TAG_NAME, CATEGORY_A);
  });

  test("V2: el chip muestra «{Categoría} · {Etiqueta}» y la genérica queda sin prefijo", async ({
    page,
  }) => {
    await page.goto(ACCOUNT_URL);
    await expect(page.getByRole("heading", { name: ACCOUNT_NAME, exact: true })).toBeVisible();

    await registerMovement(page, {
      note: OWN_NOTE,
      amount: "12,50",
      date: "2026-11-05",
      tag: TAG_NAME,
    });
    await registerMovement(page, {
      note: SEED_TAG_NOTE,
      amount: "9,00",
      date: "2026-11-06",
      tag: SEED_TAG,
    });

    const ownRow = movementList(page)
      .getByRole("listitem")
      .filter({ hasText: OWN_NOTE })
      .first();
    await expect(ownRow).toContainText(`${CATEGORY_A} · ${TAG_NAME}`);

    const seedRow = movementList(page)
      .getByRole("listitem")
      .filter({ hasText: SEED_TAG_NOTE })
      .first();
    await expect(seedRow.getByText(SEED_TAG, { exact: true })).toBeVisible();
    await expect(seedRow).not.toContainText("·");
  });

  test("V3: mover la etiqueta a otra categoría en /tags refresca el chip al volver", async ({
    page,
  }) => {
    await page.goto("/tags");

    await page.getByRole("button", { name: `Acciones de ${TAG_NAME}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Mover a categoría…" }).click();
    const moveDialog = page.getByRole("dialog", { name: "Mover etiqueta" });
    await moveDialog.getByRole("combobox", { name: "Categoría" }).click();
    await page.getByRole("option", { name: CATEGORY_B, exact: true }).click();
    await moveDialog.getByRole("button", { name: "Mover" }).click();
    await expect(page.getByText(`Etiqueta movida a ${CATEGORY_B}`)).toBeVisible({ timeout: 10_000 });

    await page.goto(ACCOUNT_URL);
    const ownRow = movementList(page)
      .getByRole("listitem")
      .filter({ hasText: OWN_NOTE })
      .first();
    await expect(ownRow).toContainText(`${CATEGORY_B} · ${TAG_NAME}`);
    await expect(ownRow).not.toContainText(CATEGORY_A);
  });
});
