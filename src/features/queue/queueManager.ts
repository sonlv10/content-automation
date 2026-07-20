import type { ContentStatus } from "../content/domain/stateMachine";

export type QueueItem = { id: string; status: ContentStatus; queueOrder: number | null };

/** The queue is an ordered projection of approved, unpublished content. */
export function selectNextEligibleItem(items: QueueItem[]): QueueItem | null {
  return items
    .filter((item) => item.status === "approved" && item.queueOrder !== null)
    .sort((a, b) => a.queueOrder! - b.queueOrder!)[0] ?? null;
}

/** Reorder only approved items and normalize their persisted positions. */
export function reorderApprovedQueue(items: QueueItem[], activeId: string, overId: string): QueueItem[] {
  const approved = items
    .filter((item) => item.status === "approved" && item.queueOrder !== null)
    .sort((a, b) => a.queueOrder! - b.queueOrder!);
  const from = approved.findIndex((item) => item.id === activeId);
  const to = approved.findIndex((item) => item.id === overId);
  if (from < 0 || to < 0 || from === to) return items;
  const moved = approved[from];
  approved.splice(from, 1);
  approved.splice(to, 0, moved);
  const orders = new Map(approved.map((item, index) => [item.id, index + 1]));
  return items.map((item) => orders.has(item.id) ? { ...item, queueOrder: orders.get(item.id)! } : item)
    .sort((a, b) => (a.queueOrder ?? Number.MAX_SAFE_INTEGER) - (b.queueOrder ?? Number.MAX_SAFE_INTEGER));
}

export type QueuePersistence = { saveOrder: (items: QueueItem[]) => Promise<void> };

/** Persistence seam: UI can optimistically reorder, then commit the approved projection. */
export async function persistApprovedQueue(items: QueueItem[], persistence: QueuePersistence): Promise<void> {
  await persistence.saveOrder(items.filter((item) => item.status === "approved" && item.queueOrder !== null));
}
