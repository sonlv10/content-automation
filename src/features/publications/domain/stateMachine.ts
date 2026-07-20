export type PublicationStatus = "queued" | "publishing" | "verifying" | "published" | "failed" | "verification_required" | "cancelled";
export type PublicationAction = "start" | "verify" | "success" | "uncertain" | "fail" | "cancel" | "retry";

const transitions: Record<PublicationStatus, Partial<Record<PublicationAction, PublicationStatus>>> = {
  queued: { start: "publishing", cancel: "cancelled" },
  publishing: { verify: "verifying", fail: "failed", cancel: "cancelled" },
  verifying: { success: "published", uncertain: "verification_required", fail: "failed" },
  published: {},
  failed: { retry: "queued" },
  verification_required: {},
  cancelled: {},
};

export function transitionPublicationStatus(status: PublicationStatus, action: PublicationAction): PublicationStatus {
  const next = transitions[status][action];
  if (!next) throw new Error(`Invalid publication transition: ${status} -> ${action}`);
  return next;
}
