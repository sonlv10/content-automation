import { describe, expect, it } from "vitest";
import { createFakeGenerator, createProviderGenerator, validateGeneratedContent } from "./generator";

describe("generation contract", () => {
  it("validates provider envelope and normalizes optional hashtags", () => {
    expect(validateGeneratedContent({ items: [{ content: " Hello ", hashtags: ["marketing", "#a"] }] })).toEqual([{ content: "Hello", hashtags: ["#marketing", "#a"] }]);
    expect(() => validateGeneratedContent({ items: [] })).toThrow();
    expect(() => validateGeneratedContent({ items: [{ content: "", hashtags: [] }] })).toThrow();
    expect(() => validateGeneratedContent({ items: [{ content: "Hello", hashtags: [1] }] })).toThrow();
  });

  it("accepts provider-selected item count", async () => {
    const generate = createProviderGenerator(async () => ({ items: [{ content: "A" }, { content: "B", hashtags: [] }] }));
    await expect(generate({ prompt: "test" })).resolves.toHaveLength(2);
  });

  it("provides a deterministic fake adapter for the structured contract", async () => {
    const generate = createFakeGenerator({ items: [{ content: "A", hashtags: [] }, { content: "B", hashtags: [] }] });
    await expect(generate({ prompt: "test" })).resolves.toHaveLength(2);
  });
});
