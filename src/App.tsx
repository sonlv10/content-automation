import { useEffect, useMemo, useState } from "react";
import { AuthPanel } from "./features/auth/AuthPanel";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { createProviderGenerator, type GeneratedContent } from "./features/generation/domain/generator";
import { OpenAICompatibleProviderAdapter, type ProviderProfile } from "./features/settings/domain/settings";
import { reorderApprovedQueue } from "./features/queue/queueManager";
import { createFakeContentRepository, createSupabaseContentRepository, type ContentRepository } from "./lib/contentRepository";
import { SettingsPanel } from "./features/settings/SettingsPanel";
import { createSupabaseSettingsAdapter } from "./features/settings/supabaseSettings";
import { AutomationMonitor, type AutomationRun } from "./features/automation-monitor/AutomationMonitor";
import "./index.css";

type View = "queue" | "generate" | "automation" | "facebook" | "settings";
type Post = { id: number; status: string; text: string; tags: string[]; recordId?: string; publishedAt?: string | null };
type GeneratedDraft = GeneratedContent & { id: string };

function App() {
  const [view, setView] = useState<View>("queue");
  const [prompt, setPrompt] = useState("");
  const [generated, setGenerated] = useState<GeneratedDraft[]>([]);
  const [selectedGenerated, setSelectedGenerated] = useState<Set<string>>(new Set());
  const [queueTab, setQueueTab] = useState<"all" | "draft" | "approved" | "posted">("all");
  const [selectedPosts, setSelectedPosts] = useState<Set<number>>(new Set());
  const [generationState, setGenerationState] = useState<"idle" | "loading" | "error">("idle");
  const [generationError, setGenerationError] = useState("");
  const [authenticated, setAuthenticated] = useState(!isSupabaseConfigured);
  const [posts, setPosts] = useState<Post[]>([]);
  const [draggedPost, setDraggedPost] = useState<number | null>(null);
  const [userId, setUserId] = useState("local-user");
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const repository = useMemo<ContentRepository>(() => supabase ? createSupabaseContentRepository(supabase) : createFakeContentRepository(), []);
  const settingsAdapter = useMemo(() => supabase ? createSupabaseSettingsAdapter(supabase) : undefined, []);
  const providerAdapter = useMemo(() => new OpenAICompatibleProviderAdapter(), []);
  const [activeProvider, setActiveProvider] = useState<ProviderProfile | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setAuthenticated(Boolean(data.session));
      if (data.session?.user.id) setUserId(data.session.user.id);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setAuthenticated(event === "SIGNED_IN" || Boolean(session));
      if (session?.user.id) setUserId(session.user.id);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    setLoadState("loading");
    void (settingsAdapter ?? { load: async () => ({ providers: [], activeProviderId: "" }) }).load().then((settings) => { const provider = settings.providers.find((item) => item.id === settings.activeProviderId) ?? settings.providers[0]; setActiveProvider(provider ?? null); }).catch(() => setActiveProvider(null));
    void repository.loadContent().then((records) => {
      if (!active) return;
      setPosts(records.map((record, index) => ({ id: index + 1, recordId: record.id, status: record.status, text: record.currentContent, tags: record.hashtags })));
      setLoadState("ready");
    }).catch(() => { if (active) setLoadState("error"); });
    return () => { active = false; };
  }, [authenticated, repository]);

  if (!authenticated) return <div className="min-h-screen bg-[#f7f8fc] px-6 py-16"><AuthPanel /></div>;

  const approvedCount = posts.filter((post) => post.status === "approved").length;
  const titles: Record<View, string> = { queue: "Content queue", generate: "Generate content", automation: "Automation", facebook: "Facebook Page", settings: "Settings" };
  const approve = (id: number) => {
    setPosts((current) => current.map((post) => post.id === id ? { ...post, status: "approved" } : post));
    const post = posts.find((item) => item.id === id);
    if (post?.recordId) void repository.updateContent(post.recordId, { status: "approved", queueOrder: approvedCount + 1 }).catch(() => undefined);
  };
  async function generateContent() {
    if (!prompt.trim()) { setGenerationError("Please enter a content description first."); setGenerationState("error"); return; }
    setGenerationState("loading"); setGenerationError("");
    try {
      if (!activeProvider || !providerAdapter.generate) throw new Error("Configure and select an AI provider in Settings first.");
      const result = await createProviderGenerator((text) => providerAdapter.generate!(activeProvider, text))({ prompt });
      setGenerated(result.map((item) => ({ ...item, id: crypto.randomUUID() })));
      setGenerationState("idle"); setPrompt("");
    } catch (error) { setGenerationState("error"); setGenerationError(error instanceof Error ? error.message : "Unable to generate content."); }
  }
  const deleteGenerated = (id: string) => { setGenerated((items) => items.filter((item) => item.id !== id)); setSelectedGenerated((items) => { const next = new Set(items); next.delete(id); return next; }); };
  const togglePost = (id: number, checked: boolean) => setSelectedPosts((current) => { const next = new Set(current); checked ? next.add(id) : next.delete(id); return next; });
  const deleteSelectedPosts = async () => { for (const post of visiblePosts.filter((item) => selectedPosts.has(item.id))) await deletePost(post); setSelectedPosts(new Set()); };
  const deletePost = async (post: Post) => {
    if (!window.confirm("Delete this content? This action cannot be undone.")) return;
    try {
      if (post.recordId) await repository.deleteContent(post.recordId);
      setPosts((current) => current.filter((item) => item.id !== post.id));
    } catch (error) {
      setGenerationError(error instanceof Error ? error.message : "Unable to delete content.");
    }
  };
  const pushGenerated = async (ids: string[]) => {
    const items = generated.filter((item) => ids.includes(item.id));
    if (!items.length) return;
    try {
      const generation = await repository.createGeneration({ userId, prompt: "Generated content", model: activeProvider?.model ?? "unknown", requestedCount: items.length });
      const records = await Promise.all(items.map((item) => repository.createContent({ generationId: generation.id, userId, originalContent: item.content, currentContent: item.content, hashtags: item.hashtags, status: "draft", queueOrder: null })));
      setPosts((current) => [...current, ...records.map((record, index) => ({ id: current.length + index + 1, recordId: record.id, status: record.status, text: record.currentContent, tags: record.hashtags }))]);
      setGenerated((current) => current.filter((item) => !ids.includes(item.id)));
      setSelectedGenerated(new Set());
    } catch (error) { setGenerationError(error instanceof Error ? error.message : "Unable to push content to queue."); }
  };
  const visiblePosts = posts.filter((post) => queueTab === "all" || (queueTab === "draft" && post.status === "draft") || (queueTab === "approved" && ["approved", "publishing", "verifying"].includes(post.status)) || (queueTab === "posted" && post.status === "published"));
  const dropPost = (post: Post) => {
    if (draggedPost === null || draggedPost === post.id) return;
    const items = posts.map((item, index) => ({ id: String(item.id), status: item.status === "approved" ? "approved" as const : "draft" as const, queueOrder: item.status === "approved" ? index + 1 : null }));
    const reordered = reorderApprovedQueue(items, String(draggedPost), String(post.id));
    setPosts(reordered.map((item) => posts.find((candidate) => String(candidate.id) === item.id)!));
    void repository.saveQueueOrder(reordered.filter((item) => item.status === "approved").map((item, index) => ({ id: posts.find((candidate) => String(candidate.id) === item.id)?.recordId ?? item.id, queueOrder: index + 1 }))).catch(() => undefined);
    setDraggedPost(null);
  };
  const nav = (target: View, icon: string, label: string) => <button onClick={() => setView(target)} className={`flex w-full items-center rounded-lg px-3 py-3 text-left text-sm ${view === target ? "bg-[#efefff] font-semibold text-[#635bff]" : "text-slate-500 hover:bg-slate-50"}`}>{icon} {label}</button>;

  return <div className="min-h-screen bg-[#f7f8fc] text-[#172033] md:grid md:grid-cols-[240px_1fr]">
    <aside className="hidden border-r border-[#e7eaf1] bg-white p-6 md:flex md:flex-col"><div className="mb-9 flex items-center gap-2 px-2 text-lg font-bold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#635bff] text-xl text-white">✦</span>ContentPilot</div><p className="px-3 text-[10px] font-bold tracking-widest text-slate-400">WORKSPACE</p><nav className="mt-2 grid gap-1">{nav("queue", "▦", "Content queue")}{nav("generate", "✧", "Generate")}{nav("automation", "◷", "Automation")}{nav("facebook", "▣", "Facebook Page")}</nav><div className="mt-auto border-t border-slate-100 pt-4">{nav("settings", "⚙", "Settings")}<button className="flex w-full px-3 py-3 text-left text-sm text-slate-500">? Help & guide</button></div></aside>
    <section><header className="flex h-[76px] items-center justify-between border-b border-[#e7eaf1] bg-white px-5 md:px-10"><span className="text-sm text-slate-500">Workspace / <b className="text-[#172033]">{titles[view]}</b></span><div className="flex items-center gap-5 text-sm text-slate-500">Automation: <b className="text-amber-600">Not running</b><button onClick={() => supabase?.auth.signOut()} className="grid h-9 w-9 place-items-center rounded-full bg-[#dbe4ff] font-bold text-[#4353a4]">S</button></div></header>
    <main className="mx-auto max-w-[1180px] p-5 md:p-10">
      {view === "queue" && <><div className="mb-7 flex items-end justify-between"><div><p className="text-[11px] font-extrabold tracking-widest text-[#635bff]">CONTENT WORKSPACE</p><h1 className="my-2 text-3xl font-bold tracking-tight">Content queue</h1><p className="text-slate-500">Review, approve, and order your content.</p></div><button onClick={() => setView("generate")} className="rounded-lg bg-[#635bff] px-4 py-2.5 text-sm font-semibold text-white shadow-md">+ New generation</button></div><div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4"><div className="rounded-[14px] border bg-white p-4"><small className="text-slate-500">Ready to publish</small><div className="mt-2 text-2xl font-bold">{approvedCount}</div><span className="text-[11px] text-slate-500">approved posts</span></div><div className="rounded-[14px] border bg-white p-4"><small className="text-slate-500">Queue state</small><div className="mt-2 text-2xl font-bold">{loadState === "ready" ? "Ready" : "Loading"}</div></div></div>{loadState === "error" && <p className="rounded bg-red-50 p-3 text-sm text-red-700">Unable to load content.</p>}<section><div className="mb-3"><h2 className="text-lg font-bold">Review queue</h2><p className="text-sm text-slate-500">Drag approved posts to reorder them.</p><div className="mt-4 flex gap-2">{([["all", "All"], ["draft", "Draft"], ["approved", "Approved"], ["posted", "Posted"]] as const).map(([key, label]) => <button key={key} onClick={() => setQueueTab(key)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${queueTab === key ? "bg-indigo-600 text-white" : "border bg-white text-slate-600"}`}>{label}</button>)}</div></div>{visiblePosts.length === 0 && loadState === "ready" && <div className="rounded-xl border border-dashed bg-white p-10 text-center text-sm text-slate-500">No content yet. <button onClick={() => setView("generate")} className="font-semibold text-indigo-600">Generate your first posts</button></div>}<div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full min-w-[680px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="w-12 px-4 py-3"><input type="checkbox" checked={visiblePosts.length > 0 && visiblePosts.every((post) => selectedPosts.has(post.id))} onChange={(event) => visiblePosts.forEach((post) => togglePost(post.id, event.target.checked))} /></th><th className="px-4 py-3">Content</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead><tbody className="divide-y">{visiblePosts.map((post) => <tr key={post.id} draggable={post.status === "approved"} onDragStart={() => setDraggedPost(post.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => dropPost(post)} className="hover:bg-slate-50"><td className="px-4 py-3"><input type="checkbox" checked={selectedPosts.has(post.id)} onChange={(event) => togglePost(post.id, event.target.checked)} /></td><td className="max-w-[560px] whitespace-pre-wrap px-4 py-3 align-top text-slate-700">{post.text}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-bold">{post.status}</span></td><td className="whitespace-nowrap px-4 py-3 align-middle text-center"><div className="flex w-max items-center gap-2 mx-auto">{post.status !== "approved" && <button onClick={() => approve(post.id)} className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg bg-indigo-50 px-3 text-xs font-semibold text-indigo-700">Approve</button>}<button onClick={() => void deletePost(post)} className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700">Delete</button></div></td></tr>)}</tbody></table></div>{selectedPosts.size > 0 && <div className="mt-3 flex justify-end"><button onClick={() => void deleteSelectedPosts()} className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white">Delete selected ({selectedPosts.size})</button></div>}</section></>}
      {view === "generate" && <section className="max-w-3xl"><h1 className="mb-2 text-3xl font-bold">Generate content</h1><p className="mb-7 text-slate-500">Describe an idea and create multiple draft variations.</p><div className="rounded-[14px] border bg-white p-5"><textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Describe your content idea..." className="min-h-[180px] w-full rounded-lg border bg-[#fafbfe] p-3 outline-none focus:border-[#635bff]"/><div className="mt-3 flex justify-end gap-2"><button disabled={generationState === "loading"} onClick={() => void generateContent()} className="rounded-lg bg-[#635bff] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{generationState === "loading" ? "Generating..." : "Generate content"}</button></div>{generationError && <p className="mt-3 rounded bg-red-50 p-2 text-sm text-red-700">{generationError}</p>}</div>{generated.length > 0 && <div className="mt-6"><div className="mb-3 flex items-center justify-between"><b>Generated results</b><div className="flex gap-2"><button onClick={() => void pushGenerated([...selectedGenerated])} disabled={!selectedGenerated.size} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">Push selected to queue</button><button onClick={() => void pushGenerated(generated.map((item) => item.id))} className="rounded-lg border bg-white px-3 py-2 text-sm">Push all</button></div></div><div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full min-w-[700px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="w-12 px-4 py-3"><input type="checkbox" checked={generated.length > 0 && generated.every((item) => selectedGenerated.has(item.id))} onChange={(event) => { const next = new Set(selectedGenerated); generated.forEach((item) => event.target.checked ? next.add(item.id) : next.delete(item.id)); setSelectedGenerated(next); }} /></th><th className="px-4 py-3">Content</th><th className="px-4 py-3">Actions</th></tr></thead><tbody className="divide-y">{generated.map((item, index) => <tr key={item.id} className="align-top hover:bg-slate-50"><td className="px-4 py-3"><input type="checkbox" checked={selectedGenerated.has(item.id)} onChange={(event) => setSelectedGenerated((current) => { const next = new Set(current); event.target.checked ? next.add(item.id) : next.delete(item.id); return next; })} /></td><td className="whitespace-pre-wrap px-4 py-3 text-slate-700"><span className="mr-2 text-xs font-bold text-indigo-600">DRAFT {index + 1}</span>{item.content}</td><td className="whitespace-nowrap px-4 py-3 align-middle text-center"><div className="flex w-max items-center gap-2 mx-auto"><button onClick={() => deleteGenerated(item.id)} className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700">Delete</button><button onClick={() => void pushGenerated([item.id])} className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white">Push to queue</button></div></td></tr>)}</tbody></table></div></div>}</section>}
      {view === "automation" && <section><h1 className="mb-2 text-3xl font-bold">Automation</h1><p className="mb-7 text-slate-500">Monitor scheduler checks and publication runs.</p><AutomationMonitor runs={[] as AutomationRun[]} actions={{ onRetry: () => undefined, onCancel: () => undefined, onManualAction: () => undefined }} /></section>}
      {view === "facebook" && <section className="max-w-3xl"><h1 className="mb-2 text-3xl font-bold">Facebook Page</h1><p className="mb-7 text-slate-500">Connect and validate the Page used for publishing.</p><div className="rounded-[14px] border bg-white p-6"><p className="font-semibold">No Facebook Page connected</p><p className="mt-2 text-sm text-slate-500">Real browser login and Page detection are not enabled in this phase.</p></div></section>}
      {view === "settings" && <section><h1 className="mb-2 text-3xl font-bold">Settings</h1><p className="mb-7 text-slate-500">Configure providers and automation preferences.</p><SettingsPanel settings={settingsAdapter} /></section>}
    </main></section></div>;
}
export default App;
