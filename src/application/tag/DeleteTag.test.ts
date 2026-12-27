import { Tag } from "@/domain/tag/Tag";
import { TagCategoryId } from "@/domain/tag-category/TagCategoryId";
import { TagId } from "@/domain/tag/TagId";
import { ProtectedTagError, TagInUseError, TagNotInactiveError, TagNotFoundError } from "@/domain/tag/TagErrors";
import { beforeEach, describe, expect, it } from "vitest";

import { DeleteTag } from "./DeleteTag";
import { InMemoryCatalogTagRepository } from "./InMemoryCatalogTagRepository";

describe("DeleteTag", () => {
  let repository: InMemoryCatalogTagRepository;
  let useCase: DeleteTag;

  beforeEach(() => {
    repository = new InMemoryCatalogTagRepository([
      Tag.rehydrate(1, "Luz", "luz", "inactive", TagCategoryId(1)),
      Tag.rehydrate(2, "Ocio", "ocio", "active", TagCategoryId(1)),
      Tag.rehydrate(3, "Zapatos", "zapatos", "inactive", TagCategoryId(1)),
      Tag.rehydrate(100, "Aportación Común", "aportacion-comun", "active", TagCategoryId(1)),
    ]);
    useCase = new DeleteTag(repository);
  });

  it("elimina la etiqueta inactiva sin uso vía deleteIfUnused con la entidad resuelta", async () => {
    await useCase.execute({ id: TagId(1) });

    expect(repository.deleted).toEqual([1]);
    expect(repository.stored.find((candidate) => candidate.id === 1)).toBeUndefined();
  });

  it("rechaza id inexistente con el mensaje específico sin tocar el puerto de escritura", async () => {
    await expect(useCase.execute({ id: TagId(999) })).rejects.toThrowError(
      new TagNotFoundError("La etiqueta ya no existe."),
    );
    expect(repository.deleted).toHaveLength(0);
  });

  it("rechaza la etiqueta activa sin escribir (re-validación de FR-001)", async () => {
    await expect(useCase.execute({ id: TagId(2) })).rejects.toThrowError(new TagNotInactiveError());
    expect(repository.deleted).toHaveLength(0);
  });

  it("rechaza la etiqueta inactiva con movimientos sin escribir (guarda dura de FR-002)", async () => {
    repository.movementCounts.set(3, 2);

    await expect(useCase.execute({ id: TagId(3) })).rejects.toThrowError(
      new TagInUseError("Zapatos"),
    );
    expect(repository.deleted).toHaveLength(0);
  });

  it("rechaza la etiqueta de sistema sin escribir (doble barrera de FR-003)", async () => {
    await expect(useCase.execute({ id: TagId(100) })).rejects.toThrowError(
      new ProtectedTagError("Aportación Común"),
    );
    expect(repository.deleted).toHaveLength(0);
  });

  it("mapea el false del puerto (carrera) a TagInUseError", async () => {
    const failingRepository = new InMemoryCatalogTagRepository([
      Tag.rehydrate(1, "Luz", "luz", "inactive", TagCategoryId(1)),
    ]);
    failingRepository.deleteIfUnused = async () => false;
    const racingUseCase = new DeleteTag(failingRepository);

    await expect(racingUseCase.execute({ id: TagId(1) })).rejects.toThrowError(
      new TagInUseError("Luz"),
    );
  });
});
