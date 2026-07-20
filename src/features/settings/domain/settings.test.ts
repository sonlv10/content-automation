import { describe, expect, it } from "vitest";
import { FakeSecretAdapter, FakeSettingsAdapter, defaultSettings, maskApiKey } from "./settings";

describe("settings boundary", () => {
  it("never exposes key and tests through adapter", async () => {
    const secret = new FakeSecretAdapter();
    expect(maskApiKey(false)).toBe("Not configured");
    await secret.setKey("sk-test");
    expect(maskApiKey(await secret.hasKey())).not.toContain("sk-test");
    expect(await secret.testKey()).toBe(true);
  });
  it("persists default page and automation mode", async () => {
    const adapter = new FakeSettingsAdapter();
    expect(await adapter.load()).toEqual(defaultSettings);
    await adapter.save({ defaultPageId: "p1", defaultPageName: "Demo", automationMode: "dry_run" });
    expect(await adapter.load()).toMatchObject({ defaultPageName: "Demo", automationMode: "dry_run" });
  });
});
