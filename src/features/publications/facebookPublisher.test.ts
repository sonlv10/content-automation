import { describe, expect, it, vi } from "vitest";
import { FacebookPublisher, type FacebookBrowser } from "./facebookPublisher";
import type { PublicationItem } from "./coordinator";

const item: PublicationItem = { id: "fb-1", status: "approved", queueOrder: 1, content: "hello" };
function browser(overrides: Partial<FacebookBrowser> = {}): FacebookBrowser {
  return { prepare: vi.fn(async () => ({ url: "https://facebook.com/page/posts/1", readyToPublish: true })), clickPublish: vi.fn(async () => {}), verify: vi.fn(async (): Promise<"verified"> => "verified"), ...overrides };
}
describe("Facebook guarded publisher", () => {
  it("captures final preview and never clicks publish in dry-run", async () => {
    const b = browser(); const p = new FacebookPublisher(b);
    await p.prepare(item); const result = await p.publish(item, "dry-run");
    expect(result).toEqual({ kind: "dry-run" }); expect(b.clickPublish).not.toHaveBeenCalled();
  });
  it("reports missing final pre-publish state as a blocker", async () => {
    const b = browser({ prepare: vi.fn(async () => ({ url: "https://facebook.com", readyToPublish: false })) });
    await expect(new FacebookPublisher(b).prepare(item)).rejects.toThrow("final pre-publish");
  });
  it("waits for app approval before clicking publish", async () => {
    const b = browser({ requestAppApproval: vi.fn(async () => false) }); const p = new FacebookPublisher(b);
    await p.prepare(item); const result = await p.publish(item, "app-approval");
    expect(result).toEqual({ kind: "blocked", blocker: "app approval was not granted" }); expect(b.clickPublish).not.toHaveBeenCalled();
  });
  it("waits for browser approval and verifies publication", async () => {
    const b = browser({ requestBrowserApproval: vi.fn(async () => true) }); const p = new FacebookPublisher(b);
    await p.prepare(item); const result = await p.publish(item, "browser-approval");
    expect(result.kind).toBe("published"); expect(b.clickPublish).toHaveBeenCalledOnce();
  });
});
