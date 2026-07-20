import { describe, expect, it } from "vitest";
import { createFakeContentRepository, type ContentRecord } from "./contentRepository";

const item = (id: string, order: number): ContentRecord => ({ id, generationId: "g", userId: "u", originalContent: id, currentContent: id, hashtags: [], status: "approved", queueOrder: order });

describe("content repository seam", () => {
  it("supports CRUD through the fake adapter", async () => {
    const repo = createFakeContentRepository();
    const generation = await repo.createGeneration({ userId: "u", prompt: "p", model: "fake", requestedCount: 1 });
    const created = await repo.createContent({ generationId: generation.id, userId: "u", originalContent: "hello", currentContent: "hello", hashtags: ["#x"], status: "draft", queueOrder: null });
    expect((await repo.getContent(created.id))?.currentContent).toBe("hello");
    expect((await repo.updateContent(created.id, { currentContent: "updated", status: "approved" })).status).toBe("approved");
    await repo.deleteContent(created.id);
    expect(await repo.getContent(created.id)).toBeNull();
  });

  it("reorders and persists the approved projection", async () => {
    const repo = createFakeContentRepository([item("a", 1), item("b", 2), item("c", 3)]);
    const reordered = await repo.reorderQueue(await repo.loadContent(), "a", "c");
    expect(reordered.sort((a, b) => a.queueOrder! - b.queueOrder!).map(x => x.id)).toEqual(["b", "c", "a"]);
    expect((await repo.loadContent()).map(x => [x.id, x.queueOrder])).toEqual([["a", 3], ["b", 1], ["c", 2]]);
  });
});
