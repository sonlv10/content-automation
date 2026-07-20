export type FacebookPageCandidate = {
  id: string;
  name: string;
  url?: string;
  role?: string;
  canPublish?: boolean;
};

export type FacebookConnectionBlockerCode =
  | "not_logged_in"
  | "captcha"
  | "two_factor_required"
  | "checkpoint"
  | "no_pages"
  | "page_access"
  | "unclear_page"
  | "manual_action_required";

export type FacebookConnectionBlocker = {
  code: FacebookConnectionBlockerCode;
  message: string;
};

export type FacebookConnectionResult =
  | { kind: "connected"; page: FacebookPageCandidate; candidates: FacebookPageCandidate[] }
  | { kind: "blocked"; blockers: FacebookConnectionBlocker[]; candidates: FacebookPageCandidate[] };

/** Pure, conservative page discovery. It consumes observations supplied by an adapter; it never browses. */
export function detectPageCandidates(observed: readonly FacebookPageCandidate[]): FacebookPageCandidate[] {
  const unique = new Map<string, FacebookPageCandidate>();
  for (const page of observed) {
    const id = page.id.trim();
    const name = page.name.trim();
    if (!id || !name || unique.has(id)) continue;
    unique.set(id, { ...page, id, name });
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function selectDefaultPage(candidates: readonly FacebookPageCandidate[], preferredId?: string): FacebookPageCandidate | null {
  if (preferredId) {
    const preferred = candidates.find((candidate) => candidate.id === preferredId && candidate.canPublish !== false);
    if (preferred) return preferred;
  }
  return candidates.find((candidate) => candidate.canPublish !== false) ?? null;
}

export function connectionResult(
  candidates: readonly FacebookPageCandidate[],
  options: { loggedIn?: boolean; blockers?: FacebookConnectionBlocker[]; preferredId?: string } = {},
): FacebookConnectionResult {
  const normalized = detectPageCandidates(candidates);
  const blockers = [...(options.blockers ?? [])];
  if (options.loggedIn === false) blockers.unshift({ code: "not_logged_in", message: "Sign in to Facebook in the dedicated browser profile." });
  if (normalized.length === 0 && !blockers.some((b) => b.code === "not_logged_in")) blockers.push({ code: "no_pages", message: "No Facebook Pages were detected." });
  const page = selectDefaultPage(normalized, options.preferredId);
  if (!page && normalized.length > 0) blockers.push({ code: "page_access", message: "No detected Page is available for publishing." });
  return blockers.length || !page
    ? { kind: "blocked", blockers, candidates: normalized }
    : { kind: "connected", page, candidates: normalized };
}
