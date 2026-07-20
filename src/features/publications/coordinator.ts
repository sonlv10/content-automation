import type { PublicationStatus } from "./domain/stateMachine";

export type PublicationMode = "dry-run" | "app-approval" | "browser-approval" | "auto";
export type FailureKind = "transient" | "permanent" | "uncertain" | "blocker";
export type PublicationItem = { id: string; status: "approved"; queueOrder: number; pageId?: string; content: string };
export type PublishResult = { kind: "published" | "dry-run" | "blocked" | "failed" | "uncertain"; url?: string; error?: string; blocker?: string };
export type Publisher = {
  prepare: (item: PublicationItem) => Promise<void>;
  publish: (item: PublicationItem, mode: PublicationMode) => Promise<PublishResult>;
  verify?: (item: PublicationItem) => Promise<"verified" | "uncertain" | "failed">;
};
export type QueuePort = { next: () => Promise<PublicationItem | null>; claim: (id: string) => Promise<boolean>; update: (id: string, patch: { status: PublicationStatus; attempts: number; error?: string; blocker?: string; url?: string }) => Promise<void> };
export type CoordinatorResult = { itemId: string | null; status: PublicationStatus | "dry_run" | "prepared" | "blocked" | "idle"; attempts: number; error?: string; blocker?: string; url?: string };

const MAX_TRANSIENT_RETRIES = 3;

/** Orchestrates exactly one queue item per check. It is deliberately adapter-free. */
export class PublicationCoordinator {
  private running = false;
  constructor(private readonly queue: QueuePort, private readonly publisher: Publisher, private readonly mode: PublicationMode = "app-approval") {}

  async runCheck(): Promise<CoordinatorResult> {
    if (this.running) return { itemId: null, status: "blocked", attempts: 0, blocker: "publication already running" };
    this.running = true;
    try {
      const item = await this.queue.next();
      if (!item) return { itemId: null, status: "idle", attempts: 0 };
      if (!(await this.queue.claim(item.id))) return { itemId: item.id, status: "blocked", attempts: 0, blocker: "item could not be claimed" };
      let attempts = 0;
      await this.queue.update(item.id, { status: "publishing", attempts });
      try { await this.publisher.prepare(item); } catch (e) { return await this.block(item, attempts, String(e)); }
      if (this.mode === "dry-run") { await this.queue.update(item.id, { status: "queued", attempts, error: "dry-run prepared; publication was not attempted" }); return { itemId: item.id, status: "prepared", attempts, error: "dry-run prepared; publication was not attempted" }; }
      while (attempts < MAX_TRANSIENT_RETRIES) {
        attempts++;
        const result = await this.publisher.publish(item, this.mode);
        if (result.kind === "published") { await this.queue.update(item.id, { status: "published", attempts, url: result.url }); return { itemId: item.id, status: "published", attempts, url: result.url }; }
        if (result.kind === "dry-run") { await this.queue.update(item.id, { status: "published", attempts }); return { itemId: item.id, status: "dry_run", attempts }; }
        if (result.kind === "blocked") return await this.block(item, attempts, result.blocker ?? result.error ?? "blocked");
        if (result.kind === "uncertain") { await this.queue.update(item.id, { status: "verification_required", attempts, error: result.error }); return { itemId: item.id, status: "verification_required", attempts, error: result.error }; }
        if (result.kind === "failed" && !result.error?.toLowerCase().startsWith("transient:")) { await this.queue.update(item.id, { status: "failed", attempts, error: result.error }); return { itemId: item.id, status: "failed", attempts, error: result.error }; }
      }
      const error = "transient failure after maximum retries";
      await this.queue.update(item.id, { status: "failed", attempts, error });
      return { itemId: item.id, status: "failed", attempts, error };
    } finally { this.running = false; }
  }
  private async block(item: PublicationItem, attempts: number, blocker: string): Promise<CoordinatorResult> { await this.queue.update(item.id, { status: "failed", attempts, blocker, error: blocker }); return { itemId: item.id, status: "blocked", attempts, blocker }; }
}

export { MAX_TRANSIENT_RETRIES };
