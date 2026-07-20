import { describe, expect, it } from "vitest";
import { transitionPublicationStatus } from "./stateMachine";

describe("publication state transitions", () => {
  it("moves a queued publication through publishing and verification", () => {
    expect(transitionPublicationStatus("queued", "start")).toBe("publishing");
    expect(transitionPublicationStatus("publishing", "verify")).toBe("verifying");
    expect(transitionPublicationStatus("verifying", "success")).toBe("published");
  });

  it("requires verification when the result is uncertain", () => {
    expect(transitionPublicationStatus("verifying", "uncertain")).toBe("verification_required");
  });
});
