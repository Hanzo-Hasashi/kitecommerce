"use client";
import { useCallback, useEffect, useState } from "react";
import { Alert, Field, PageTitle, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { money, titleCase } from "@/lib/format";

type O = { id: number; reference: string; status: string; payment_status: string; total: string; estimated_profit: string; realized_profit: string | null; actual_acquisition_cost: string | null; actual_expenses: string | null; assigned_offer_id: number | null; variant_ids: number[]; customer: { name: string; email: string; phone: string }; items: { name: string; quantity: number; line_total: string }[]; payments: { id: number; status: string; amount: string; reference: string }[]; history: { from: string | null; to: string; note: string; at: string }[] };
type Row = { offer_id: number; supplier_name: string; supplier_location: string; acquisition_cost: string; freshness: string; eligible: boolean; recommended: boolean; reasons: string[] };
const NEXT: Record<string, string[]> = { placed: ["confirmed"], confirmed: ["supplier_verification"], supplier_verification: ["reserved"], reserved: ["procurement"], procurement: ["ready_for_dispatch"], ready_for_dispatch: ["dispatched"], dispatched: ["delivered"] };

export default function OrderAdmin({ params }: { params: { id: string } }) {
  const { can } = useAuth();
  const [o, setO] = useState<O | null>(null); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [rows, setRows] = useState<Row[]>([]); const [exp, setExp] = useState({ description: "", amount: "" }); const [acq, setAcq] = useState(""); const [refund, setRefund] = useState({ amount: "", reason: "" });
  const load = useCallback(() => api<O>(`/admin/orders/${params.id}`).then(setO).catch((e) => setMsg({ ok: false, t: e.message })), [params.id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (o && o.status === "supplier_verification" && can("suppliers.read")) { Promise.all(o.variant_ids.map((v) => api<{ rows: Row[] }>(`/admin/variants/${v}/comparison`).catch(() => ({ rows: [] })))).then((r) => setRows(r.flatMap((x) => x.rows))); } }, [o, can]);

  async function act(fn: () => Promise<unknown>, ok = "Done") { try { await fn(); setMsg({ ok: true, t: ok }); await load(); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } }
  if (!o) return <p className="text-sm text-ink-soft">Loading…</p>;
  const manage = can("orders.manage"), verify = can("payments.verify");
  const paid = o.payments.find((p) => ["paid", "partially_refunded"].includes(p.status));
  return (
    <>
      <PageTitle title={`Order ${o.reference}`} sub={`${o.customer.name} · ${o.customer.email} · ${o.customer.phone}`} right={<div className="flex gap-2"><StatusBadge status={o.status} /><StatusBadge status={o.payment_status} /></div>} />
      {msg && <div className="mb-4"><Alert kind={msg.ok ? "success" : "error"}>{msg.t}</Alert></div>}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-2 p-5"><h2 className="font-bold">Items and profit</h2>
          {o.items.map((i, k) => <div key={k} className="flex justify-between text-sm"><span>{i.quantity} × {i.name}</span><span>{money(i.line_total)}</span></div>)}
          <div className="flex justify-between border-t border-line pt-2 font-bold"><span>Total</span><span>{money(o.total)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-ink-soft">Estimated profit</span><span>{money(o.estimated_profit)}</span></div>
          {o.realized_profit !== null && <><div className="flex justify-between text-sm"><span className="text-ink-soft">Actual acquisition cost</span><span>{money(o.actual_acquisition_cost)}</span></div><div className="flex justify-between text-sm"><span className="text-ink-soft">Actual expenses</span><span>{money(o.actual_expenses)}</span></div><div className="flex justify-between font-bold text-emerald-700"><span>Realized profit</span><span>{money(o.realized_profit)}</span></div></>}
        </section>
        <section className="card space-y-3 p-5"><h2 className="font-bold">Payments</h2>
          {o.payments.length === 0 && <p className="text-sm text-ink-soft">No payment reference submitted yet.</p>}
          {o.payments.map((p) => <div key={p.id} className="rounded-xl bg-surface p-3 text-sm"><div className="flex justify-between"><span>Ref: <strong>{p.reference}</strong></span><StatusBadge status={p.status} /></div><p className="text-xs text-ink-soft">Confirm the money has actually arrived in the account before approving. A screenshot alone is not proof.</p>
            {verify && p.status === "awaiting_verification" && <div className="mt-2 flex gap-2"><button className="btn-primary btn-sm" onClick={() => act(() => api(`/admin/payments/${p.id}/review`, { body: { approve: true } }), "Payment verified")}>Verified, money received</button><button className="btn-danger btn-sm" onClick={() => act(() => api(`/admin/payments/${p.id}/review`, { body: { approve: false } }), "Payment rejected")}>Reject</button></div>}</div>)}
          {verify && paid && <div className="space-y-2 border-t border-line pt-3"><p className="label">Refund</p><div className="flex gap-2"><input className="input" placeholder="Amount" value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /><input className="input" placeholder="Reason" value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} /><button className="btn-secondary btn-sm" onClick={() => act(() => api(`/admin/payments/${paid.id}/refund`, { body: refund }), "Refund recorded")}>Refund</button></div></div>}
        </section>
        {manage && o.status !== "completed" && o.status !== "cancelled" && (
          <section className="card space-y-3 p-5"><h2 className="font-bold">Progress order</h2>
            <div className="flex flex-wrap gap-2">{(NEXT[o.status] || []).map((s) => <button key={s} className="btn-primary btn-sm" onClick={() => act(() => api(`/admin/orders/${o.id}/status`, { body: { to_status: s } }), `Moved to ${titleCase(s)}`)}>Move to {titleCase(s)}</button>)}
              {o.status === "delivered" && <span className="flex items-center gap-2"><input className="input w-44" placeholder="Actual acquisition cost" value={acq} onChange={(e) => setAcq(e.target.value)} /><button className="btn-primary btn-sm" onClick={() => act(() => api(`/admin/orders/${o.id}/complete`, { body: { actual_acquisition_cost: acq } }), "Order completed")}>Complete</button></span>}
              {o.status !== "dispatched" && o.status !== "delivered" && <button className="btn-danger btn-sm" onClick={() => confirm("Cancel this order?") && act(() => api(`/admin/orders/${o.id}/status`, { body: { to_status: "cancelled", note: "Cancelled by staff" } }), "Order cancelled")}>Cancel order</button>}</div>
            {o.status === "supplier_verification" && (<div><p className="label">Assign supplier offer (re-verify with the supplier first)</p>{rows.length === 0 ? <p className="text-sm text-ink-soft">No offers recorded for these items.</p> : <ul className="space-y-2">{rows.map((r) => <li key={r.offer_id} className="flex items-center justify-between gap-2 rounded-xl bg-surface p-3 text-sm"><span><strong>{r.supplier_name}</strong> ({r.supplier_location}) · cost {money(r.acquisition_cost)} · {titleCase(r.freshness)}{r.recommended && <span className="badge ml-2 bg-kite-50 text-kite-700">Lowest cost</span>}{!r.eligible && <span className="block text-xs text-red-700">{r.reasons.join(", ")}</span>}</span><button className="btn-secondary btn-sm" disabled={!r.eligible} onClick={() => act(() => api(`/admin/orders/${o.id}/assign-offer`, { body: { offer_id: r.offer_id } }), "Supplier assigned")}>Assign</button></li>)}</ul>}</div>)}
            {o.assigned_offer_id && <p className="text-xs text-ink-soft">Assigned offer #{o.assigned_offer_id}</p>}
            <div><p className="label">Record expense</p><div className="flex gap-2"><input className="input" placeholder="Description" value={exp.description} onChange={(e) => setExp({ ...exp, description: e.target.value })} /><input className="input w-32" placeholder="Amount" value={exp.amount} onChange={(e) => setExp({ ...exp, amount: e.target.value })} /><button className="btn-secondary btn-sm" onClick={() => act(() => api(`/admin/orders/${o.id}/expenses`, { body: exp }), "Expense recorded").then(() => setExp({ description: "", amount: "" }))}>Add</button></div></div>
          </section>)}
        <section className="card p-5"><h2 className="mb-3 font-bold">History</h2><ol className="space-y-2 text-sm">{o.history.map((h, i) => <li key={i} className="flex justify-between"><span>{titleCase(h.to)}{h.note && <span className="text-ink-soft"> · {h.note}</span>}</span><span className="text-xs text-ink-faint">{new Date(h.at).toLocaleString()}</span></li>)}</ol></section>
      </div>
    </>
  );
}
