import { describe, expect, it, vi, type Mock } from "vitest";

const { executeMock } = vi.hoisted(() => ({ executeMock: vi.fn() }));

vi.mock("@/application/tag/DeleteTag", () => ({
  DeleteTag: vi.fn().mockImplementation(function () {
    return { execute: executeMock };
  }),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/infrastructure/db/client", () => ({ db: {} }));

import {
  deleteTag,
  type TagActionState,
} from "@/infrastructure/primary/actions/delete-tag.action";

const revalidatePathMock = (await import("next/cache")).revalidatePath as Mock;

function buildFormData(overrides: Record<string, string> = {}): FormData {
  const formData = new FormData();
  formData.set("tagId", "1");
  for (const [key, value] of Object.entries(overrides)) {
    formData.set(key, value);
  }
  return formData;
}

async function run(formData: FormData): Promise<TagActionState> {
  return deleteTag({ status: "idle" }, formData);
}

describe("deleteTag (Server Action)", () => {
  it("éxito devuelve el estado con mensaje y revalida acotado a /tags", async () => {
    executeMock.mockResolvedValueOnce(undefined);

    const state = await run(buildFormData());

    expect(state).toEqual({ status: "success", message: "Etiqueta eliminada" });
    expect(executeMock).toHaveBeenCalledExactlyOnceWith({ id: 1 });
    expect(revalidatePathMock).toHaveBeenCalledWith("/tags");
  });

  it("Zod rechaza un id no numérico sin delegar ni revalidar", async () => {
    const state = await run(buildFormData({ tagId: "abc" }));

    expect(state).toEqual({
      status: "error",
      message: "No se ha podido eliminar la etiqueta. Inténtalo de nuevo.",
    });
    expect(executeMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("TagNotFoundError revalida (doble envío idempotente) y devuelve su mensaje exacto", async () => {
    const { TagNotFoundError } = await import("@/domain/tag/TagErrors");
    executeMock.mockRejectedValueOnce(new TagNotFoundError("La etiqueta ya no existe."));

    const state = await run(buildFormData());

    expect(state).toEqual({ status: "error", message: "La etiqueta ya no existe." });
    expect(revalidatePathMock).toHaveBeenCalledWith("/tags");
  });

  it("TagInUseError devuelve su mensaje exacto sin revalidar", async () => {
    const { TagInUseError } = await import("@/domain/tag/TagErrors");
    executeMock.mockRejectedValueOnce(new TagInUseError("Zapatos"));

    const state = await run(buildFormData());

    expect(state).toEqual({
      status: "error",
      message: 'La etiqueta "Zapatos" tiene movimientos asociados y no puede eliminarse.',
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("TagNotInactiveError devuelve su mensaje exacto sin revalidar", async () => {
    const { TagNotInactiveError } = await import("@/domain/tag/TagErrors");
    executeMock.mockRejectedValueOnce(new TagNotInactiveError());

    const state = await run(buildFormData());

    expect(state).toEqual({
      status: "error",
      message: "Solo se pueden eliminar etiquetas inactivas. Desactívala antes de eliminarla.",
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("ProtectedTagError devuelve su mensaje exacto sin revalidar", async () => {
    const { ProtectedTagError } = await import("@/domain/tag/TagErrors");
    executeMock.mockRejectedValueOnce(new ProtectedTagError("Aportación Común"));

    const state = await run(buildFormData());

    expect(state).toEqual({
      status: "error",
      message: 'La etiqueta "Aportación Común" pertenece al sistema y no puede modificarse.',
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("mapea cualquier otro error al mensaje genérico sin fuga de detalles", async () => {
    executeMock.mockRejectedValueOnce(new Error("falla inesperada del driver"));

    const state = await run(buildFormData());

    expect(state).toEqual({
      status: "error",
      message: "No se ha podido eliminar la etiqueta. Inténtalo de nuevo.",
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});
