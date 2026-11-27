"use client";
import { useCallback, useEffect, useState } from "react";
import { Timeline } from "@/components/Timeline";
import { Alert, Skeleton, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { PAYMENT_LABELS, SITE } from "@/lib/site";

type Order = { reference: string; status: string; status_help: string; payment_status: string; payment_method: string; subtotal: string; delivery_fee: string; discount_total: string; total: string; items: { name: string; quantity: number; unit_price: string; line_total: string }[] };

export function OrderView({ reference, email, justPlaced = false }: { reference: string; email?: string; justPlaced?: boolean }) {
  const [o, setO] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ref, setRef] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const q = new URLSearchParams({ reference }); if (email) q.set("email", email);
    api<Order>(`/orders/track?${q}`).then(setO).catch((e) => setError(e.message));
  }, [reference, email]);
  useEffect(load, [load]);

  async function submitPayment() {
    if (busy) return;
    setBusy(true); setMsg(null);
    try { const r = await api<{ message: string }>(`/orders/${reference}/payment`, { body: { reference: ref, email: email || null } }); setMsg(r.message); setRef(""); load(); }
    catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }

  if (error) return <Alert>{error}</Alert>;
  if (!o) return <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;
  const needsPayment = ["pending", "rejected"].includes(o.payment_status) && o.status !== "cancelled";
  const instr = SITE.payment[o.payment_method];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        {justPlaced && <Alert kind="success">Your order was created. Your reference is <strong>{o.reference}</strong>. Keep it to track your order.</Alert>}
        <div className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Order {o.reference}</h2><div className="flex gap-2"><StatusBadge status={o.status} /><StatusBadge status={o.payment_status} /></div></div>
          <p className="mt-2 text-sm text-ink-soft">{o.status_help}</p>
        </div>
        {o.status !== "cancelled" && ["pending", "rejected", "awaiting_verification"].includes(o.payment_status) && (
          <div className="card space-y-3 p-5">
            <h2 className="font-bold">Payment: {PAYMENT_LABELS[o.payment_method]}</h2>
            <p className="text-sm text-ink-soft">Amount due: <strong>{money(o.total)}</strong>. {instr || `Our team will contact you on the phone number you gave with ${PAYMENT_LABELS[o.payment_method].toLowerCase()} details. You can also reach us at ${SITE.supportEmail}.`}</p>
            {o.payment_status === "awaiting_verification" && <Alert kind="info">We have your payment reference and are verifying it. Your order is confirmed only once verification is complete.</Alert>}
            {needsPayment && (<div className="flex flex-wrap gap-2"><input className="input max-w-xs flex-1" placeholder="Payment reference / transaction ID" value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Payment reference" /><button className="btn-primary" disabled={ref.trim().length < 4 || busy} onClick={submitPayment}>Submit reference</button></div>)}
            {o.payment_status === "rejected" && <Alert>Your last payment could not be verified. Submit a new reference or contact support.</Alert>}
            {msg && <Alert kind="info">{msg}</Alert>}
          </div>
        )}
        <div className="card p-5"><h2 className="mb-4 font-bold">Order progress</h2><Timeline status={o.status} />
          <p className="mt-4 text-xs text-ink-faint">Statuses are updated by our team as each step happens. We do not offer live GPS tracking.</p></div>
      </div>
      <aside className="card h-fit space-y-3 p-5">
        <h2 className="font-bold">Summary</h2>
        {o.items.map((i, k) => <div key={k} className="flex justify-between gap-3 text-sm"><span className="text-ink-soft">{i.quantity} × {i.name}</span><span>{money(i.line_total)}</span></div>)}
        <hr className="border-line" />
        <div className="flex justify-between text-sm"><span className="text-ink-soft">Subtotal</span><span>{money(o.subtotal)}</span></div>
        <div className="flex justify-between text-sm"><span className="text-ink-soft">Delivery</span><span>{money(o.delivery_fee)}</span></div>
        <div className="flex justify-between text-sm"><span className="text-ink-soft">Discounts</span><span>{money(o.discount_total)}</span></div>
        <div className="flex justify-between border-t border-line pt-3 font-extrabold"><span>Total</span><span>{money(o.total)}</span></div>
        <p className="text-xs text-ink-soft">Need help? <a className="font-semibold text-kite-600" href="/support">Contact support</a>.</p>
      </aside>
    </div>
  );
}
