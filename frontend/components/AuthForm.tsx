"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState } from "react";
import { useAuth } from "@/lib/auth";
import type { User } from "@/lib/api";
import { Logo } from "./Logo";
import { Alert, Field } from "./ui";
import { GoogleSignInButton } from "./GoogleSignInButton";

function Form({ mode }: { mode: "login" | "register" }) {
  const { login, register, googleSignIn } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [v, setV] = useState({ full_name: "", email: "", phone: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";

  const finishSignIn = useCallback((user: User) => {
    router.push(next ? safeNext : user.role !== "customer" ? "/admin" : "/account");
  }, [next, router, safeNext]);

  const signInWithGoogle = useCallback(async (credential: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      finishSignIn(await googleSignIn(credential));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }, [busy, finishSignIn, googleSignIn]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    setBusy(true); setError(null);
    try {
      const u = mode === "login" ? await login(v.email, v.password) : await register({ ...v, phone: v.phone || "" });
      finishSignIn(u);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return (
    <div className="container-page flex max-w-md flex-col py-12">
      <div className="mb-6 flex justify-center"><Logo size={40} /></div>
      <form onSubmit={submit} className="card space-y-4 p-6">
        <h1 className="text-xl font-bold">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        {error && <Alert>{error}</Alert>}
        <GoogleSignInButton mode={mode} busy={busy} onCredential={signInWithGoogle} />
        {mode === "register" && <Field label="Full name"><input className="input" required minLength={2} value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} autoComplete="name" /></Field>}
        <Field label="Email"><input className="input" type="email" required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="email" /></Field>
        {mode === "register" && <Field label="Phone (optional)"><input className="input" type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} autoComplete="tel" /></Field>}
        <Field label="Password" hint={mode === "register" ? "At least 10 characters" : undefined}><input className="input" type="password" required minLength={mode === "register" ? 10 : 1} value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} autoComplete={mode === "login" ? "current-password" : "new-password"} /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        {mode === "login" && <p className="text-center text-sm"><Link href="/forgot-password" className="text-kite-600">Forgot your password?</Link></p>}
        <p className="text-center text-sm text-ink-soft">{mode === "login" ? <>New here? <Link className="font-semibold text-kite-600" href="/register">Create an account</Link></> : <>Already registered? <Link className="font-semibold text-kite-600" href="/login">Sign in</Link></>}</p>
      </form>
    </div>
  );
}
export function AuthForm({ mode }: { mode: "login" | "register" }) { return <Suspense><Form mode={mode} /></Suspense>; }
