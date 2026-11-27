"use client";
import { useEffect, useState } from "react";
import { Alert, PageTitle } from "@/components/ui";
import { api, download } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { money } from "@/lib/format";

type R = { from: string; to: string; orders_total: number; orders_completed: number; revenue: string; acquisition_cost: string; gross_profit: string; recorded_expenses: string; net_profit: string; expected_profit: string; realized_profit: string; average_order_value: string; unique_customers: number; orders_by_status: Record<string, number>; sales_by_date: Record<string, string>; sales_by_location: Record<string, string>; sales_by_category: Record<string, string>; sales_by_product: Record<string, { units: number; revenue: string }>; supplier_performance: Record<string, { orders: number; acquisition_cost: string }>; definitions: Record<string, string> };
type A = { id: number; actor_id: number | null; action: string; entity: string; at: string };

function Table({ title, rows }: { title: string; rows: [string, string][] }) {
  return <section className="card p-5"><h3 className="mb-2 font-bold">{title}</h3>{rows.length === 0 ? <p className="text-sm text-ink-soft">No data in this period.</p> : <dl className="divide-y divide-line text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between py-1.5"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}</section>;
}

export default function Reports() {
  const { can } = useAuth();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 864e5))); const [to, setTo] = useState(iso(new Date()));
  const [r, setR] = useState<R | null>(null); const [err, setErr] = useState<string | null>(null); const [logs, setLogs] = useState<A[]>([]);
  useEffect(() => { api<R>(`/admin/reports/summary?date_from=${from}&date_to=${to}`).then((x) => { setR(x); setErr(null); }).catch((e) => setErr(e.message)); }, [from, to]);
  useEffect(() => { if (can("audit.read")) api<A[]>("/admin/audit-logs?limit=50").then(setLogs).catch(() => {}); }, [can]);
  return (
    <>
      <PageTitle title="Reports" sub="Computed from completed orders. Revenue is not profit." right={<div className="flex flex-wrap gap-2"><input type="date" className="input w-40" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" /><input type="date" className="input w-40" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
        <button className="btn-secondary btn-sm" onClick={() => download(`/admin/reports/export.csv?kind=orders&date_from=${from}&date_to=${to}`, "orders.csv")}>Export orders CSV</button><button className="btn-secondary btn-sm" onClick={() => download(`/admin/reports/export.csv?kind=products&date_from=${from}&date_to=${to}`, "products.csv")}>Export products CSV</button></div>} />
      {err && <Alert>{err}</Alert>}
      {r && (<>
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">{([["Orders", String(r.orders_total)], ["Completed", String(r.orders_completed)], ["Revenue", money(r.revenue)], ["Acquisition cost", money(r.acquisition_cost)], ["Gross profit", money(r.gross_profit)], ["Net profit", money(r.net_profit)], ["Expected vs realized", `${money(r.expected_profit)} / ${money(r.realized_profit)}`], ["Average order value", money(r.average_order_value)]] as const).map(([k, v]) => <div key={k} className="card p-4"><p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{k}</p><p className="mt-1 text-lg font-extrabold">{v}</p></div>)}</div>
        <div className="grid gap-5 md:grid-cols-2">
          <Table title="Orders by status" rows={Object.entries(r.orders_by_status).map(([k, v]) => [k.replace(/_/g, " "), String(v)])} />
          <Table title="Sales by date" rows={Object.entries(r.sales_by_date).map(([k, v]) => [k, money(v)])} />
          <Table title="Sales by location" rows={Object.entries(r.sales_by_location).map(([k, v]) => [k, money(v)])} />
          <Table title="Sales by category" rows={Object.entries(r.sales_by_category).map(([k, v]) => [k, money(v)])} />
          <Table title="Sales by product" rows={Object.entries(r.sales_by_product).map(([k, v]) => [`${k} (${v.units})`, money(v.revenue)])} />
          <Table title="Supplier performance" rows={Object.entries(r.supplier_performance).map(([k, v]) => [`${k} (${v.orders} orders)`, money(v.acquisition_cost)])} />
        </div>
        <p className="mt-3 text-xs text-ink-faint">{Object.values(r.definitions).join(" · ")}</p></>)}
      {logs.length > 0 && <section className="card mt-6 overflow-x-auto"><h2 className="p-5 pb-2 font-bold">Audit log (latest 50)</h2><table className="w-full"><tbody className="divide-y divide-line">{logs.map((l) => <tr key={l.id}><td className="td text-xs text-ink-soft">{new Date(l.at).toLocaleString()}</td><td className="td">{l.action}</td><td className="td text-xs">{l.entity}</td><td className="td text-xs">user {l.actor_id ?? "-"}</td></tr>)}</tbody></table></section>}
    </>
  );
}
