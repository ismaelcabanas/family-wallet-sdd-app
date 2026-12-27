import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const { actionMock, toastSuccessMock, toastErrorMock } = vi.hoisted(() => ({
  actionMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock("../actions/delete-tag.action", () => ({
  deleteTag: actionMock,
}));

vi.mock("sonner", async (importOriginal) => {
  const actual = await importOriginal<typeof import("sonner")>();
  return {
    ...actual,
    toast: { ...actual.toast, success: toastSuccessMock, error: toastErrorMock },
  };
});

import type { CatalogTagDTO } from "@/application/tag/dto";
import { DeleteTagDialog } from "./delete-tag-dialog";

const tag: CatalogTagDTO = {
  id: 4,
  name: "Apagada",
  slug: "apagada",
  status: "inactive",
  isProtected: false,
  isDeletable: true,
};

const onCloseMock = vi.fn();

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderDialog(overrides: Partial<CatalogTagDTO> = {}) {
  return render(<DeleteTagDialog tag={{ ...tag, ...overrides }} onClose={onCloseMock} />);
}

describe("DeleteTagDialog", () => {
  it("es un alertdialog «Eliminar etiqueta» con los dos textos congelados y el nombre interpolado", () => {
    renderDialog();

    const dialog = screen.getByRole("alertdialog", { name: "Eliminar etiqueta" });
    expect(dialog).toHaveTextContent(
      '"Apagada" desaparecerá del catálogo de forma definitiva: no hay papelera ni forma de deshacerlo.',
    );
    expect(dialog).toHaveTextContent(
      "No tiene movimientos asociados, así que ninguna cifra cambiará.",
    );
  });

  it("confirmar envía la action con el tagId oculto", async () => {
    const user = userEvent.setup();
    actionMock.mockResolvedValueOnce({ status: "success", message: "Etiqueta eliminada" });
    renderDialog();

    await user.click(screen.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => {
      expect(actionMock).toHaveBeenCalledTimes(1);
    });
    const formData = actionMock.mock.calls[0][1] as FormData;
    expect(formData.get("tagId")).toBe("4");
  });

  it("éxito tuesta «Etiqueta eliminada» y cierra", async () => {
    const user = userEvent.setup();
    actionMock.mockResolvedValueOnce({ status: "success", message: "Etiqueta eliminada" });
    renderDialog();

    await user.click(screen.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith("Etiqueta eliminada");
    });
    expect(onCloseMock).toHaveBeenCalled();
  });

  it("error muestra role=alert inline y el diálogo permanece abierto (affordance obsoleto)", async () => {
    const user = userEvent.setup();
    actionMock.mockResolvedValueOnce({
      status: "error",
      message: 'La etiqueta "Apagada" tiene movimientos asociados y no puede eliminarse.',
    });
    renderDialog();

    await user.click(screen.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        'La etiqueta "Apagada" tiene movimientos asociados y no puede eliminarse.',
      );
    });
    expect(onCloseMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog", { name: "Eliminar etiqueta" })).toBeInTheDocument();
  });

  it("isPending muestra «Eliminando…» y deshabilita ambos botones", async () => {
    const user = userEvent.setup();
    let resolveAction: (value: unknown) => void = () => {};
    actionMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveAction = resolve;
      }),
    );
    renderDialog();

    await user.click(screen.getByRole("button", { name: "Eliminar" }));

    const pendingButton = screen.getByRole("button", { name: "Eliminando…" });
    expect(pendingButton).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();

    resolveAction({ status: "success", message: "Etiqueta eliminada" });
    await waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalledWith("Etiqueta eliminada");
    });
  });

  it("Cancelar cierra sin enviar la action", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(onCloseMock).toHaveBeenCalled();
    expect(actionMock).not.toHaveBeenCalled();
  });
});
