"use client";
import { useCallback, useEffect, useState } from "react";
import { Alert, Field, PageTitle, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { money } from "@/lib/format";

type S = { id: number; name: string; verification_status: string; location: string; province: string; phone: string | null; email: string | null; reliability_score: string; reliability_notes: string; internal_notes: string };
type Offer = { id: number; variant_id: number; supplier_price: string; availability: string; verified_at: string; transport_cost: string; delivery_charge: string; transaction_cost: string; other_expenses: string; freshness: string };
type PV = { id: number; name: string; brand: string; variants: { id: number; sku: string }[] };
type H = { from: string; to: string; notes: string; at: string };
const NEXT: Record<string, string[]> = { unverified: ["pending"], pending: ["verified", "rejected"], verified: ["suspended"], suspended: ["verified", "rejected"], rejected: ["pending"] };

export default function SupplierAdmin({ params }: { params: { id: string } }) {
  const { can } = useAuth();
  const [s, setS] = useState<S | null>(null); const [offers, setOffers] = useState<Offer[]>([]); const [hist, setHist] = useState<H[]>([]); const [prods, setProds] = useState<PV[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [notes, setNotes] = useState("");
  const [o, setO] = useState({ variant_id: "", supplier_price: "", availability: "in_stock", transport_cost: "0", delivery_charge: "0", transaction_cost: "0", other_expenses: "0", expected_lead_days: "" });
  const load = useCallback(async () => {
    const all = await api<S[]>("/admin/suppliers"); setS(all.find((x) => String(x.id) === params.id) ?? null);
    api<Offer[]>(`/admin/suppliers/${params.id}/offers`).then(setOffers); api<H[]>(`/admin/suppliers/${params.id}/history`).then(setHist);
    api<PV[]>("/admin/products").then(setProds).catch(() => {});
  }, [params.id]);
  useEffect(() => { load(); }, [load]);
  async function act(fn: () => Promise<unknown>, ok: string) { try { await fn(); setMsg({ ok: true, t: ok }); await load(); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } }
  if (!s) return <p className="text-sm text-ink-soft">Loading…</p>;
  const set = (k: string, v: string) => setO((p) => ({ ...p, [k]: v }));
  return (
    <>
      <PageTitle title={s.name} sub={`${s.location}, ${s.province} · ${s.phone ?? "no phone"} · ${s.email ?? "no email"}`} right={<StatusBadge status={s.verification_status} />} />
      {msg && <div className="mb-4"><Alert kind={msg.ok ? "success" : "error"}>{msg.t}</Alert></div>}
      <section className="card mb-5 p-5"><h2 className="font-bold">Verification</h2>
        <p className="mt-1 text-xs text-ink-soft">Only mark a supplier verified after you have confirmed who they are and checked their stock and prices yourself.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2"><input className="input max-w-xs" placeholder="Notes (what did you check?)" value={notes} onChange={(e) => setNotes(e.target.value)} />
          {(NEXT[s.verification_status] || []).filter((t) => t === "pending" || can("suppliers.verify")).map((t) => <button key={t} className={t === "verified" ? "btn-primary btn-sm" : "btn-secondary btn-sm"} onClick={() => act(() => api(`/admin/suppliers/${s.id}/verification`, { body: { to_status: t, notes } }), `Marked ${t}`)}>Mark {t}</button>)}</div>
        <ol className="mt-4 space-y-1 text-xs text-ink-soft">{hist.map((h, i) => <li key={i}>{new Date(h.at).toLocaleString()}: {h.from} → {h.to} {h.notes && `(${h.notes})`}</li>)}</ol></section>
      <section className="card mb-5 overflow-x-auto"><h2 className="p-5 pb-2 font-bold">Offers</h2><table className="w-full"><thead className="border-b border-line"><tr><th className="th">Variant</th><th className="th text-right">Price</th><th className="th text-right">Extra costs</th><th className="th">Availability</th><th className="th">Freshness</th></tr></thead>
        <tbody className="divide-y divide-line">{offers.map((x) => <tr key={x.id}><td className="td">#{x.variant_id}</td><td className="td text-right">{money(x.supplier_price)}</td><td className="td text-right">{money(Number(x.transport_cost) + Number(x.delivery_charge) + Number(x.transaction_cost) + Number(x.other_expenses))}</td><td className="td">{x.availability.replace(/_/g, " ")}</td><td className="td"><StatusBadge status={x.freshness} /><span className="block text-xs text-ink-faint">verified {new Date(x.verified_at).toLocaleDateString()}</span></td></tr>)}{offers.length === 0 && <tr><td className="td text-ink-soft" colSpan={5}>No offers recorded.</td></tr>}</tbody></table></section>
      {can("suppliers.write") && (
        <form className="card grid gap-3 p-5 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); act(() => api(`/admin/suppliers/${s.id}/offers`, { body: { ...o, variant_id: Number(o.variant_id), expected_lead_days: o.expected_lead_days ? Number(o.expected_lead_days) : null } }), "Offer recorded (verified now)"); }}>
          <h2 className="font-bold sm:col-span-3">Record offer you have just confirmed with this supplier</h2>
          <div className="sm:col-span-3"><Field label="Variant"><select className="input" required value={o.variant_id} onChange={(e) => set("variant_id", e.target.value)}><option value="">Select…</option>{prods.flatMap((p) => p.variants.map((v) => <option key={v.id} value={v.id}>{p.brand} {p.name} · {v.sku}</option>))}</select></Field></div>
          <Field label="Supplier price (ZMW)"><input className="input" required inputMode="decimal" value={o.supplier_price} onChange={(e) => set("supplier_price", e.target.value)} /></Field>
          <Field label="Availability"><select className="input" value={o.availability} onChange={(e) => set("availability", e.target.value)}>{["in_stock", "limited", "out_of_stock", "unknown"].map((a) => <option key={a}>{a}</option>)}</select></Field>
          <Field label="Lead time (days)"><input className="input" type="number" min="0" value={o.expected_lead_days} onChange={(e) => set("expected_lead_days", e.target.value)} /></Field>
          <Field label="Transport"><input className="input" inputMode="decimal" value={o.transport_cost} onChange={(e) => set("transport_cost", e.target.value)} /></Field>
          <Field label="Delivery charge"><input className="input" inputMode="decimal" value={o.delivery_charge} onChange={(e) => set("delivery_charge", e.target.value)} /></Field>
          <Field label="Transaction cost"><input className="input" inputMode="decimal" value={o.transaction_cost} onChange={(e) => set("transaction_cost", e.target.value)} /></Field>
          <Field label="Other expenses"><input className="input" inputMode="decimal" value={o.other_expenses} onChange={(e) => set("other_expenses", e.target.value)} /></Field>
          <button className="btn-primary sm:col-span-3 sm:w-fit">Save offer</button>
        </form>)}
    </>
  );
}
