"use server";

import { DeleteTag } from "@/application/tag/DeleteTag";
import { TagId } from "@/domain/tag/TagId";
import {
  ProtectedTagError,
  TagInUseError,
  TagNotInactiveError,
  TagNotFoundError,
} from "@/domain/tag/TagErrors";
import { revalidatePath } from "next/cache";

import { db } from "../../db/client";
import { DrizzleTagRepository } from "../../db/DrizzleTagRepository";
import { deleteTagSchema, type TagActionState } from "./tag-actions.schema";

export type { TagActionState } from "./tag-actions.schema";

const deleteTagUseCase = new DeleteTag(new DrizzleTagRepository(db));

const UNEXPECTED_ERROR = "No se ha podido eliminar la etiqueta. Inténtalo de nuevo.";

export async function deleteTag(
  _prevState: TagActionState,
  formData: FormData,
): Promise<TagActionState> {
  const parsed = deleteTagSchema.safeParse({ tagId: formData.get("tagId") });

  if (!parsed.success) {
    return { status: "error", message: UNEXPECTED_ERROR };
  }

  try {
    await deleteTagUseCase.execute({ id: TagId(parsed.data.tagId) });

    revalidatePath("/tags");
    return { status: "success", message: "Etiqueta eliminada" };
  } catch (error) {
    if (error instanceof TagNotFoundError) {
      revalidatePath("/tags");
      return { status: "error", message: error.message };
    }
    if (
      error instanceof TagInUseError ||
      error instanceof TagNotInactiveError ||
      error instanceof ProtectedTagError
    ) {
      return { status: "error", message: error.message };
    }
    return { status: "error", message: UNEXPECTED_ERROR };
  }
}
