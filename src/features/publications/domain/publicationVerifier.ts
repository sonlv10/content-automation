/** Evidence collected after a publish click. This is deliberately data-only so adapters can be tested without a browser. */
export type PublicationVerificationSignals = {
  apiResponse?: { ok: boolean; postId?: string; url?: string; error?: string };
  visibleConfirmation?: boolean;
  observedPostId?: string;
  observedUrl?: string;
  contentMatch?: boolean;
  explicitFailure?: boolean;
};

export type PublicationVerification =
  | { kind: "verified"; confidence: "strong" | "confirmed"; signals: string[] }
  | { kind: "failed"; reason: string; signals: string[] }
  | { kind: "uncertain"; reason: string; signals: string[] };

/** Combines independent evidence conservatively; absence of evidence is never success. */
export function verifyPublication(signals: PublicationVerificationSignals): PublicationVerification {
  const evidence: string[] = [];
  if (signals.explicitFailure || signals.apiResponse?.ok === false) {
    return { kind: "failed", reason: signals.apiResponse?.error ?? "publication was explicitly rejected", signals: ["explicit-failure"] };
  }
  if (signals.apiResponse?.ok) evidence.push("api-success");
  if (signals.visibleConfirmation) evidence.push("visible-confirmation");
  if (signals.observedPostId && signals.apiResponse?.postId === signals.observedPostId) evidence.push("matching-post-id");
  if (signals.observedUrl && signals.apiResponse?.url === signals.observedUrl) evidence.push("matching-url");
  if (signals.contentMatch) evidence.push("content-match");

  const strong = evidence.includes("api-success") && (evidence.includes("matching-post-id") || evidence.includes("matching-url"));
  const confirmed = evidence.includes("api-success") && evidence.includes("visible-confirmation") ||
    evidence.includes("visible-confirmation") && evidence.includes("content-match");
  if (strong) return { kind: "verified", confidence: "strong", signals: evidence };
  if (confirmed) return { kind: "verified", confidence: "confirmed", signals: evidence };
  return { kind: "uncertain", reason: evidence.length ? "publication evidence is incomplete or conflicting" : "no publication evidence observed", signals: evidence };
}
