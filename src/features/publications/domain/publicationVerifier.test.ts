import { describe, expect, it } from "vitest";
import { verifyPublication } from "./publicationVerifier";

describe("verifyPublication", () => {
  it("requires combined independent success signals", () => {
    expect(verifyPublication({ apiResponse: { ok: true, postId: "p1" }, observedPostId: "p1" }).kind).toBe("verified");
    expect(verifyPublication({ apiResponse: { ok: true } }).kind).toBe("uncertain");
  });
  it("accepts visible confirmation plus content match", () => {
    expect(verifyPublication({ visibleConfirmation: true, contentMatch: true }).kind).toBe("verified");
  });
  it("does not turn explicit failure into uncertainty", () => {
    expect(verifyPublication({ explicitFailure: true }).kind).toBe("failed");
  });
  it("is uncertain with no evidence", () => expect(verifyPublication({}).kind).toBe("uncertain"));
});
