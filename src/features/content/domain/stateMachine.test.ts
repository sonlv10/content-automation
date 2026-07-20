import { describe, expect, it } from "vitest";
import { transitionContentStatus } from "./stateMachine";

describe("content state transitions", () => {
  it("allows draft to approved", () => {
    expect(transitionContentStatus("draft", "approve")).toBe("approved");
  });

  it("returns approved content to draft when edited", () => {
    expect(transitionContentStatus("approved", "edit")).toBe("draft");
  });

  it("rejects publishing a draft", () => {
    expect(() => transitionContentStatus("draft", "publish")).toThrow();
  });

  it("does not allow changes to published content", () => {
    expect(() => transitionContentStatus("published", "edit")).toThrow();
  });
});
