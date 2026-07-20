import { describe, expect, it, vi } from "vitest";
import { deleteExpiredArtifacts, redactSensitive, redactTrace } from "./artifactPrivacy";

describe("artifact privacy", () => {
  it("redacts credentials while retaining context", () => {
    const result = redactSensitive("Authorization: Bearer abc123 api_key=top-secret password: hello sk-proj-123456789012");
    expect(result).toContain("Authorization: Bearer [REDACTED]");
    expect(result).not.toMatch(/abc123|top-secret|hello|sk-proj/);
  });

  it("redacts nested trace values and sensitive keys", () => {
    const result = redactTrace({ headers: { cookie: "sid=secret", ok: "fine" }, body: "token=hidden" });
    expect(result).toEqual({ headers: { cookie: "[REDACTED]", ok: "fine" }, body: "token=[REDACTED]" });
  });

  it("deletes expired entries only within managed artifact directory", async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    const entries = [
      { path: "C:/runs/a.png", createdAt: 0 },
      { path: "C:/other/secret.png", createdAt: 0 },
      { path: "C:/runs/new.png", createdAt: 99 },
    ];
    const deleted = await deleteExpiredArtifacts("C:/runs", entries, 100, 10, { remove });
    expect(deleted.map((entry) => entry.path)).toEqual(["C:/runs/a.png"]);
    expect(remove).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledWith("C:/runs/a.png");
  });
});
