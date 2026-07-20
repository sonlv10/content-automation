import { FormEvent, useState } from "react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";

export function AuthPanel() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setMessage("");
    const result = mode === "login"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (result.error) setMessage(result.error.message);
    else setMessage(mode === "signup" ? "Đăng ký thành công. Kiểm tra email để xác minh tài khoản." : "Đăng nhập thành công.");
  }

  if (!isSupabaseConfigured) return <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Supabase chưa được cấu hình. Tạo <code>.env.local</code> với <code>VITE_SUPABASE_URL</code> và <code>VITE_SUPABASE_ANON_KEY</code> để bật đăng nhập.</div>;

  return <form onSubmit={submit} className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <h2 className="text-xl font-bold">{mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</h2>
    <p className="mt-1 text-sm text-slate-500">ContentPilot workspace</p>
    <label className="mt-5 block text-sm font-medium">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 p-2.5" /></label>
    <label className="mt-4 block text-sm font-medium">Mật khẩu<input required minLength={6} type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 p-2.5" /></label>
    <button disabled={busy} className="mt-5 w-full rounded-lg bg-indigo-600 py-2.5 font-semibold text-white disabled:opacity-50">{busy ? "Đang xử lý..." : mode === "login" ? "Đăng nhập" : "Đăng ký"}</button>
    {message && <p className="mt-3 text-sm text-slate-600">{message}</p>}
    <button type="button" onClick={() => setMode(mode === "login" ? "signup" : "login")} className="mt-4 text-sm text-indigo-600">{mode === "login" ? "Chưa có tài khoản? Đăng ký" : "Đã có tài khoản? Đăng nhập"}</button>
  </form>;
}
