"use client";
import { useState } from "react";
import { Alert, Field } from "@/components/ui";
import { api } from "@/lib/api";

export default function Forgot() {
  const [email, setEmail] = useState(""); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  return (
    <div className="container-page max-w-md py-12">
      <form className="card space-y-4 p-6" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { const r = await api<{ detail: string }>("/auth/forgot-password", { body: { email }, auth: false }); setMsg(r.detail); } catch (err) { setMsg((err as Error).message); } setBusy(false); }}>
        <h1 className="text-xl font-bold">Reset your password</h1>
        <Field label="Email"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <button className="btn-primary w-full" disabled={busy}>Send reset link</button>
        {msg && <Alert kind="info">{msg}</Alert>}
      </form>
    </div>
  );
}
