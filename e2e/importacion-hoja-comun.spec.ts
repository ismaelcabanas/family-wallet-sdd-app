import { expect, test, type Page } from "@playwright/test";

const COMMON_SHEET_COLUMNS = [
  "Fecha de Operación",
  "Concepto",
  "Descripción",
  "Tipo de Transacción",
  "Importe",
  "Categoría",
  "Balance",
  "Gastos Alimentación",
  "Recibos Hogar",
  "Gastos Hipoteca",
  "Gastos Colegio",
  "Gastos Coche",
  "Otros Gastos",
];

const PERSONAL_SHEET_COLUMNS = [
  "Fecha de Operación",
  "Concepto",
  "Descripción",
  "Tipo de Transacción",
  "Importe",
  "Categoría",
  "Balance",
  "Aportación Común",
  "Gastos Comunes",
  "Gastos Personales",
  "Ahorro",
  "Gastos Alimentación",
  "Ahorro Total",
];

function csvRow(cells: string[]): string {
  return cells
    .map((cell) =>
      cell.includes(",") || cell.includes('"') ? `"${cell.replace(/"/g, '""')}"` : cell,
    )
    .join(",");
}

function sheetRow(overrides: Partial<Record<0 | 1 | 2 | 3 | 4 | 5, string>> = {}): string {
  const cells = ["", "", "", "", "", "", "", "", "", "", "", "", ""];
  for (const [index, value] of Object.entries(overrides)) {
    cells[Number(index)] = value;
  }
  return csvRow(cells);
}

function sheetCsv(rows: string[], columns: string[] = COMMON_SHEET_COLUMNS): Buffer {
  return Buffer.from([columns.join(","), ...rows].join("\r\n") + "\r\n", "utf-8");
}

const HAPPY_ROWS = [
  sheetRow({ 0: "2/4/2027", 1: "Luz abril", 3: "Gasto", 4: "42.21", 5: "Hogar" }),
  sheetRow({ 1: "Comunidad", 3: "Gasto", 4: "138.67", 5: "Hogar" }),
  sheetRow({ 1: "Nomina", 3: "Ingreso", 4: "2000" }),
  sheetRow({ 0: "15/4/2027", 1: "Agua", 3: "Gasto", 4: "", 5: "Hogar" }),
];

async function selectAccountAndMonth(page: Page): Promise<void> {
  await page.goto("/import");
  await page.getByRole("combobox", { name: "Cuenta" }).click();
  await page.getByRole("option", { name: "Cuenta común" }).click();
  await page.getByRole("combobox", { name: "Mes" }).click();
  await page.getByRole("option", { name: "Abril de 2027" }).click();
}

async function attachCsv(page: Page, csv: Buffer): Promise<void> {
  await page.setInputFiles("#import-sheet-file", {
    name: "abril-2027.csv",
    mimeType: "text/csv",
    buffer: csv,
  });
}

function movementList(page: Page) {
  return page.getByRole("region", { name: "Movimientos del mes" });
}

test.describe("importación de la hoja mensual de la cuenta común (036)", () => {
  test.describe.configure({ mode: "serial" });

  test("H1: subida → previsualización con ignoradas y naturaleza compartida → confirmación → listado en Cuenta común · abril 2027", async ({
    page,
  }) => {
    await selectAccountAndMonth(page);
    await attachCsv(page, sheetCsv(HAPPY_ROWS));

    await page.getByRole("button", { name: "Previsualizar importación" }).click();

    const summary = page.getByRole("region", { name: "Resumen de la importación" });
    await expect(summary).toBeVisible({ timeout: 10_000 });
    await expect(summary.getByText("3 movimientos para Cuenta común · Abril de 2027")).toBeVisible();
    await expect(summary.getByText(/Gastos compartidos:.*180,88/)).toBeVisible();
    await expect(summary.getByText(/Gastos personales:.*0,00/)).toBeVisible();
    await expect(summary.getByText(/Ingresos:.*2000,00/)).toBeVisible();
    await expect(
      summary.getByRole("region", { name: "Filas ignoradas" }).getByText("Fila 5: gasto previsto sin importe"),
    ).toBeVisible();

    const table = summary.getByRole("table", { name: "Movimientos detectados" });
    const luz = table.getByRole("row", { name: /Luz abril/ });
    await expect(luz).toContainText("Compartido");
    await expect(luz).toContainText("2 de abril de 2027");
    const comunidad = table.getByRole("row", { name: /Comunidad/ });
    await expect(comunidad).toContainText("Compartido");

    await page.getByRole("button", { name: "Confirmar importación (3 movimientos)" }).click();

    await expect(page.getByText("Importación completada: 3 movimientos")).toBeVisible({
      timeout: 10_000,
    });
    await page
      .getByRole("link", { name: "Ver los movimientos en Cuenta común · Abril de 2027" })
      .click();

    await expect(page).toHaveURL(/\/accounts\/3\?month=2027-04/);
    await expect(movementList(page).getByRole("heading", { name: "1 de abril de 2027" })).toBeVisible();
    await expect(movementList(page).getByRole("heading", { name: "2 de abril de 2027" })).toBeVisible();

    const luzItem = movementList(page).getByRole("listitem").filter({ hasText: "Luz abril" });
    await expect(luzItem).toBeVisible({ timeout: 10_000 });
    await expect(luzItem).toContainText("−42,21");
    await expect(luzItem).toContainText("Común");
    await expect(luzItem).toContainText("Hogar");

    const comunidadItem = movementList(page).getByRole("listitem").filter({ hasText: "Comunidad" });
    await expect(comunidadItem).toBeVisible();
    await expect(comunidadItem).toContainText("−138,67");
    await expect(comunidadItem).toContainText("Común");
    await expect(comunidadItem).toContainText("Hogar");

    const nominaItem = movementList(page).getByRole("listitem").filter({ hasText: "Nomina" });
    await expect(nominaItem).toBeVisible();
    await expect(nominaItem).toContainText("+2000,00");
  });

  test("H2: fila con fecha en dialecto inválido → error por fila, confirmar deshabilitado y nada creado (SC-003)", async ({
    page,
  }) => {
    await selectAccountAndMonth(page);
    await attachCsv(
      page,
      sheetCsv([
        sheetRow({ 0: "2/4/2027", 1: "Válido", 3: "Gasto", 4: "10", 5: "Ocio" }),
        sheetRow({ 0: "11-4-2027", 1: "Roto", 3: "Gasto", 4: "16", 5: "Ocio" }),
      ]),
    );

    await page.getByRole("button", { name: "Previsualizar importación" }).click();

    const summary = page.getByRole("region", { name: "Resumen de la importación" });
    await expect(summary).toBeVisible({ timeout: 10_000 });
    await expect(
      summary
        .getByRole("alert", { name: "Filas con error" })
        .getByText('Fila 3: La fecha "11-4-2027" no tiene el formato esperado (día/mes/año, p. ej. 15/11/2026).'),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Confirmar importación (1 movimiento)" }),
    ).toBeDisabled();

    await page.goto("/accounts/3?month=2027-04");
    await expect(
      movementList(page).getByRole("listitem").filter({ hasText: "Válido" }),
    ).toHaveCount(0);
  });

  test("H3: hoja personal subida con Cuenta común → rechazo cruzado de estructura sin previsualización ni altas", async ({
    page,
  }) => {
    await selectAccountAndMonth(page);
    await attachCsv(
      page,
      sheetCsv(
        [sheetRow({ 1: "Nada", 3: "Gasto", 4: "10", 5: "Ocio" })],
        PERSONAL_SHEET_COLUMNS,
      ),
    );

    await page.getByRole("button", { name: "Previsualizar importación" }).click();

    await expect(
      page.getByRole("alert").filter({
        hasText: /La estructura del fichero no coincide con la esperada para la cuenta seleccionada/,
      }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("region", { name: "Resumen de la importación" })).toHaveCount(0);

    await page.goto("/accounts/3?month=2027-04");
    await expect(
      movementList(page).getByRole("listitem").filter({ hasText: "Nada" }),
    ).toHaveCount(0);
  });
});
