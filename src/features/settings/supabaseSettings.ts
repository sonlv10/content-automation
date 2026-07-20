import type { SupabaseClient } from "@supabase/supabase-js";
import { defaultSettings, type ProviderProfile, type SettingsAdapter, type SettingsInput, type UserSettings } from "./domain/settings";

/** Persists non-secret provider metadata and user preferences in Supabase. API keys stay in the secret adapter. */
export function createSupabaseSettingsAdapter(client: SupabaseClient): SettingsAdapter {
  return {
    async load(): Promise<UserSettings> {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError || !userData.user) throw userError ?? new Error("Not authenticated");
      const userId = userData.user.id;
      // Load providers independently so a legacy/missing user_settings column cannot
      // hide provider rows that are already persisted in ai_providers.
      const providerResult = await client.from("ai_providers").select("id,name,kind,base_url,model,has_api_key,status").eq("user_id", userId).order("created_at", { ascending: true });
      if (providerResult.error) throw providerResult.error;
      // Settings are optional for older installations. Never discard provider rows
      // just because user_settings is missing a newly-added column or row.
      const settingsResult = await client.from("user_settings").select("default_page_id,default_page_name,automation_mode,active_provider_id").eq("user_id", userId).maybeSingle();
      const settings = settingsResult.data;
      const providers = providerResult.data ?? [];
      return {
        defaultPageId: settings?.default_page_id ?? "",
        defaultPageName: settings?.default_page_name ?? "",
        automationMode: settings?.automation_mode ?? defaultSettings.automationMode,
        activeProviderId: settings?.active_provider_id ?? "",
        providers: providers.map((p: any): ProviderProfile => ({ id: p.id, name: p.name, kind: p.kind, baseUrl: p.base_url, model: p.model, hasApiKey: Boolean(p.has_api_key), status: p.status ?? "configured" })),
      };
    },
    async save(input: SettingsInput): Promise<void> {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError || !userData.user) throw userError ?? new Error("Not authenticated");
      const userId = userData.user.id;
      // Providers must exist before user_settings references active_provider_id.
      // Upserting settings first violates the FK for a newly-created provider.
      for (const provider of input.providers ?? []) {
        const result = await client.from("ai_providers").upsert({ id: provider.id, user_id: userId, name: provider.name, kind: provider.kind, base_url: provider.baseUrl, model: provider.model, has_api_key: provider.hasApiKey, status: provider.status }, { onConflict: "id" });
        if (result.error) throw result.error;
      }
      const { error } = await client.from("user_settings").upsert({ user_id: userId, default_page_id: input.defaultPageId, default_page_name: input.defaultPageName, automation_mode: input.automationMode, active_provider_id: input.activeProviderId ?? null }, { onConflict: "user_id" });
      if (error) throw error;
    },
  };
}
