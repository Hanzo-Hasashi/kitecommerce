"use client";
import { useEffect, useState } from "react";
import { Alert, Field, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SITE } from "@/lib/site";

export default function Support() {
  const { user } = useAuth();
  const [f, setF] = useState({ email: "", subject: "", message: "", order_reference: "" });
  const [res, setRes] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const subject = new URLSearchParams(window.location.search).get("subject");
    if (subject) setF((current) => ({ ...current, subject }));
  }, []);
  return (
    <div className="container-page max-w-2xl py-8">
      <PageTitle title="Contact support" sub={`Email ${SITE.supportEmail}${SITE.supportPhone ? ` or call ${SITE.supportPhone}` : ""}, or send us a request below.`} />
      <form className="card space-y-4 p-5" onSubmit={async (e) => {
        e.preventDefault(); if (busy) return; setBusy(true);
        try { const r = await api<{ reference: string }>("/support/tickets", { body: { ...f, email: f.email || user?.email, order_reference: f.order_reference || null } }); setRes({ ok: true, t: `Request received. Your ticket reference is ${r.reference}.` }); setF({ email: "", subject: "", message: "", order_reference: "" }); }
        catch (err) { setRes({ ok: false, t: (err as Error).message }); }
        setBusy(false);
      }}>
        {!user && <Field label="Your email"><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>}
        <Field label="Order reference (optional)"><input className="input" value={f.order_reference} onChange={(e) => setF({ ...f, order_reference: e.target.value })} placeholder="KC-XXXXXXXX" /></Field>
        <Field label="Subject"><input className="input" required minLength={3} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
        <Field label="Message"><textarea className="input" rows={5} required minLength={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field>
        <button className="btn-primary" disabled={busy}>Send request</button>
        {res && <Alert kind={res.ok ? "success" : "error"}>{res.t}</Alert>}
      </form>
    </div>
  );
}
