"use server";

import { DeleteAccount } from "@/application/account/DeleteAccount";
import { AccountNotFoundError } from "@/domain/account/AccountErrors";
import { AccountId } from "@/domain/account/AccountId";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "../../db/client";
import { DrizzleAccountRepository } from "../../db/DrizzleAccountRepository";

export type DeleteAccountState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

const deleteAccountSchema = z.object({
  accountId: z.coerce.number().int().positive(),
});

const UNEXPECTED_ERROR = "No se ha podido eliminar la cuenta. Inténtalo de nuevo.";

const deleteAccountUseCase = new DeleteAccount(new DrizzleAccountRepository(db));

export async function deleteAccount(
  _prevState: DeleteAccountState,
  formData: FormData,
): Promise<DeleteAccountState> {
  const parsed = deleteAccountSchema.safeParse({ accountId: formData.get("accountId") });

  if (!parsed.success) {
    return { status: "error", message: UNEXPECTED_ERROR };
  }

  try {
    await deleteAccountUseCase.execute(AccountId(parsed.data.accountId));

    revalidatePath("/", "layout");
    return { status: "success", message: "Cuenta eliminada" };
  } catch (error) {
    if (error instanceof AccountNotFoundError) {
      revalidatePath("/", "layout");
      return { status: "error", message: error.message };
    }
    return { status: "error", message: UNEXPECTED_ERROR };
  }
}
