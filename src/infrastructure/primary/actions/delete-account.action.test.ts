import { describe, expect, it, vi, type Mock } from "vitest";

const { deleteExecuteMock } = vi.hoisted(() => ({ deleteExecuteMock: vi.fn() }));

vi.mock("@/application/account/DeleteAccount", () => ({
  DeleteAccount: vi.fn().mockImplementation(function () {
    return { execute: deleteExecuteMock };
  }),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/infrastructure/db/client", () => ({ db: {} }));

import {
  deleteAccount,
  type DeleteAccountState,
} from "@/infrastructure/primary/actions/delete-account.action";

const revalidatePathMock = (await import("next/cache")).revalidatePath as Mock;

function buildFormData(accountId = "3"): FormData {
  const formData = new FormData();
  formData.set("accountId", accountId);
  return formData;
}

async function run(accountId?: string): Promise<DeleteAccountState> {
  return deleteAccount({ status: "idle" }, buildFormData(accountId));
}

describe("deleteAccount (Server Action)", () => {
  it("elimina, revalida el layout y devuelve el mensaje de éxito exacto", async () => {
    deleteExecuteMock.mockResolvedValueOnce(undefined);

    const state = await run();

    expect(state).toEqual({ status: "success", message: "Cuenta eliminada" });
    expect(deleteExecuteMock).toHaveBeenCalledExactlyOnceWith(3);
    expect(revalidatePathMock).toHaveBeenCalledExactlyOnceWith("/", "layout");
  });

  it.each(["abc", "0", "-1", ""])(`rechaza accountId inválido (%s)`, async (accountId) => {
    const state = await run(accountId);

    expect(state.status).toBe("error");
    if (state.status === "error") {
      expect(state.message).toBe("No se ha podido eliminar la cuenta. Inténtalo de nuevo.");
    }
    expect(deleteExecuteMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("mapea AccountNotFoundError al mensaje del dominio y revalida (doble envío)", async () => {
    const { AccountNotFoundError } = await import("@/domain/account/AccountErrors");
    deleteExecuteMock.mockRejectedValueOnce(new AccountNotFoundError());

    const state = await run();

    expect(state.status).toBe("error");
    if (state.status === "error") {
      expect(state.message).toBe("La cuenta seleccionada no existe.");
    }
    expect(revalidatePathMock).toHaveBeenCalledExactlyOnceWith("/", "layout");
  });

  it("mapea una excepción inesperada al mensaje genérico sin fuga ni revalidación", async () => {
    deleteExecuteMock.mockRejectedValueOnce(new Error("BD caída"));

    const state = await run();

    expect(state.status).toBe("error");
    if (state.status === "error") {
      expect(state.message).toBe("No se ha podido eliminar la cuenta. Inténtalo de nuevo.");
    }
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});
