import { useEffect, useState } from "react";
import { defaultSettings, FakeSettingsAdapter, OpenAICompatibleProviderAdapter, maskApiKey, validateProvider, type AutomationMode, type ProviderAdapter, type ProviderKind, type SettingsAdapter, type UserSettings } from "./domain/settings";

const labels: Record<ProviderKind, string> = { openai: "OpenAI", custom_compatible: "Custom compatible", local: "Local model" };

// Keep fallback adapter identities stable. Creating them in a default prop expression
// creates a new object on every render, retriggering the load effect indefinitely.
const defaultProviderAdapter = new OpenAICompatibleProviderAdapter();
const defaultSettingsAdapter = new FakeSettingsAdapter();

export function SettingsPanel({ provider = defaultProviderAdapter, settings = defaultSettingsAdapter }: { provider?: ProviderAdapter; settings?: SettingsAdapter }) {
  const [value, setValue] = useState<UserSettings>(defaultSettings); const [selected, setSelected] = useState(""); const [draft, setDraft] = useState({ name: "", kind: "openai" as ProviderKind, baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini", key: "" }); const [configured, setConfigured] = useState(false); const [status, setStatus] = useState("Loading…");
  useEffect(() => {
    let active = true;
    setStatus("Loading…");
    void settings.load().then(v => {
      if (!active) return;
      setValue(v);
      const first = v.providers.find(p => p.id === v.activeProviderId) ?? v.providers[0];
      setSelected(first?.id || "");
      if (first) {
        setConfigured(first.hasApiKey);
        setDraft({ name: first.name, kind: first.kind, baseUrl: first.baseUrl, model: first.model, key: "" });
      }
      setStatus("");
    }).catch(error => {
      if (!active) return;
      setStatus(error instanceof Error ? `Load failed: ${error.message}` : "Load failed");
    });
    return () => { active = false; };
  }, [settings]);
  const current = value.providers.find(p => p.id === selected);
  function edit(id: string) { const p = value.providers.find(x => x.id === id); if (p) { setSelected(id); setDraft({ name: p.name, kind: p.kind, baseUrl: p.baseUrl, model: p.model, key: "" }); setConfigured(p.hasApiKey); } }
  async function test() {
    const errors = validateProvider(draft);
    if (errors.length) { setStatus(errors[0]); return; }
    setStatus("Testing…");
    try {
      if (draft.key) await provider.setKey(draft.key);
      const profile = { id: selected || "test", name: draft.name.trim(), kind: draft.kind, baseUrl: draft.baseUrl.trim(), model: draft.model.trim(), hasApiKey: configured || Boolean(draft.key), status: "testing" as const };
      const ok = await provider.testConnection(profile);
      setStatus(ok ? "Connected" : "Connection failed — check endpoint, model, or API key");
    } catch (error) {
      setStatus(error instanceof Error ? `Connection failed: ${error.message}` : "Connection failed");
    }
  }
  async function save() { const errors = validateProvider(draft); if (errors.length) { setStatus(errors[0]); return; } const id = selected || crypto.randomUUID(); if (draft.key) await provider.setKey(draft.key); const p = { id, name: draft.name.trim(), kind: draft.kind, baseUrl: draft.baseUrl.trim(), model: draft.model.trim(), hasApiKey: configured || !!draft.key, status: "configured" as const }; const next = value.providers.some(x => x.id === id) ? value.providers.map(x => x.id === id ? p : x) : [...value.providers, p]; const nextValue = { ...value, providers: next, activeProviderId: value.activeProviderId || id }; setValue(nextValue); setSelected(id); setConfigured(p.hasApiKey); await settings.save(nextValue); setStatus("Saved"); }
  return <section aria-label="Settings" className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><h2 className="text-xl font-bold">Settings</h2><p className="mt-1 text-sm text-slate-500">Provider secrets stay local and are never shown in full.</p><div className="mt-5"><div className="flex items-center justify-between"><h3 className="font-semibold">AI providers</h3><button onClick={() => { setSelected(""); setConfigured(false); setDraft({ name: "", kind: "openai", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini", key: "" }); }} className="rounded-lg border px-3 py-2 text-sm">Add provider</button></div><div className="mt-3 grid gap-3 md:grid-cols-3">{value.providers.map(p => <button key={p.id} type="button" onClick={() => edit(p.id)} aria-label={`Edit ${p.name} provider`} className={`rounded-xl border p-3 text-left ${p.id === value.activeProviderId ? "border-indigo-500 bg-indigo-50" : ""}`}><strong>{p.name}</strong><div className="text-sm text-slate-500">{labels[p.kind]} · {p.model}</div><div className="text-xs">{maskApiKey(p.hasApiKey)}</div></button>)}</div><div className="mt-4 grid gap-3 md:grid-cols-2"><input aria-label="Provider name" value={draft.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} placeholder="Provider name" className="rounded-lg border p-2.5" /><select aria-label="Provider type" value={draft.kind} onChange={e => setDraft(d => ({ ...d, kind: e.target.value as ProviderKind }))} className="rounded-lg border p-2.5">{Object.entries(labels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><input aria-label="Base URL" value={draft.baseUrl} onChange={e => setDraft(d => ({ ...d, baseUrl: e.target.value }))} placeholder="Base URL" className="rounded-lg border p-2.5" /><input aria-label="Model" value={draft.model} onChange={e => setDraft(d => ({ ...d, model: e.target.value }))} placeholder="Model" className="rounded-lg border p-2.5" /><input aria-label="API key" type="password" value={draft.key} onChange={e => setDraft(d => ({ ...d, key: e.target.value }))} placeholder={maskApiKey(configured)} className="rounded-lg border p-2.5" /></div><div className="mt-3 flex gap-2"><button onClick={() => void save()} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white">Save provider</button><button disabled={!current} onClick={() => void test()} className="rounded-lg border px-3 py-2 text-sm">Test connection</button><button disabled={!current} onClick={() => { if (current) { const next = { ...value, activeProviderId: current.id }; setValue(next); void settings.save(next).then(() => setStatus("Active provider saved")).catch(error => setStatus(error instanceof Error ? `Save failed: ${error.message}` : "Save failed")); } }} className="rounded-lg border px-3 py-2 text-sm">Use this provider</button></div></div><div className="mt-6 grid gap-5 md:grid-cols-2"><div><label className="text-sm font-medium">Default Page</label><input aria-label="Default Page" value={value.defaultPageName} onChange={e => setValue(v => ({ ...v, defaultPageName: e.target.value }))} placeholder="Select a connected Page" className="mt-2 w-full rounded-lg border p-2.5" /></div><div><label className="text-sm font-medium">Automation mode</label><select aria-label="Automation mode" value={value.automationMode} onChange={e => setValue(v => ({ ...v, automationMode: e.target.value as AutomationMode }))} className="mt-2 w-full rounded-lg border p-2.5"><option value="dry_run">Dry run</option><option value="app_approval">App approval</option><option value="browser_approval">Browser approval</option><option value="auto">Auto</option></select></div></div><div className="mt-4 flex items-center justify-between"><span role="status" className="text-sm text-slate-500">{status}</span><button onClick={() => void settings.save(value).then(() => setStatus("Saved"))} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Save settings</button></div></section>;
}
