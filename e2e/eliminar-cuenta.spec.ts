import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@libsql/client";

const MEMBER_NAME = "Miembro C";
const ACCOUNT_NAME = `Cuenta de ${MEMBER_NAME}`;
const SETTINGS_TRIGGER = `Configuración de ${ACCOUNT_NAME}`;
const MONTH = "2027-08";
const CREATED_AT = "2026-12-01T00:00:00.000Z";

let sacrificialAccountId = 0;

function accountCards(page: Page) {
  return page.getByRole("list", { name: "Cuentas" }).getByRole("link");
}

async function createSacrificialAccount(): Promise<void> {
  const client = createClient({ url: "file:./e2e.sqlite" });
  try {
    await client.execute({
      sql: "INSERT OR IGNORE INTO members (name) VALUES (?)",
      args: [MEMBER_NAME],
    });
    const account = await client.execute({
      sql: `INSERT INTO accounts (name, type, member_id)
            VALUES (NULL, 'personal', (SELECT id FROM members WHERE lower(name) = lower(?)))`,
      args: [MEMBER_NAME],
    });
    sacrificialAccountId = Number(account.lastInsertRowid);
    await client.execute({
      sql: `INSERT INTO movements (account_id, type, date, note, amount_cents, nature, tag_id, created_at)
            VALUES (?, 'income', '${MONTH}-01', 'Nómina de ${MEMBER_NAME}', 250000, NULL, NULL, ?)`,
      args: [sacrificialAccountId, CREATED_AT],
    });
    await client.execute({
      sql: `INSERT INTO movements (account_id, type, date, note, amount_cents, nature, tag_id, created_at)
            VALUES (?, 'expense', '${MONTH}-10', 'Gasto de ${MEMBER_NAME}', 5000, 'personal', NULL, ?)`,
      args: [sacrificialAccountId, CREATED_AT],
    });
    const income = await client.execute({
      sql: `INSERT INTO regular_incomes (account_id, amount_cents, day_of_month, note, active, activated_at_month, created_at)
            VALUES (?, 250000, 1, 'Ingreso regular de ${MEMBER_NAME}', 1, ?, ?)`,
      args: [sacrificialAccountId, MONTH, CREATED_AT],
    });
    await client.execute({
      sql: "INSERT INTO regular_income_months (regular_income_id, month, created_at) VALUES (?, ?, ?)",
      args: [Number(income.lastInsertRowid), MONTH, CREATED_AT],
    });
  } finally {
    client.close();
  }
}

async function teardownSacrificialState(): Promise<void> {
  const client = createClient({ url: "file:./e2e.sqlite" });
  try {
    const memberAccounts = `SELECT id FROM accounts WHERE member_id IN (SELECT id FROM members WHERE lower(name) = lower(?))`;
    await client.execute({
      sql: `DELETE FROM savings_allocation_months WHERE savings_allocation_id IN
            (SELECT id FROM savings_allocations WHERE account_id IN (${memberAccounts}))`,
      args: [MEMBER_NAME],
    });
    await client.execute({
      sql: `DELETE FROM savings_allocations WHERE account_id IN (${memberAccounts})`,
      args: [MEMBER_NAME],
    });
    await client.execute({
      sql: `DELETE FROM common_contribution_months WHERE common_contribution_id IN
            (SELECT id FROM common_contributions WHERE account_id IN (${memberAccounts}))`,
      args: [MEMBER_NAME],
    });
    await client.execute({
      sql: `DELETE FROM common_contributions WHERE account_id IN (${memberAccounts})`,
      args: [MEMBER_NAME],
    });
    await client.execute({
      sql: `DELETE FROM regular_income_months WHERE regular_income_id IN
            (SELECT id FROM regular_incomes WHERE account_id IN (${memberAccounts}))`,
      args: [MEMBER_NAME],
    });
    await client.execute({
      sql: `DELETE FROM regular_incomes WHERE account_id IN (${memberAccounts})`,
      args: [MEMBER_NAME],
    });
    await client.execute({
      sql: `DELETE FROM movements WHERE account_id IN (${memberAccounts})`,
      args: [MEMBER_NAME],
    });
    await client.execute({
      sql: `DELETE FROM accounts WHERE member_id IN (SELECT id FROM members WHERE lower(name) = lower(?))`,
      args: [MEMBER_NAME],
    });
    await client.execute({
      sql: "DELETE FROM members WHERE lower(name) = lower(?)",
      args: [MEMBER_NAME],
    });
  } finally {
    client.close();
  }
}

test.describe("eliminación de cuentas (037)", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    await createSacrificialAccount();
  });

  test.afterAll(async () => {
    await teardownSacrificialState();
  });

  test("E1: elimina desde el ⋮ de la tarjeta con confirmación informada y la tarjeta desaparece sin recarga", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(accountCards(page)).toHaveCount(4);
    await expect(
      page
        .getByRole("list", { name: "Cuentas" })
        .getByRole("link", { name: new RegExp(`${ACCOUNT_NAME}\\s*Cuenta personal de ${MEMBER_NAME}`) }),
    ).toBeVisible();

    await page.getByRole("button", { name: SETTINGS_TRIGGER }).click();
    await page.getByRole("menu").getByRole("menuitem", { name: "Eliminar cuenta…" }).click();

    const dialog = page.getByRole("alertdialog", { name: "Eliminar cuenta" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText(`La ${ACCOUNT_NAME} y todo lo que cuelga de ella se eliminarán definitivamente:`),
    ).toBeVisible();
    await expect(dialog.getByText("Todos sus movimientos, de todos los meses y años.")).toBeVisible();
    await expect(
      dialog.getByText("Sus configuraciones de ingreso regular, aportación y ahorro."),
    ).toBeVisible();
    await expect(dialog.getByText("Su miembro.")).toBeVisible();
    await expect(dialog.getByText("Los resúmenes históricos se recalcularán sin esos datos.")).toBeVisible();
    await expect(
      dialog.getByText("Esta acción es irreversible: no existe forma de deshacerla."),
    ).toBeVisible();

    await dialog.getByRole("button", { name: /^Eliminar$/ }).click();

    await expect(page.getByText("Cuenta eliminada")).toBeVisible({ timeout: 10_000 });
    await expect(accountCards(page)).toHaveCount(3, { timeout: 10_000 });
  });

  test("E2: la URL directa de la cuenta eliminada devuelve 404", async ({ page }) => {
    const response = await page.goto(`/accounts/${sacrificialAccountId}`);
    expect(response?.status()).toBe(404);
  });

  test("E3: integridad — tarjetas del seed intactas y el selector de /import sin la cuenta eliminada", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: /Cuenta de Miembro A\s*Cuenta personal de Miembro A/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Cuenta de Miembro B\s*Cuenta personal de Miembro B/ }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Cuenta común\s*Cuenta común/ })).toBeVisible();
    await expect(accountCards(page)).toHaveCount(3);

    await page.goto("/import");
    await page.getByRole("combobox", { name: "Cuenta" }).click();
    await expect(page.getByRole("option")).toHaveCount(3);
    await expect(page.getByRole("option", { name: ACCOUNT_NAME })).toHaveCount(0);
  });
});
