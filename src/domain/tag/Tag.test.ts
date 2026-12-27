import { Tag } from "./Tag";
import { TagCategoryId } from "../tag-category/TagCategoryId";
import { InvalidTagError, ProtectedTagError, TagInUseError, TagNotInactiveError } from "./TagErrors";
import { describe, expect, it } from "vitest";

describe("Tag.rename", () => {
  it("trimea el nombre y conserva id, slug, status y categoryId", () => {
    const tag = Tag.rehydrate(5, "Luz", "luz", "active", TagCategoryId(1));

    const renamed = tag.rename("  Hogar  ");

    expect(renamed.name).toBe("Hogar");
    expect(renamed.id).toBe(5);
    expect(renamed.slug).toBe("luz");
    expect(renamed.status).toBe("active");
    expect(renamed.categoryId).toBe(1);
    expect(tag.name).toBe("Luz");
  });

  it("rechaza nombre vacío o de solo espacios con el literal vigente", () => {
    const tag = Tag.rehydrate(5, "Luz", "luz", "active", TagCategoryId(1));

    expect(() => tag.rename("")).toThrowError(InvalidTagError);
    expect(() => tag.rename("   ")).toThrowError(
      new InvalidTagError("El nombre de la etiqueta es obligatorio."),
    );
  });

  it("conserva el estado distinto de active en la instancia devuelta", () => {
    const tag = Tag.rehydrate(5, "Luz", "luz", "inactive", TagCategoryId(1));

    const renamed = tag.rename("Hogar");

    expect(renamed.status).toBe("inactive");
    expect(renamed.slug).toBe("luz");
    expect(renamed.categoryId).toBe(1);
  });
});

describe("Tag.withStatus", () => {
  it("devuelve una nueva instancia con el estado dado y el resto de campos intactos", () => {
    const tag = Tag.rehydrate(5, "Luz", "luz", "active", TagCategoryId(1));

    const deactivated = tag.withStatus("inactive");

    expect(deactivated.name).toBe("Luz");
    expect(deactivated.id).toBe(5);
    expect(deactivated.slug).toBe("luz");
    expect(deactivated.status).toBe("inactive");
    expect(deactivated.categoryId).toBe(1);
    expect(tag.status).toBe("active");
  });

  it("reactivar devuelve una instancia con status active", () => {
    const tag = Tag.rehydrate(5, "Luz", "luz", "inactive", TagCategoryId(1));

    const reactivated = tag.withStatus("active");

    expect(reactivated.status).toBe("active");
    expect(tag.status).toBe("inactive");
  });
});

describe("Tag (pertenencia a categoría, FR-001)", () => {
  it("create exige categoryId: toda etiqueta nace con categoría", () => {
    const tag = Tag.create({ name: "Mascotas", slug: "mascotas", status: "active", categoryId: TagCategoryId(2) });

    expect(tag.id).toBeNull();
    expect(tag.categoryId).toBe(2);
  });

  it("rehydrate materializa el categoryId persistido", () => {
    const tag = Tag.rehydrate(7, "Ocio", "ocio", "active", TagCategoryId(3));

    expect(tag.categoryId).toBe(3);
  });

  it("TagCategoryId rechaza valores no positivos (brand espejo de TagId)", () => {
    expect(() => TagCategoryId(0)).toThrowError(RangeError);
    expect(() => TagCategoryId(-1)).toThrowError(RangeError);
    expect(() => TagCategoryId(1.5)).toThrowError(RangeError);
  });

  it("moveToCategory devuelve una nueva instancia con solo la categoría cambiada", () => {
    const tag = Tag.rehydrate(7, "Ocio", "ocio", "active", TagCategoryId(1));

    const moved = tag.moveToCategory(TagCategoryId(4));

    expect(moved.categoryId).toBe(4);
    expect(moved.id).toBe(7);
    expect(moved.name).toBe("Ocio");
    expect(moved.slug).toBe("ocio");
    expect(moved.status).toBe("active");
    expect(tag.categoryId).toBe(1);
  });
});

describe("Tag.deletionBlocker (regla de eliminabilidad, 030)", () => {
  it("etiqueta de sistema devuelve ProtectedTagError aunque esté inactiva y sin uso", () => {
    const tag = Tag.rehydrate(1, "Aportación Común", "aportacion-comun", "inactive", TagCategoryId(1));

    const blocker = tag.deletionBlocker(0);

    expect(blocker).toBeInstanceOf(ProtectedTagError);
    expect(blocker?.message).toBe(
      'La etiqueta "Aportación Común" pertenece al sistema y no puede modificarse.',
    );
  });

  it("el orden de evaluación gana la protección frente al resto de condiciones", () => {
    const tag = Tag.rehydrate(2, "Ahorro", "ahorro", "active", TagCategoryId(1));

    const blocker = tag.deletionBlocker(5);

    expect(blocker).toBeInstanceOf(ProtectedTagError);
  });

  it("etiqueta activa sin uso devuelve TagNotInactiveError (la desactivación es la antesala)", () => {
    const tag = Tag.rehydrate(5, "Luz", "luz", "active", TagCategoryId(1));

    const blocker = tag.deletionBlocker(0);

    expect(blocker).toBeInstanceOf(TagNotInactiveError);
    expect(blocker?.message).toBe(
      "Solo se pueden eliminar etiquetas inactivas. Desactívala antes de eliminarla.",
    );
  });

  it("etiqueta inactiva con movimientos devuelve TagInUseError (guarda dura de histórico)", () => {
    const tag = Tag.rehydrate(5, "Luz", "luz", "inactive", TagCategoryId(1));

    const blocker = tag.deletionBlocker(3);

    expect(blocker).toBeInstanceOf(TagInUseError);
    expect(blocker?.message).toBe(
      'La etiqueta "Luz" tiene movimientos asociados y no puede eliminarse.',
    );
  });

  it("etiqueta inactiva sin uso devuelve null (eliminable)", () => {
    const tag = Tag.rehydrate(5, "Luz", "luz", "inactive", TagCategoryId(1));

    expect(tag.deletionBlocker(0)).toBeNull();
  });

  it("es una consulta pura: la entidad original no cambia", () => {
    const tag = Tag.rehydrate(5, "Luz", "luz", "inactive", TagCategoryId(1));

    tag.deletionBlocker(2);

    expect(tag.status).toBe("inactive");
    expect(tag.name).toBe("Luz");
    expect(tag.id).toBe(5);
  });
});
