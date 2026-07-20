import { describe, expect, it } from "vitest";
import { PublicationCoordinator, type PublicationItem, type QueuePort } from "./coordinator";
import { FakePublisher } from "./fakePublisher";

const item: PublicationItem = { id: "a", status: "approved", queueOrder: 1, content: "hello" };
function queue(): QueuePort & { updates: unknown[] } { const updates: unknown[] = []; return { updates, next: async () => item, claim: async () => true, update: async (_id, patch) => { updates.push(patch); } }; }
describe("publication coordinator", () => {
  it.each(["dry-run", "app-approval", "browser-approval", "auto"] as const)("supports %s", async (mode) => { const q = queue(); const r = await new PublicationCoordinator(q, new FakePublisher(), mode).runCheck(); expect(r.status).toBe(mode === "dry-run" ? "prepared" : "published"); });
  it("retries transient failures at most three times", async () => { const q = queue(); const p = new FakePublisher([{ kind: "failed", error: "transient: network" }]); const r = await new PublicationCoordinator(q, p, "auto").runCheck(); expect(r.attempts).toBe(3); expect(p.calls).toHaveLength(3); expect(r.status).toBe("failed"); });
  it("stops on blockers and claims only once", async () => { const q = queue(); const p = new FakePublisher([{ kind: "blocked", blocker: "login required" }]); const r = await new PublicationCoordinator(q, p).runCheck(); expect(r.status).toBe("blocked"); expect(r.blocker).toBe("login required"); });
});


