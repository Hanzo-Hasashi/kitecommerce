"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Alert, Field } from "@/components/ui";
import { api } from "@/lib/api";

function Inner() {
  const token = useSearchParams().get("token") || "";
  const [pw, setPw] = useState(""); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  return (
    <form className="card space-y-4 p-6" onSubmit={async (e) => { e.preventDefault(); try { await api("/auth/reset-password", { body: { token, password: pw }, auth: false }); setMsg({ ok: true, t: "Password updated." }); } catch (err) { setMsg({ ok: false, t: (err as Error).message }); } }}>
      <h1 className="text-xl font-bold">Choose a new password</h1>
      <Field label="New password" hint="At least 10 characters"><input className="input" type="password" minLength={10} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
      <button className="btn-primary w-full">Update password</button>
      {msg && <Alert kind={msg.ok ? "success" : "error"}>{msg.t} {msg.ok && <Link href="/login" className="font-semibold underline">Sign in</Link>}</Alert>}
    </form>
  );
}
export default function Reset() { return <div className="container-page max-w-md py-12"><Suspense><Inner /></Suspense></div>; }
