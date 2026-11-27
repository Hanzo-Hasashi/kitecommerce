"use client";
import { useCallback, useEffect, useState } from "react";
import { Alert, Field, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { money } from "@/lib/format";

type Zone = { id: number; name: string; province: string; delivery_fee: string; collection_available: boolean; delivery_available: boolean; estimated_days_min: number; estimated_days_max: number; is_active: boolean };
type Quote = Record<string, string>;

export default function Pricing() {
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [rule, setRule] = useState({ scope: "default", kind: "markup_percent", value: "10", operational_charge: "0", category_id: "", product_id: "" });
  const [calc, setCalc] = useState({ supplier_price: "4500", sourcing_costs: "50", kind: "markup_percent", value: "10", operational_charge: "0" });
  const [q, setQ] = useState<Quote | null>(null);
  const [zones, setZones] = useState<Zone[]>([]); const [nz, setNz] = useState({ name: "", province: "", delivery_fee: "0" });
  const load = useCallback(() => api<Zone[]>("/admin/delivery-zones").then(setZones).catch((e) => setMsg({ ok: false, t: e.message })), []);
  useEffect(() => { load(); }, [load]);
  const ok = (t: string) => setMsg({ ok: true, t }); const bad = (e: unknown) => setMsg({ ok: false, t: (e as Error).message });
  return (
    <>
      <PageTitle title="Pricing and delivery" sub="Resolution order: product rule, then category rule, then default rule." />
      {msg && <div className="mb-4"><Alert kind={msg.ok ? "success" : "error"}>{msg.t}</Alert></div>}
      <div className="grid gap-5 lg:grid-cols-2">
        <form className="card space-y-3 p-5" onSubmit={async (e) => { e.preventDefault(); try { await api("/admin/pricing-rules", { body: { ...rule, category_id: rule.category_id ? Number(rule.category_id) : null, product_id: rule.product_id ? Number(rule.product_id) : null } }); ok("Rule saved. The newest active rule for a scope wins."); } catch (x) { bad(x); } }}>
          <h2 className="font-bold">Add pricing rule</h2>
          <Field label="Scope"><select className="input" value={rule.scope} onChange={(e) => setRule({ ...rule, scope: e.target.value })}><option>default</option><option>category</option><option>product</option></select></Field>
          {rule.scope === "category" && <Field label="Category ID"><input className="input" type="number" required value={rule.category_id} onChange={(e) => setRule({ ...rule, category_id: e.target.value })} /></Field>}
          {rule.scope === "product" && <Field label="Product ID"><input className="input" type="number" required value={rule.product_id} onChange={(e) => setRule({ ...rule, product_id: e.target.value })} /></Field>}
          <Field label="Type" hint="Markup is a % of cost. Margin is a % of the selling price."><select className="input" value={rule.kind} onChange={(e) => setRule({ ...rule, kind: e.target.value })}><option value="fixed">Fixed profit (K)</option><option value="markup_percent">Markup % on cost</option><option value="margin_percent">Margin % of selling price</option></select></Field>
          <Field label="Value"><input className="input" required inputMode="decimal" value={rule.value} onChange={(e) => setRule({ ...rule, value: e.target.value })} /></Field>
          <Field label="Operational charge per item (K)"><input className="input" inputMode="decimal" value={rule.operational_charge} onChange={(e) => setRule({ ...rule, operational_charge: e.target.value })} /></Field>
          <button className="btn-primary">Save rule</button>
        </form>
        <form className="card space-y-3 p-5" onSubmit={async (e) => { e.preventDefault(); try { const p = new URLSearchParams(calc); setQ(await api<Quote>(`/admin/pricing/quote?${p}`, { method: "POST" })); setMsg(null); } catch (x) { bad(x); } }}>
          <h2 className="font-bold">Pricing calculator</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Supplier price"><input className="input" value={calc.supplier_price} onChange={(e) => setCalc({ ...calc, supplier_price: e.target.value })} /></Field>
            <Field label="Sourcing costs"><input className="input" value={calc.sourcing_costs} onChange={(e) => setCalc({ ...calc, sourcing_costs: e.target.value })} /></Field>
            <Field label="Type"><select className="input" value={calc.kind} onChange={(e) => setCalc({ ...calc, kind: e.target.value })}><option value="fixed">fixed</option><option value="markup_percent">markup_percent</option><option value="margin_percent">margin_percent</option></select></Field>
            <Field label="Value"><input className="input" value={calc.value} onChange={(e) => setCalc({ ...calc, value: e.target.value })} /></Field>
            <Field label="Operational charge"><input className="input" value={calc.operational_charge} onChange={(e) => setCalc({ ...calc, operational_charge: e.target.value })} /></Field>
          </div>
          <button className="btn-secondary">Calculate</button>
          {q && <dl className="space-y-1 rounded-xl bg-surface p-3 text-sm"><div className="flex justify-between"><dt>Acquisition cost</dt><dd>{money(q.acquisition_cost)}</dd></div><div className="flex justify-between font-bold"><dt>Selling price</dt><dd>{money(q.selling_price)}</dd></div><div className="flex justify-between"><dt>Expected profit</dt><dd>{money(q.profit)}</dd></div><div className="flex justify-between"><dt>Profit margin</dt><dd>{q.margin_percent}%</dd></div></dl>}
        </form>
      </div>
      <section className="card mt-5 p-5"><h2 className="mb-3 font-bold">Delivery zones</h2>
        <div className="space-y-2">{zones.map((z) => <div key={z.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface p-3 text-sm"><strong className="w-28">{z.name}</strong><span className="text-ink-soft">{z.province}</span>
          <input className="input w-28" defaultValue={z.delivery_fee} aria-label={`${z.name} fee`} onBlur={async (e) => { if (e.target.value === z.delivery_fee) return; try { await api(`/admin/delivery-zones/${z.id}`, { method: "PATCH", body: { ...z, delivery_fee: e.target.value } }); ok(`${z.name} fee updated`); load(); } catch (x) { bad(x); } }} />
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={z.is_active} onChange={async (e) => { try { await api(`/admin/delivery-zones/${z.id}`, { method: "PATCH", body: { ...z, is_active: e.target.checked } }); load(); } catch (x) { bad(x); } }} />Active</label></div>)}</div>
        <form className="mt-4 flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); try { await api("/admin/delivery-zones", { body: nz }); ok("Zone added"); setNz({ name: "", province: "", delivery_fee: "0" }); load(); } catch (x) { bad(x); } }}>
          <input className="input w-40" placeholder="Town" required value={nz.name} onChange={(e) => setNz({ ...nz, name: e.target.value })} /><input className="input w-40" placeholder="Province" required value={nz.province} onChange={(e) => setNz({ ...nz, province: e.target.value })} /><input className="input w-28" placeholder="Fee" value={nz.delivery_fee} onChange={(e) => setNz({ ...nz, delivery_fee: e.target.value })} /><button className="btn-secondary btn-sm">Add town</button></form>
        <p className="mt-2 text-xs text-ink-faint">Fees are read from here at checkout; nothing is hard-coded. Edit a fee and click away to save.</p>
      </section>
    </>
  );
}
