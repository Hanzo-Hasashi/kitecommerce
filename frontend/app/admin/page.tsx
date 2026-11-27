"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, PageTitle, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { money, titleCase } from "@/lib/format";

type D = Record<string, string | number>;
const MONEY = new Set(["total_sales", "estimated_profit_open", "realized_profit"]);
const LINKS: Record<string, string> = { pending_orders: "/admin/orders", pending_product_approvals: "/admin/products", suppliers_awaiting_verification: "/admin/suppliers", offers_requiring_reverification: "/admin/suppliers" };

export default function Dashboard() {
  const [d, setD] = useState<D | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<D>("/admin/dashboard").then(setD).catch((e) => setErr(e.message)); }, []);
  return (
    <>
      <PageTitle title="Dashboard" sub="Live figures from the database. Nothing here is sample data." />
      {err && <Alert>{err}</Alert>}
      {!d && !err && <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>}
      {d && <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {Object.entries(d).map(([k, v]) => {
          const inner = <><p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{titleCase(k)}</p><p className="mt-2 text-2xl font-extrabold">{MONEY.has(k) ? money(v) : v}</p></>;
          return LINKS[k] ? <Link key={k} href={LINKS[k]} className="card p-5 hover:border-kite-500">{inner}</Link> : <div key={k} className="card p-5">{inner}</div>;
        })}
      </div>}
      <p className="mt-4 text-xs text-ink-faint">Total sales and realized profit count completed orders only. Estimated profit covers open orders.</p>
    </>
  );
}
