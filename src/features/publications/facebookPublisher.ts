import type { PublicationItem, PublicationMode, PublishResult, Publisher } from "./coordinator";
import { verifyPublication, type PublicationVerificationSignals } from "./domain/publicationVerifier";

/** Narrow seam for the real Browser Agent/Playwright implementation. Tests use a fake. */
export type FacebookBrowser = {
  prepare: (item: PublicationItem) => Promise<FacebookPreview>;
  requestAppApproval?: (preview: FacebookPreview) => Promise<boolean>;
  requestBrowserApproval?: (preview: FacebookPreview) => Promise<boolean>;
  clickPublish: () => Promise<void>;
  verify?: (item: PublicationItem, preview: FacebookPreview) => Promise<"verified" | "uncertain" | "failed" | PublicationVerificationSignals>;
};

export type FacebookPreview = {
  url: string;
  screenshot?: string;
  text?: string;
  /** True only when the agent has reached the final pre-publish state. */
  readyToPublish: boolean;
};

/** Guarded Facebook adapter. It intentionally keeps approval and publishing separate. */
export class FacebookPublisher implements Publisher {
  private preview?: FacebookPreview;
  constructor(private readonly browser: FacebookBrowser) {}

  async prepare(item: PublicationItem): Promise<void> {
    const preview = await this.browser.prepare(item);
    if (!preview.readyToPublish) throw new Error("blocker: Facebook did not reach final pre-publish state");
    this.preview = preview;
  }

  async publish(item: PublicationItem, mode: PublicationMode): Promise<PublishResult> {
    if (!this.preview) return { kind: "blocked", blocker: "Facebook preview is not prepared" };
    // This is an explicit hard guard: dry-run can never invoke the publish control.
    if (mode === "dry-run") return { kind: "dry-run" };

    if (mode === "app-approval") {
      if (!this.browser.requestAppApproval) return { kind: "blocked", blocker: "app approval adapter unavailable" };
      if (!(await this.browser.requestAppApproval(this.preview))) return { kind: "blocked", blocker: "app approval was not granted" };
    }
    if (mode === "browser-approval") {
      if (!this.browser.requestBrowserApproval) return { kind: "blocked", blocker: "browser approval adapter unavailable" };
      if (!(await this.browser.requestBrowserApproval(this.preview))) return { kind: "blocked", blocker: "browser approval was not granted" };
    }
    try {
      await this.browser.clickPublish();
    } catch (error) {
      return { kind: "blocked", blocker: String(error) };
    }
    const raw = this.browser.verify ? await this.browser.verify(item, this.preview) : "uncertain";
    const verification = typeof raw === "string" ? raw : verifyPublication(raw).kind;
    if (verification === "uncertain") return { kind: "uncertain", error: "Facebook publication requires verification" };
    if (verification === "failed") return { kind: "failed", error: "Facebook publication could not be verified" };
    return { kind: "published", url: this.preview.url };
  }
}
