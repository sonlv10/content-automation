export type ContentStatus =
  | "draft" | "approved" | "rejected" | "publishing"
  | "verifying" | "published" | "failed" | "verification_required";

export type ContentAction = "approve" | "reject" | "edit" | "publish" | "verify" | "fail" | "retry";

const transitions: Record<ContentStatus, Partial<Record<ContentAction, ContentStatus>>> = {
  draft: { approve: "approved", reject: "rejected" },
  approved: { edit: "draft", reject: "rejected", publish: "publishing" },
  rejected: { edit: "draft" },
  publishing: { verify: "verifying", fail: "failed" },
  verifying: { verify: "published", fail: "verification_required" },
  published: {},
  failed: { retry: "approved", edit: "draft" },
  verification_required: { retry: "approved", edit: "draft" },
};

export function transitionContentStatus(status: ContentStatus, action: ContentAction): ContentStatus {
  const next = transitions[status][action];
  if (!next) throw new Error(`Invalid content transition: ${status} -> ${action}`);
  return next;
}
