export type AutomationMode = "dry_run" | "app_approval" | "browser_approval" | "auto";
export type ProviderKind = "openai" | "custom_compatible" | "local";
export type ApiKeyStatus = "not_configured" | "configured" | "testing" | "connected" | "error";

export interface ProviderProfile {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  status: ApiKeyStatus;
}

export interface SecretAdapter {
  hasKey(): Promise<boolean>;
  setKey(key: string): Promise<void>;
  deleteKey(): Promise<void>;
  testKey(): Promise<boolean>;
}
export interface ProviderAdapter extends SecretAdapter { testConnection(profile: ProviderProfile): Promise<boolean>; generate?(profile: ProviderProfile, prompt: string): Promise<unknown>; }
export type SettingsInput = Omit<UserSettings, "providers" | "activeProviderId"> & Partial<Pick<UserSettings, "providers" | "activeProviderId">>;
export interface SettingsAdapter { load(): Promise<UserSettings>; save(settings: SettingsInput): Promise<void>; }
export interface UserSettings {
  defaultPageId: string;
  defaultPageName: string;
  automationMode: AutomationMode;
  providers: ProviderProfile[];
  activeProviderId: string;
}

export const defaultSettings: UserSettings = {
  defaultPageId: "", defaultPageName: "", automationMode: "app_approval", providers: [], activeProviderId: ""
};
export function validateProvider(profile: Partial<ProviderProfile>): string[] {
  const errors: string[] = [];
  if (!profile.name?.trim()) errors.push("Provider name is required");
  if (!profile.model?.trim()) errors.push("Model is required");
  if (profile.kind === "custom_compatible" && !profile.baseUrl?.trim()) errors.push("Base URL is required for custom providers");
  if (profile.kind !== "local" && profile.baseUrl && !/^https?:\/\//.test(profile.baseUrl)) errors.push("Base URL must use http or https");
  return errors;
}
export function maskApiKey(configured: boolean): string { return configured ? "••••••••••••" : "Not configured"; }
export class FakeSecretAdapter implements SecretAdapter {
  private key = "";
  constructor(private readonly validKey = "sk-test") {}
  async hasKey() { return this.key.length > 0; }
  async setKey(key: string) { if (!key.trim()) throw new Error("API key is required"); this.key = key; }
  async deleteKey() { this.key = ""; }
  async testKey() { return this.key === this.validKey; }
}
export class FakeProviderAdapter extends FakeSecretAdapter implements ProviderAdapter {
  async testConnection(profile: ProviderProfile) { return validateProvider(profile).length === 0 && (profile.kind === "local" || await this.testKey()); }
}

/** Safe OpenAI-compatible connectivity probe. It only performs GET /models. */
export class OpenAICompatibleProviderAdapter implements ProviderAdapter {
  private key = "";
  async hasKey() { return Boolean(this.key); }
  async setKey(key: string) { this.key = key; }
  async deleteKey() { this.key = ""; }
  async testKey() { return Boolean(this.key); }
  async generate(profile: ProviderProfile, prompt: string): Promise<unknown> {
    if (validateProvider(profile).length > 0) throw new Error("Provider configuration is invalid");
    const base = profile.baseUrl.replace(/\/$/, "");
    const response = await fetch(`${base}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", ...(this.key ? { Authorization: `Bearer ${this.key}` } : {}) }, body: JSON.stringify({ model: profile.model, messages: [{ role: "system", content: "Return only valid JSON: {\\\"items\\\":[{\\\"content\\\":string,\\\"hashtags\\\":string[]}]}. Generate useful social media post variations. Hashtags are optional." }, { role: "user", content: prompt }] }) });
    if (!response.ok) throw new Error(`Provider request failed (${response.status})`);
    const payload = await response.json() as { choices?: Array<{ message?: { content?: unknown } }> };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("Provider returned no message content");
    try { return JSON.parse(content); } catch { throw new Error("Provider returned invalid JSON"); }
  }
  async testConnection(profile: ProviderProfile) {
    if (validateProvider(profile).length > 0) return false;
    const base = profile.baseUrl.replace(/\/$/, "");
    const headers: Record<string, string> = this.key ? { Authorization: `Bearer ${this.key}` } : {};
    const response = await fetch(`${base}/models`, { headers });
    if (!response.ok) return false;
    const payload = await response.json() as { data?: Array<{ id?: string }> };
    return Array.isArray(payload.data) && payload.data.some(model => model.id === profile.model);
  }
}
export class FakeSettingsAdapter implements SettingsAdapter {
  private settings: UserSettings = { ...defaultSettings, providers: [] };
  async load() { return { ...this.settings, providers: this.settings.providers.map(p => ({ ...p })) }; }
  async save(settings: SettingsInput) { this.settings = { ...this.settings, ...settings, providers: (settings.providers ?? []).map(p => ({ ...p })), activeProviderId: settings.activeProviderId ?? this.settings.activeProviderId }; }
}
