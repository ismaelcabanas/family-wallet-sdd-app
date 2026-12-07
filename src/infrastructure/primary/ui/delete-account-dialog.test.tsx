import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const { actionMock, toastSuccessMock, toastErrorMock } = vi.hoisted(() => ({
  actionMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock("../actions/delete-account.action", () => ({
  deleteAccount: actionMock,
}));

vi.mock("sonner", async (importOriginal) => {
  const actual = await importOriginal<typeof import("sonner")>();
  return {
    ...actual,
    toast: { ...actual.toast, success: toastSuccessMock, error: toastErrorMock },
  };
});

import type { AccountDTO } from "@/application/movement/dto";
import { DeleteAccountDialog } from "./delete-account-dialog";

const personal: AccountDTO = {
  id: 1,
  name: "Cuenta de Miembro A",
  type: "personal",
  memberId: 1,
  memberName: "Miembro A",
};

const shared: AccountDTO = {
  id: 3,
  name: "Cuenta común",
  type: "shared",
  memberId: null,
  memberName: null,
};

const onCloseMock = vi.fn();

function renderDialog(account: AccountDTO) {
  return render(<DeleteAccountDialog account={account} onClose={onCloseMock} />);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("DeleteAccountDialog", () => {
  it("cuenta personal: muestra el texto estático completo con el nombre interpolado", () => {
    renderDialog(personal);

    const dialog = screen.getByRole("alertdialog", { name: "Eliminar cuenta" });
    expect(dialog).toBeInTheDocument();
    expect(
      screen.getByText("La Cuenta de Miembro A y todo lo que cuelga de ella se eliminarán", {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Todos sus movimientos, de todos los meses y años.")).toBeInTheDocument();
    expect(
      screen.getByText("Sus configuraciones de ingreso regular, aportación y ahorro."),
    ).toBeInTheDocument();
    expect(screen.getByText("Su miembro.")).toBeInTheDocument();
    expect(screen.getByText("Los resúmenes históricos se recalcularán sin esos datos.")).toBeInTheDocument();
    expect(
      screen.getByText("Esta acción es irreversible: no existe forma de deshacerla."),
    ).toBeInTheDocument();
  });

  it("cuenta común: sin los ítems de configs ni miembro, con el resto del texto estático", () => {
    renderDialog(shared);

    expect(screen.getByText("La Cuenta común y todo lo que cuelga de ella se eliminarán", {
      exact: false,
    })).toBeInTheDocument();
    expect(screen.getByText("Todos sus movimientos, de todos los meses y años.")).toBeInTheDocument();
    expect(
      screen.queryByText("Sus configuraciones de ingreso regular, aportación y ahorro."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Su miembro.")).not.toBeInTheDocument();
    expect(screen.getByText("Los resúmenes históricos se recalcularán sin esos datos.")).toBeInTheDocument();
    expect(
      screen.getByText("Esta acción es irreversible: no existe forma de deshacerla."),
    ).toBeInTheDocument();
  });

  it("cancelar cierra sin llamar a la action", async () => {
    const user = userEvent.setup();
    renderDialog(personal);

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(onCloseMock).toHaveBeenCalled();
    expect(actionMock).not.toHaveBeenCalled();
  });

  it("Escape cierra sin llamar a la action", async () => {
    const user = userEvent.setup();
    renderDialog(personal);

    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(onCloseMock).toHaveBeenCalled();
    expect(actionMock).not.toHaveBeenCalled();
  });

  it("eliminar invoca deleteAccount con el FormData de accountId y tuesta el éxito", async () => {
    const user = userEvent.setup();
    actionMock.mockResolvedValueOnce({ status: "success", message: "Cuenta eliminada" });
    renderDialog(personal);

    await user.click(screen.getByRole("button", { name: /^Eliminar$/ }));

    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith("Cuenta eliminada");
    });
    const formData = actionMock.mock.calls[0][1] as FormData;
    expect(formData.get("accountId")).toBe("1");
    expect(onCloseMock).toHaveBeenCalled();
  });

  it("error: cierra y tuesta el mensaje de error", async () => {
    const user = userEvent.setup();
    actionMock.mockResolvedValueOnce({
      status: "error",
      message: "La cuenta seleccionada no existe.",
    });
    renderDialog(personal);

    await user.click(screen.getByRole("button", { name: /^Eliminar$/ }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("La cuenta seleccionada no existe.");
    });
    expect(onCloseMock).toHaveBeenCalled();
  });

  it("muestra 'Eliminando…' y queda todo deshabilitado mientras la action está pendiente", async () => {
    const user = userEvent.setup();
    let resolveAction: (value: unknown) => void = () => {};
    actionMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveAction = resolve;
      }),
    );
    renderDialog(personal);

    await user.click(screen.getByRole("button", { name: /^Eliminar$/ }));

    const pendingButton = screen.getByRole("button", { name: "Eliminando…" });
    expect(pendingButton).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();

    resolveAction({ status: "success", message: "Cuenta eliminada" });
    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith("Cuenta eliminada");
    });
  });
});
