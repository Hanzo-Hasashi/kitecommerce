"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Empty, PageTitle, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { money } from "@/lib/format";

type O = { reference: string; status: string; payment_status: string; total: string; items: { name: string; quantity: number }[] };
type Addr = { id: number; label: string; line1: string; town: string; province: string };
type Saved = { id: number; slug: string; name: string; brand: string };
type Ticket = { reference: string; subject: string; status: string };

export default function Account() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [orders, setOrders] = useState<O[] | null>(null);
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [a, setA] = useState({ label: "Home", line1: "", town: "", province: "" });
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { if (!loading && !user) router.replace("/login?next=/account"); }, [loading, user, router]);
  useEffect(() => {
    if (!user) return;
    api<O[]>("/me/orders").then(setOrders).catch(() => setOrders([]));
    api<Addr[]>("/me/addresses").then(setAddrs).catch(() => {});
    api<Saved[]>("/me/saved").then(setSaved).catch(() => {});
    api<Ticket[]>("/me/tickets").then(setTickets).catch(() => {});
  }, [user]);
  if (!user) return null;

  const active = (orders ?? []).filter((o) => !["completed", "cancelled"].includes(o.status));
  const done = (orders ?? []).filter((o) => ["completed", "cancelled"].includes(o.status));
  return (
    <div className="container-page space-y-8 py-8">
      <PageTitle title={`Welcome, ${user.full_name.split(" ")[0]}`} sub={user.email} />
      {!user.email_verified && <Alert kind="info">Your email is not verified yet. <button className="font-semibold underline" onClick={async () => { await api("/auth/send-verification", { method: "POST" }); setMsg("Verification email requested. If email delivery is not configured yet, our team can verify you manually."); }}>Send verification email</button></Alert>}
      {msg && <Alert kind="info">{msg}</Alert>}

      <section><h2 className="mb-3 font-bold">Active orders</h2>
        {active.length === 0 ? <Empty title="No active orders" action={<Link className="btn-primary btn-sm" href="/products">Browse products</Link>} /> :
          <div className="space-y-3">{active.map((o) => <OrderRow key={o.reference} o={o} />)}</div>}</section>
      <section><h2 className="mb-3 font-bold">Order history</h2>
        {done.length === 0 ? <p className="text-sm text-ink-soft">Completed and cancelled orders appear here.</p> : <div className="space-y-3">{done.map((o) => <OrderRow key={o.reference} o={o} />)}</div>}</section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="card p-5"><h2 className="mb-3 font-bold">Saved products</h2>
          {saved.length === 0 ? <p className="text-sm text-ink-soft">Products you save will appear here.</p> :
            <ul className="space-y-2 text-sm">{saved.map((s) => <li key={s.id} className="flex justify-between"><Link className="font-semibold hover:text-kite-600" href={`/products/${s.slug}`}>{s.brand} {s.name}</Link><button className="text-xs text-ink-soft underline" onClick={async () => { await api(`/me/saved/${s.id}`, { method: "DELETE" }); setSaved(saved.filter((x) => x.id !== s.id)); }}>Remove</button></li>)}</ul>}</section>
        <section className="card p-5"><h2 className="mb-3 font-bold">Support requests</h2>
          {tickets.length === 0 ? <p className="text-sm text-ink-soft">No support requests yet.</p> : <ul className="space-y-2 text-sm">{tickets.map((t) => <li key={t.reference} className="flex items-center justify-between"><span>{t.reference} · {t.subject}</span><StatusBadge status={t.status} /></li>)}</ul>}
          <Link href="/support" className="btn-secondary btn-sm mt-3">New request</Link></section>
        <section className="card p-5 md:col-span-2"><h2 className="mb-3 font-bold">Addresses</h2>
          <ul className="mb-4 space-y-2 text-sm">{addrs.map((x) => <li key={x.id} className="flex justify-between"><span><strong>{x.label}</strong> · {x.line1}, {x.town}, {x.province}</span><button className="text-xs text-ink-soft underline" onClick={async () => { await api(`/me/addresses/${x.id}`, { method: "DELETE" }); setAddrs(addrs.filter((y) => y.id !== x.id)); }}>Remove</button></li>)}{addrs.length === 0 && <li className="text-ink-soft">No saved addresses.</li>}</ul>
          <form className="grid gap-2 sm:grid-cols-5" onSubmit={async (e) => { e.preventDefault(); const r = await api<Addr>("/me/addresses", { body: a }); setAddrs([...addrs, r]); setA({ label: "Home", line1: "", town: "", province: "" }); }}>
            <input className="input" placeholder="Label" value={a.label} onChange={(e) => setA({ ...a, label: e.target.value })} required />
            <input className="input sm:col-span-2" placeholder="Street address" value={a.line1} onChange={(e) => setA({ ...a, line1: e.target.value })} required minLength={3} />
            <input className="input" placeholder="Town" value={a.town} onChange={(e) => setA({ ...a, town: e.target.value })} required />
            <input className="input" placeholder="Province" value={a.province} onChange={(e) => setA({ ...a, province: e.target.value })} required />
            <button className="btn-primary btn-sm sm:col-span-5 sm:w-fit">Add address</button>
          </form></section>
      </div>
    </div>
  );
}

function OrderRow({ o }: { o: O }) {
  return (
    <Link href={`/order/${o.reference}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 hover:border-kite-500">
      <div><p className="font-semibold">{o.reference}</p><p className="text-xs text-ink-soft">{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p></div>
      <div className="flex items-center gap-3"><StatusBadge status={o.status} /><span className="font-bold">{money(o.total)}</span></div>
    </Link>
  );
}
