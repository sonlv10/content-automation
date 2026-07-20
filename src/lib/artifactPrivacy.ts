/** Privacy utilities for local browser screenshots and traces.
 * No network or filesystem access is performed here; callers provide artifact metadata
 * and a deletion callback, making retention safe to test and safe to integrate with Tauri.
 */

export const REDACTED = "[REDACTED]";

const SECRET_PATTERNS: RegExp[] = [
  /(authorization\s*:\s*bearer\s+)[^\s,;]+/gi,
  /((?:api[_-]?key|secret|password|token|cookie|session[_-]?id)\s*[=:]\s*)[^\s,;]+/gi,
  /(openai[_-]?api[_-]?key\s*[=:]\s*)[^\s,;]+/gi,
  /\b(?:sk|pk)\-[A-Za-z0-9_-]{12,}\b/g,
  /\b(?:ghp|github_pat|xox[baprs])-?[A-Za-z0-9_-]{12,}\b/g,
];

/** Redacts common credentials from text while retaining field names and context. */
export function redactSensitive(text: string): string {
  return SECRET_PATTERNS.reduce((result, pattern) =>
    result.replace(pattern, (_match, prefix?: string) => `${prefix ?? ""}${REDACTED}`), text);
}

export type TraceValue = string | number | boolean | null | TraceValue[] | { [key: string]: TraceValue };

/** Deeply redacts trace payloads, including nested request/response metadata. */
export function redactTrace<T extends TraceValue>(value: T): T {
  if (typeof value === "string") return redactSensitive(value) as T;
  if (Array.isArray(value)) return value.map((item) => redactTrace(item)) as T;
  if (value !== null && typeof value === "object") {
    const result: { [key: string]: TraceValue } = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = /authorization|cookie|password|secret|token|api[_-]?key/i.test(key)
        ? REDACTED
        : redactTrace(item);
    }
    return result as T;
  }
  return value;
}

export interface ArtifactEntry { path: string; createdAt: number; }
export interface ArtifactStore { remove(path: string): Promise<void>; }

function isWithinManagedDir(path: string, managedDir: string): boolean {
  const normalize = (value: string) => value.replace(/[\\/]+/g, "/").replace(/\/$/, "").toLowerCase();
  const root = normalize(managedDir);
  const candidate = normalize(path);
  return candidate === root || candidate.startsWith(`${root}/`);
}

/** Returns old artifacts and removes only paths inside the explicitly managed directory. */
export async function deleteExpiredArtifacts(
  managedDir: string,
  entries: readonly ArtifactEntry[],
  now: number,
  retentionMs: number,
  store: ArtifactStore,
): Promise<ArtifactEntry[]> {
  if (retentionMs < 0 || !Number.isFinite(retentionMs)) throw new Error("retentionMs must be non-negative");
  const expired = entries.filter((entry) => now - entry.createdAt >= retentionMs);
  const deleted: ArtifactEntry[] = [];
  for (const entry of expired) {
    if (!isWithinManagedDir(entry.path, managedDir)) continue;
    await store.remove(entry.path);
    deleted.push(entry);
  }
  return deleted;
}
