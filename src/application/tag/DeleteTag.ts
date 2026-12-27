import { TagInUseError, TagNotFoundError } from "@/domain/tag/TagErrors";
import type { TagId } from "@/domain/tag/TagId";

import type { TagRepository } from "./TagRepository";

export class DeleteTag {
  constructor(private readonly tags: TagRepository) {}

  async execute(input: { id: TagId }): Promise<void> {
    const tag = await this.tags.findById(input.id);
    if (tag === null) {
      throw new TagNotFoundError("La etiqueta ya no existe.");
    }

    const counts = await this.tags.countMovementsByTag();
    const blocker = tag.deletionBlocker(counts.get(input.id as number) ?? 0);
    if (blocker !== null) {
      throw blocker;
    }

    const deleted = await this.tags.deleteIfUnused(tag);
    if (!deleted) {
      throw new TagInUseError(tag.name);
    }
  }
}
