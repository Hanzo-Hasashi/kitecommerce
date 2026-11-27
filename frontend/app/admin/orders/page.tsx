"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Empty, PageTitle, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { money } from "@/lib/format";

type O = { id: number; reference: string; status: string; payment_status: string; total: string; estimated_profit: string; customer: { name: string; email: string } };
const STATUSES = ["", "placed", "confirmed", "supplier_verification", "reserved", "procurement", "ready_for_dispatch", "dispatched", "delivered", "completed", "cancelled"];

export default function Orders() {
  const [rows, setRows] = useState<O[] | null>(null); const [status, setStatus] = useState(""); const [q, setQ] = useState(""); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { const p = new URLSearchParams(); if (status) p.set("status", status); if (q) p.set("q", q); api<O[]>(`/admin/orders?${p}`).then(setRows).catch((e) => setErr(e.message)); }, [status, q]);
  return (
    <>
      <PageTitle title="Orders" />
      <div className="mb-4 flex flex-wrap gap-3"><input className="input max-w-xs" placeholder="Search reference or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search orders" />
        <select className="input w-52" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">{STATUSES.map((s) => <option key={s} value={s}>{s ? s.replace(/_/g, " ") : "All statuses"}</option>)}</select></div>
      {err && <Alert>{err}</Alert>}
      {rows && rows.length === 0 ? <Empty title="No orders found" /> : rows && (
        <div className="card overflow-x-auto"><table className="w-full"><thead className="border-b border-line"><tr><th className="th">Reference</th><th className="th">Customer</th><th className="th">Status</th><th className="th">Payment</th><th className="th text-right">Total</th><th className="th text-right">Est. profit</th></tr></thead>
          <tbody className="divide-y divide-line">{rows.map((o) => <tr key={o.id} className="hover:bg-surface"><td className="td"><Link className="font-semibold text-kite-600" href={`/admin/orders/${o.id}`}>{o.reference}</Link></td><td className="td">{o.customer.name}<span className="block text-xs text-ink-soft">{o.customer.email}</span></td><td className="td"><StatusBadge status={o.status} /></td><td className="td"><StatusBadge status={o.payment_status} /></td><td className="td text-right">{money(o.total)}</td><td className="td text-right">{money(o.estimated_profit)}</td></tr>)}</tbody></table></div>
      )}
    </>
  );
}
