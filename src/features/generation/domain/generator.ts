export type GeneratedContent = { content: string; hashtags: string[] };
export type GenerationRequest = { prompt: string; model?: string };
export type ContentGenerator = (request: GenerationRequest) => Promise<GeneratedContent[]>;

export function validateGeneratedContent(value: unknown): GeneratedContent[] {
  if (!value || typeof value !== "object" || !Array.isArray((value as { items?: unknown }).items)) throw new Error("Provider response must contain an items array.");
  const items = (value as { items: unknown[] }).items;
  if (items.length === 0) throw new Error("Provider returned no content items.");
  return items.map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`Item ${index + 1} is invalid.`);
    const candidate = item as { content?: unknown; hashtags?: unknown };
    if (typeof candidate.content !== "string" || !candidate.content.trim()) throw new Error(`Item ${index + 1} has empty content.`);
    if (candidate.hashtags !== undefined && (!Array.isArray(candidate.hashtags) || !candidate.hashtags.every((tag) => typeof tag === "string"))) throw new Error(`Item ${index + 1} has invalid hashtags.`);
    const hashtags = (candidate.hashtags ?? []).map((tag: string) => {
      const normalized = tag.trim().replace(/^#+/, "");
      return normalized ? `#${normalized}` : "";
    }).filter(Boolean);
    return { content: candidate.content.trim(), hashtags };
  });
}

export function createProviderGenerator(generate: (prompt: string) => Promise<unknown>): ContentGenerator {
  return async (request) => {
    if (!request.prompt.trim()) throw new Error("Prompt is required.");
    return validateGeneratedContent(await generate(request.prompt));
  };
}

/** Test-only deterministic generator. */
export function createFakeGenerator(response: unknown, delayMs = 0): ContentGenerator {
  return async (_request) => {
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    return validateGeneratedContent(response);
  };
}
