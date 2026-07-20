import { connectionResult, type FacebookConnectionResult, type FacebookPageCandidate } from "./domain/facebook";

export type FacebookAdapter = {
  detectPages: () => Promise<FacebookPageCandidate[]>;
  testConnection: (preferredId?: string) => Promise<FacebookConnectionResult>;
};

/** Deterministic adapter for domain/UI tests. No browser, network, or Facebook calls are made. */
export class FakeFacebookAdapter implements FacebookAdapter {
  constructor(
    private readonly pages: FacebookPageCandidate[] = [],
    private readonly options: Parameters<typeof connectionResult>[1] = {},
  ) {}

  async detectPages(): Promise<FacebookPageCandidate[]> {
    return [...this.pages];
  }

  async testConnection(preferredId?: string): Promise<FacebookConnectionResult> {
    const configured = this.options ?? {};
    return connectionResult(await this.detectPages(), { ...configured, preferredId: preferredId ?? configured.preferredId });
  }
}
