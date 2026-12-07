import { Account } from "@/domain/account/Account";
import { AccountId } from "@/domain/account/AccountId";
import { AccountNotFoundError } from "@/domain/account/AccountErrors";
import { MemberId } from "@/domain/member/MemberId";
import { describe, expect, it, vi } from "vitest";

import { DeleteAccount } from "./DeleteAccount";
import type { AccountRepository } from "./AccountRepository";

function buildRepository(
  overrides: Partial<Record<keyof AccountRepository, ReturnType<typeof vi.fn>>> = {},
): AccountRepository {
  return {
    findAll: vi.fn(),
    findById: vi.fn(),
    findByName: vi.fn(),
    update: vi.fn(),
    deleteCascade: vi.fn(),
    ...overrides,
  } as unknown as AccountRepository;
}

describe("DeleteAccount", () => {
  it("id inexistente lanza AccountNotFoundError sin tocar deleteCascade", async () => {
    const repository = buildRepository({ findById: vi.fn().mockResolvedValue(null) });
    const useCase = new DeleteAccount(repository);

    await expect(useCase.execute(AccountId(999))).rejects.toThrowError(new AccountNotFoundError());
    expect(repository.deleteCascade).not.toHaveBeenCalled();
  });

  it("cuenta personal existente: deleteCascade recibe la entidad hidratada", async () => {
    const personal = Account.rehydrate(1, null, "personal", MemberId(1));
    const deleteCascade = vi.fn().mockResolvedValue(undefined);
    const repository = buildRepository({
      findById: vi.fn().mockResolvedValue(personal),
      deleteCascade,
    });
    const useCase = new DeleteAccount(repository);

    const result = await useCase.execute(AccountId(1));

    expect(result).toBeUndefined();
    expect(deleteCascade).toHaveBeenCalledExactlyOnceWith(personal);
  });

  it("cuenta común existente: deleteCascade recibe la entidad hidratada (sin guardas)", async () => {
    const shared = Account.rehydrate(3, "Cuenta común", "shared", null);
    const deleteCascade = vi.fn().mockResolvedValue(undefined);
    const repository = buildRepository({
      findById: vi.fn().mockResolvedValue(shared),
      deleteCascade,
    });
    const useCase = new DeleteAccount(repository);

    await useCase.execute(AccountId(3));

    expect(deleteCascade).toHaveBeenCalledExactlyOnceWith(shared);
  });
});
