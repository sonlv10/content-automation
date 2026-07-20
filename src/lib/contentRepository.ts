import type { SupabaseClient } from "@supabase/supabase-js";
import type { ContentStatus } from "../features/content/domain/stateMachine";

export type ContentRecord = {
  id: string;
  generationId: string;
  userId: string;
  originalContent: string;
  currentContent: string;
  hashtags: string[];
  status: ContentStatus;
  queueOrder: number | null;
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string | null;
};

export type GenerationRecord = { id: string; userId: string; prompt: string; model: string; requestedCount: number; createdAt?: string };
export type NewContent = Omit<ContentRecord, "id" | "createdAt" | "updatedAt">;
export type NewGeneration = Omit<GenerationRecord, "id" | "createdAt">;

export interface ContentRepository {
  loadContent(): Promise<ContentRecord[]>;
  getContent(id: string): Promise<ContentRecord | null>;
  createGeneration(input: NewGeneration): Promise<GenerationRecord>;
  createContent(input: NewContent): Promise<ContentRecord>;
  updateContent(id: string, patch: Partial<Pick<ContentRecord, "currentContent" | "hashtags" | "status" | "queueOrder" | "publishedAt">>): Promise<ContentRecord>;
  deleteContent(id: string): Promise<void>;
  saveQueueOrder(items: Array<Pick<ContentRecord, "id" | "queueOrder">>): Promise<void>;
  reorderQueue(items: ContentRecord[], activeId: string, overId: string): Promise<ContentRecord[]>;
}

const toContent = (row: any): ContentRecord => ({ id: row.id, generationId: row.generation_id, userId: row.user_id, originalContent: row.original_content, currentContent: row.current_content, hashtags: row.hashtags ?? [], status: row.status, queueOrder: row.queue_order, createdAt: row.created_at, updatedAt: row.updated_at, publishedAt: row.published_at });
const toGeneration = (row: any): GenerationRecord => ({ id: row.id, userId: row.user_id, prompt: row.prompt, model: row.model, requestedCount: row.requested_count, createdAt: row.created_at });
const fail = (error: unknown): never => { throw error instanceof Error ? error : new Error(String(error)); };

export function createSupabaseContentRepository(client: SupabaseClient): ContentRepository {
  return {
    async loadContent() { const { data, error } = await client.from("content_items").select("*").order("queue_order", { ascending: true, nullsFirst: false }); if (error) return fail(error); return (data ?? []).map(toContent); },
    async getContent(id) { const { data, error } = await client.from("content_items").select("*").eq("id", id).maybeSingle(); if (error) return fail(error); return data ? toContent(data) : null; },
    async createGeneration(input) { const { data, error } = await client.from("generations").insert({ user_id: input.userId, prompt: input.prompt, model: input.model, requested_count: input.requestedCount }).select().single(); if (error || !data) return fail(error ?? new Error("Generation was not returned")); return toGeneration(data); },
    async createContent(input) { const { data, error } = await client.from("content_items").insert({ generation_id: input.generationId, user_id: input.userId, original_content: input.originalContent, current_content: input.currentContent, hashtags: input.hashtags, status: input.status, queue_order: input.queueOrder, published_at: input.publishedAt }).select().single(); if (error || !data) return fail(error ?? new Error("Content was not returned")); return toContent(data); },
    async updateContent(id, patch) { const row: any = {}; if (patch.currentContent !== undefined) row.current_content = patch.currentContent; if (patch.hashtags !== undefined) row.hashtags = patch.hashtags; if (patch.status !== undefined) row.status = patch.status; if (patch.queueOrder !== undefined) row.queue_order = patch.queueOrder; if (patch.publishedAt !== undefined) row.published_at = patch.publishedAt; const { data, error } = await client.from("content_items").update(row).eq("id", id).select().single(); if (error || !data) return fail(error ?? new Error("Content was not returned")); return toContent(data); },
    async deleteContent(id) { const { error } = await client.from("content_items").delete().eq("id", id); if (error) fail(error); },
    async saveQueueOrder(items) { for (const item of items) { const { error } = await client.from("content_items").update({ queue_order: item.queueOrder }).eq("id", item.id); if (error) fail(error); } },
    async reorderQueue(items, activeId, overId) { const ordered = reorder(items, activeId, overId); await this.saveQueueOrder(ordered.filter((x) => x.status === "approved").map(({ id, queueOrder }) => ({ id, queueOrder }))); return ordered; },
  };
}

function reorder(items: ContentRecord[], activeId: string, overId: string): ContentRecord[] { const approved = items.filter((x) => x.status === "approved" && x.queueOrder !== null).sort((a,b) => a.queueOrder! - b.queueOrder!); const from = approved.findIndex(x => x.id === activeId), to = approved.findIndex(x => x.id === overId); if (from < 0 || to < 0 || from === to) return items; const [moved] = approved.splice(from, 1); approved.splice(to, 0, moved); const orders = new Map(approved.map((x,i) => [x.id, i + 1])); return items.map(x => orders.has(x.id) ? {...x, queueOrder: orders.get(x.id)!} : x); }

export function createFakeContentRepository(seed: ContentRecord[] = [], generations: GenerationRecord[] = []): ContentRepository {
  const contents = [...seed], gens = [...generations];
  return { async loadContent(){ return contents.map(x=>({...x})); }, async getContent(id){ return contents.find(x=>x.id===id) ?? null; }, async createGeneration(i){ const x={...i,id:crypto.randomUUID()}; gens.push(x); return x; }, async createContent(i){ const x={...i,id:crypto.randomUUID()}; contents.push(x); return x; }, async updateContent(id,p){ const x=contents.find(x=>x.id===id); if(!x) throw new Error("Content not found"); Object.assign(x,p); return {...x}; }, async deleteContent(id){ const i=contents.findIndex(x=>x.id===id); if(i>=0) contents.splice(i,1); }, async saveQueueOrder(items){ items.forEach(i=>{const x=contents.find(x=>x.id===i.id); if(x)x.queueOrder=i.queueOrder;}); }, async reorderQueue(items,a,o){const x=reorder(items,a,o); await this.saveQueueOrder(x.map(({id,queueOrder})=>({id,queueOrder}))); return x;} };
}
