import { describe, expect, it } from "vitest";
import { connectionResult, detectPageCandidates, selectDefaultPage } from "./facebook";
import { FakeFacebookAdapter } from "../fakeFacebookAdapter";

describe("Facebook safe connection domain", () => {
  const pages = [{ id: "2", name: "Zoo", canPublish: true }, { id: "1", name: "Alpha", canPublish: true }];
  it("deduplicates and deterministically sorts candidates", () => expect(detectPageCandidates([...pages, pages[0], { id: "", name: "bad" }])).toEqual([pages[1], pages[0]]));
  it("normalizes identifiers before deduplication", () => {
    expect(detectPageCandidates([{ id: " 2 ", name: " Zoo " }, pages[1]])).toEqual([
      { id: "1", name: "Alpha", canPublish: true },
      { id: "2", name: "Zoo" },
    ]);
  });
  it("prefers configured page, otherwise first publishable", () => {
    expect(selectDefaultPage(pages, "2")?.id).toBe("2");
    expect(selectDefaultPage([{ id: "x", name: "No", canPublish: false }, ...pages])?.id).toBe("2");
  });
  it("returns blockers rather than guessing when logged out or inaccessible", () => {
    expect(connectionResult(pages, { loggedIn: false }).kind).toBe("blocked");
    expect(connectionResult([{ id: "x", name: "No", canPublish: false }]).kind).toBe("blocked");
  });
  it("fake adapter is side-effect free and reports connection", async () => {
    const result = await new FakeFacebookAdapter(pages).testConnection("2");
    expect(result).toMatchObject({ kind: "connected", page: { id: "2" } });
  });
});
