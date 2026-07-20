import { describe, expect, it, vi } from "vitest";
import { persistApprovedQueue, reorderApprovedQueue, selectNextEligibleItem, type QueueItem } from "./queueManager";

const item = (id: string, status: QueueItem["status"], queueOrder: number | null): QueueItem => ({ id, status, queueOrder });

describe("queue manager", () => {
  it("selects the first approved item by queue order", () => {
    expect(selectNextEligibleItem([
      item("later", "approved", 2), item("draft", "draft", 0), item("first", "approved", 1),
    ])?.id).toBe("first");
  });

  it("returns no item when nothing is approved", () => {
    expect(selectNextEligibleItem([item("draft", "draft", 1), item("done", "published", 2)])).toBeNull();
  });

  it("reorders approved items and preserves non-approved items", () => {
    const result = reorderApprovedQueue([item("a", "approved", 1), item("b", "approved", 2), item("draft", "draft", null)], "b", "a");
    expect(result.filter((x) => x.status === "approved").map((x) => `${x.id}:${x.queueOrder}`)).toEqual(["b:1", "a:2"]);
    expect(result.find((x) => x.id === "draft")?.queueOrder).toBeNull();
  });

  it("persists only eligible approved items", async () => {
    const saveOrder = vi.fn().mockResolvedValue(undefined);
    await persistApprovedQueue([item("a", "approved", 1), item("d", "draft", 2)], { saveOrder });
    expect(saveOrder).toHaveBeenCalledWith([item("a", "approved", 1)]);
  });
});
