import { useState } from "react";
import type { ContentStatus } from "./domain/stateMachine";

export type EditableContent = { id: string | number; originalContent: string; currentContent: string; status: ContentStatus; tags?: string[] };
export type ContentEditorActions = { onSave: (content: EditableContent) => void; onApprove: () => void; onReject: () => void; onDelete: () => void };

export function ContentEditor({ content, actions }: { content: EditableContent; actions: ContentEditorActions }) {
  const [value, setValue] = useState(content.currentContent);
  const dirty = value !== content.currentContent;
  const readOnly = content.status === "published";
  return <article aria-label="Content editor" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Review content</h2><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium">{content.status}</span></div>
    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">Original (read-only)<textarea aria-label="Original content" value={content.originalContent} readOnly className="mt-2 min-h-20 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm" /></label>
    <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-400">Current content<textarea aria-label="Current content" value={value} onChange={(e) => setValue(e.target.value)} readOnly={readOnly} className="mt-2 min-h-28 w-full rounded-lg border border-slate-200 p-3 text-sm" /></label>
    <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => actions.onSave({ ...content, currentContent: value })} disabled={!dirty || readOnly} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Save</button><button onClick={actions.onApprove} disabled={readOnly || content.status === "approved"} className="rounded-lg bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 disabled:opacity-40">Approve</button><button onClick={actions.onReject} disabled={readOnly} className="rounded-lg bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-700 disabled:opacity-40">Reject</button><button onClick={actions.onDelete} className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700">Delete</button></div>
  </article>;
}
