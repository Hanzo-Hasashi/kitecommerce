"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Alert, Field, PageTitle, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type S = { id: number; name: string; location: string; province: string; supplier_type: string; verification_status: string; reliability_score: string };
type Stale = { offer_id: number; supplier: string; variant_id: number; freshness: string; verified_at: string; phone: string | null };

export default function Suppliers() {
  const { can } = useAuth();
  const [rows, setRows] = useState<S[]>([]); const [stale, setStale] = useState<Stale[]>([]); const [err, setErr] = useState<string | null>(null); const [filter, setFilter] = useState("");
  const [f, setF] = useState({ name: "", business_name: "", contact_person: "", phone: "", email: "", location: "", province: "", supplier_type: "local_shop", reliability_notes: "", payment_requirements: "", delivery_capabilities: "" });
  const load = useCallback(() => { api<S[]>(`/admin/suppliers${filter ? `?status=${filter}` : ""}`).then(setRows).catch((e) => setErr(e.message)); api<Stale[]>("/admin/offers/needs-reverification").then(setStale).catch(() => {}); }, [filter]);
  useEffect(() => { load(); }, [load]);
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
  return (
    <>
      <PageTitle title="Suppliers" sub="Only verified suppliers can be used to price or fulfil products." />
      {err && <Alert>{err}</Alert>}
      {stale.length > 0 && <div className="mb-4"><Alert kind="info"><strong>{stale.length} offer{stale.length > 1 ? "s" : ""} need re-verification:</strong> {stale.slice(0, 5).map((s) => `${s.supplier} (${s.freshness.replace(/_/g, " ")})`).join(", ")}</Alert></div>}
      <select className="input mb-3 w-52" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter"><option value="">All statuses</option>{["unverified", "pending", "verified", "suspended", "rejected"].map((s) => <option key={s}>{s}</option>)}</select>
      <div className="card mb-6 overflow-x-auto"><table className="w-full"><thead className="border-b border-line"><tr><th className="th">Supplier</th><th className="th">Location</th><th className="th">Type</th><th className="th">Status</th><th className="th">Reliability</th></tr></thead>
        <tbody className="divide-y divide-line">{rows.map((s) => <tr key={s.id}><td className="td"><Link className="font-semibold text-kite-600" href={`/admin/suppliers/${s.id}`}>{s.name}</Link></td><td className="td">{s.location}, {s.province}</td><td className="td">{s.supplier_type.replace(/_/g, " ")}</td><td className="td"><StatusBadge status={s.verification_status} /></td><td className="td">{s.reliability_score}/5</td></tr>)}{rows.length === 0 && <tr><td className="td text-ink-soft" colSpan={5}>No suppliers yet.</td></tr>}</tbody></table></div>
      {can("suppliers.write") && (
        <form className="card grid gap-3 p-5 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); try { await api("/admin/suppliers", { body: f }); setErr(null); load(); } catch (x) { setErr((x as Error).message); } }}>
          <h2 className="font-bold sm:col-span-2">Register supplier (starts unverified)</h2>
          <Field label="Name"><input className="input" required value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Business name"><input className="input" value={f.business_name} onChange={(e) => set("business_name", e.target.value)} /></Field>
          <Field label="Contact person"><input className="input" value={f.contact_person} onChange={(e) => set("contact_person", e.target.value)} /></Field>
          <Field label="Phone"><input className="input" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="Email"><input className="input" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
          <Field label="Type"><select className="input" value={f.supplier_type} onChange={(e) => set("supplier_type", e.target.value)}>{["local_shop", "online", "distributor", "wholesale", "other"].map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Location (town / shop)"><input className="input" required value={f.location} onChange={(e) => set("location", e.target.value)} /></Field>
          <Field label="Province"><input className="input" required value={f.province} onChange={(e) => set("province", e.target.value)} /></Field>
          <Field label="Payment requirements"><input className="input" value={f.payment_requirements} onChange={(e) => set("payment_requirements", e.target.value)} /></Field>
          <Field label="Delivery capabilities"><input className="input" value={f.delivery_capabilities} onChange={(e) => set("delivery_capabilities", e.target.value)} /></Field>
          <button className="btn-primary sm:col-span-2 sm:w-fit">Add supplier</button>
        </form>)}
    </>
  );
}
