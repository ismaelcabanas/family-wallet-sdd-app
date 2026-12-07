import { Account } from "@/domain/account/Account";
import { MemberId } from "@/domain/member/MemberId";
import { beforeEach, describe, expect, it } from "vitest";

import { DrizzleAccountRepository } from "./DrizzleAccountRepository";
import { accounts } from "./schema/accounts";
import { commonContributionMonths, commonContributions } from "./schema/common-contributions";
import { members } from "./schema/members";
import { movements } from "./schema/movements";
import { regularIncomeMonths, regularIncomes } from "./schema/regular-incomes";
import { savingsAllocationMonths, savingsAllocations } from "./schema/savings-allocations";
import { createTestDb, type TestDb } from "./test-support";

let testDb: TestDb;
let repository: DrizzleAccountRepository;

const NOW = "2026-12-06T00:00:00.000Z";

beforeEach(async () => {
  testDb = await createTestDb();
  repository = new DrizzleAccountRepository(testDb.db);
});

async function insertPersonalAccount(accountId: number, memberId: number, memberName: string) {
  await testDb.db.insert(members).values({ id: memberId, name: memberName });
  await testDb.db
    .insert(accounts)
    .values({ id: accountId, name: null, type: "personal", memberId });
}

async function insertMovement(accountId: number, date: string, note: string) {
  const [row] = await testDb.db
    .insert(movements)
    .values({
      accountId,
      type: "expense",
      date,
      note,
      amountCents: 5_000,
      nature: "personal",
      tagId: null,
      createdAt: NOW,
    })
    .returning({ id: movements.id });
  return row.id;
}

async function insertFullConfigSet(accountId: number, movementId: number) {
  const [regularIncome] = await testDb.db
    .insert(regularIncomes)
    .values({
      accountId,
      amountCents: 300_000,
      dayOfMonth: 1,
      note: "Nómina",
      active: 1,
      activatedAtMonth: "2027-08",
      createdAt: NOW,
    })
    .returning({ id: regularIncomes.id });
  await testDb.db.insert(regularIncomeMonths).values({
    regularIncomeId: regularIncome.id,
    month: "2027-08",
    createdAt: NOW,
  });

  const [commonContribution] = await testDb.db
    .insert(commonContributions)
    .values({
      accountId,
      percentageBasisPoints: 2_500,
      active: 1,
      activatedAtMonth: "2027-08",
      createdAt: NOW,
    })
    .returning({ id: commonContributions.id });
  await testDb.db.insert(commonContributionMonths).values({
    commonContributionId: commonContribution.id,
    month: "2027-08",
    movementId,
    createdAt: NOW,
  });

  const [savingsAllocation] = await testDb.db
    .insert(savingsAllocations)
    .values({
      accountId,
      percentage: 10,
      active: 1,
      activatedAtMonth: "2027-08",
      createdAt: NOW,
    })
    .returning({ id: savingsAllocations.id });
  await testDb.db.insert(savingsAllocationMonths).values({
    savingsAllocationId: savingsAllocation.id,
    month: "2027-08",
    amountCents: 25_000,
    movementId,
    createdAt: NOW,
  });
}

describe("DrizzleAccountRepository.deleteCascade", () => {
  it("personal completa: movimientos de varios meses, configs, registros con enlaces blandos, cuenta y miembro desaparecen (FR-003/FR-005)", async () => {
    await insertPersonalAccount(1, 1, "Miembro A");
    await insertMovement(1, "2027-07-15", "Gasto julio");
    const augustMovementId = await insertMovement(1, "2027-08-01", "Gasto agosto");
    await insertFullConfigSet(1, augustMovementId);

    await repository.deleteCascade(Account.rehydrate(1, null, "personal", MemberId(1)));

    expect(await testDb.db.select().from(movements)).toHaveLength(0);
    expect(await testDb.db.select().from(regularIncomeMonths)).toHaveLength(0);
    expect(await testDb.db.select().from(regularIncomes)).toHaveLength(0);
    expect(await testDb.db.select().from(commonContributionMonths)).toHaveLength(0);
    expect(await testDb.db.select().from(commonContributions)).toHaveLength(0);
    expect(await testDb.db.select().from(savingsAllocationMonths)).toHaveLength(0);
    expect(await testDb.db.select().from(savingsAllocations)).toHaveLength(0);
    expect(await testDb.db.select().from(accounts)).toHaveLength(0);
    expect(await testDb.db.select().from(members)).toHaveLength(0);
  });

  it("shared: la cuenta común desaparece con sus movimientos y ningún miembro se toca", async () => {
    await insertPersonalAccount(2, 2, "Miembro B");
    await testDb.db
      .insert(accounts)
      .values({ id: 3, name: "Cuenta común", type: "shared", memberId: null });
    await insertMovement(3, "2027-08-02", "Gasto común");

    await repository.deleteCascade(Account.rehydrate(3, "Cuenta común", "shared", null));

    expect(await testDb.db.select().from(accounts)).toHaveLength(1);
    const [remaining] = await testDb.db.select().from(accounts);
    expect(remaining.id).toBe(2);
    expect(await testDb.db.select().from(movements)).toHaveLength(0);
    expect(await testDb.db.select().from(members)).toHaveLength(1);
    const [member] = await testDb.db.select().from(members);
    expect(member.id).toBe(2);
  });

  it("aislamiento: la otra cuenta con movimientos, configs y registros queda 100 % íntegra (FR-004/SC-002)", async () => {
    await insertPersonalAccount(1, 1, "Miembro A");
    await insertPersonalAccount(2, 2, "Miembro B");
    const movementA = await insertMovement(1, "2027-08-01", "Gasto A");
    const movementB = await insertMovement(2, "2027-08-03", "Gasto B");
    await insertFullConfigSet(1, movementA);
    await insertFullConfigSet(2, movementB);

    await repository.deleteCascade(Account.rehydrate(1, null, "personal", MemberId(1)));

    expect(await testDb.db.select().from(accounts)).toHaveLength(1);
    const [account] = await testDb.db.select().from(accounts);
    expect(account.id).toBe(2);
    expect(account.memberId).toBe(2);

    const remainingMovements = await testDb.db.select().from(movements);
    expect(remainingMovements).toHaveLength(1);
    expect(remainingMovements[0]).toMatchObject({
      id: movementB,
      accountId: 2,
      note: "Gasto B",
    });

    const [regularIncome] = await testDb.db.select().from(regularIncomes);
    expect(regularIncome.accountId).toBe(2);
    const [regularIncomeMonth] = await testDb.db.select().from(regularIncomeMonths);
    expect(regularIncomeMonth.regularIncomeId).toBe(regularIncome.id);

    const [commonContribution] = await testDb.db.select().from(commonContributions);
    expect(commonContribution.accountId).toBe(2);
    const [commonContributionMonth] = await testDb.db.select().from(commonContributionMonths);
    expect(commonContributionMonth.commonContributionId).toBe(commonContribution.id);
    expect(commonContributionMonth.movementId).toBe(movementB);

    const [savingsAllocation] = await testDb.db.select().from(savingsAllocations);
    expect(savingsAllocation.accountId).toBe(2);
    const [savingsAllocationMonth] = await testDb.db.select().from(savingsAllocationMonths);
    expect(savingsAllocationMonth.savingsAllocationId).toBe(savingsAllocation.id);
    expect(savingsAllocationMonth.movementId).toBe(movementB);

    const [member] = await testDb.db.select().from(members);
    expect(member).toMatchObject({ id: 2, name: "Miembro B" });
  });

  it("guarda: RangeError si la entidad no está persistida (id null)", async () => {
    const unpersisted = Account.create({ name: null, type: "personal", memberId: MemberId(1) });

    await expect(repository.deleteCascade(unpersisted)).rejects.toThrowError(RangeError);
  });

  it("atomicidad: un fallo al final de la cascada revierte todo (todo-o-nada)", async () => {
    await insertPersonalAccount(1, 1, "Miembro A");
    const movementId = await insertMovement(1, "2027-08-01", "Gasto agosto");
    await insertFullConfigSet(1, movementId);
    await testDb.db
      .insert(accounts)
      .values({ id: 4, name: null, type: "personal", memberId: 1 });

    await expect(
      repository.deleteCascade(Account.rehydrate(1, null, "personal", MemberId(1))),
    ).rejects.toThrowError();

    expect(await testDb.db.select().from(accounts)).toHaveLength(2);
    expect(await testDb.db.select().from(movements)).toHaveLength(1);
    expect(await testDb.db.select().from(regularIncomes)).toHaveLength(1);
    expect(await testDb.db.select().from(regularIncomeMonths)).toHaveLength(1);
    expect(await testDb.db.select().from(commonContributions)).toHaveLength(1);
    expect(await testDb.db.select().from(commonContributionMonths)).toHaveLength(1);
    expect(await testDb.db.select().from(savingsAllocations)).toHaveLength(1);
    expect(await testDb.db.select().from(savingsAllocationMonths)).toHaveLength(1);
    expect(await testDb.db.select().from(members)).toHaveLength(1);
  });
});
