import { AccountNotFoundError } from "@/domain/account/AccountErrors";
import type { AccountId } from "@/domain/account/AccountId";

import type { AccountRepository } from "./AccountRepository";

export class DeleteAccount {
  constructor(private readonly accounts: AccountRepository) {}

  async execute(id: AccountId): Promise<void> {
    const account = await this.accounts.findById(id);
    if (account === null) {
      throw new AccountNotFoundError();
    }

    await this.accounts.deleteCascade(account);
  }
}
