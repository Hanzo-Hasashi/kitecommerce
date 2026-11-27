"use client";
import { useCallback, useEffect, useState } from "react";
import { Alert, PageTitle, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { money, titleCase } from "@/lib/format";

type P = { id: number; name: string; brand: string; status: string; variants: { id: number; sku: string; selling_price: string | null; estimated_unit_cost: string | null }[] };
type Row = { offer_id: number; supplier_name: string; supplier_location: string; supplier_verified: boolean; availability: string; freshness: string; supplier_price: string; sourcing_costs: string; acquisition_cost: string; suggested_price: string | null; projected_profit: string | null; margin_percent: string | null; lead_days: number | null; reliability: string; verified_at: string; eligible: boolean; recommended: boolean; reasons: string[] };
type Cmp = { rows: Row[]; recommended_offer_id: number | null; rule: { kind: string; value: string; operational_charge: string }; note: string };

export default function ProductAdmin({ params }: { params: { id: string } }) {
  const { can } = useAuth();
  const [p, setP] = useState<P | null>(null); const [cmp, setCmp] = useState<Record<number, Cmp>>({}); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [price, setPrice] = useState<Record<number, string>>({});
  const load = useCallback(() => api<P[]>("/admin/products").then((l) => setP(l.find((x) => String(x.id) === params.id) ?? null)), [params.id]);
  useEffect(() => { load(); }, [load]);
  async function act(fn: () => Promise<unknown>, ok: string) { try { await fn(); setMsg({ ok: true, t: ok }); await load(); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } }
  async function compare(vid: number) { try { setCmp({ ...cmp, [vid]: await api<Cmp>(`/admin/variants/${vid}/comparison`) }); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } }
  if (!p) return <p className="text-sm text-ink-soft">Loading…</p>;
  return (
    <>
      <PageTitle title={`${p.brand} ${p.name}`} right={<StatusBadge status={p.status} />} />
      {msg && <div className="mb-4"><Alert kind={msg.ok ? "success" : "error"}>{msg.t}</Alert></div>}
      <div className="mb-5 flex flex-wrap gap-2">
        {p.status === "draft" && can("products.write") && <button className="btn-primary btn-sm" onClick={() => act(() => api(`/admin/products/${p.id}/submit`, { method: "POST" }), "Submitted for approval")}>Submit for approval</button>}
        {p.status === "approved" && can("products.approve") && <button className="btn-primary btn-sm" onClick={() => act(() => api(`/admin/products/${p.id}/publish`, { method: "POST" }), "Published")}>Publish</button>}
        {p.status === "published" && can("products.approve") && <button className="btn-secondary btn-sm" onClick={() => act(() => api(`/admin/products/${p.id}/unpublish`, { method: "POST" }), "Unpublished")}>Unpublish</button>}
        {can("products.approve") && p.status !== "archived" && <button className="btn-ghost btn-sm" onClick={() => confirm("Archive this product?") && act(() => api(`/admin/products/${p.id}/archive`, { method: "POST" }), "Archived")}>Archive</button>}
        {can("products.write") && <label className="btn-secondary btn-sm cursor-pointer">Upload image<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; const fd = new FormData(); fd.append("file", file); await act(() => api(`/admin/products/${p.id}/images`, { form: fd }), "Image uploaded"); e.target.value = ""; }} /></label>}
      </div>
      {p.variants.map((v) => (
        <section key={v.id} className="card mb-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{v.sku}</h2><span className="text-sm text-ink-soft">Selling {v.selling_price ? money(v.selling_price) : "not set"} · Est. cost {v.estimated_unit_cost ? money(v.estimated_unit_cost) : "not set"}</span></div>
          {can("suppliers.read") && <button className="btn-secondary btn-sm mt-3" onClick={() => compare(v.id)}>Compare supplier offers</button>}
          {cmp[v.id] && (<div className="mt-4 overflow-x-auto"><p className="mb-2 text-xs text-ink-soft">Rule: {titleCase(cmp[v.id].rule.kind)} {cmp[v.id].rule.value} · operational charge {money(cmp[v.id].rule.operational_charge)}. {cmp[v.id].note}</p>
            <table className="w-full min-w-[760px]"><thead className="border-b border-line"><tr><th className="th">Supplier</th><th className="th">Freshness</th><th className="th text-right">Price</th><th className="th text-right">Sourcing</th><th className="th text-right">Total cost</th><th className="th text-right">Suggested</th><th className="th text-right">Profit</th><th className="th" /></tr></thead>
              <tbody className="divide-y divide-line">{cmp[v.id].rows.map((r) => <tr key={r.offer_id} className={r.recommended ? "bg-kite-50" : ""}><td className="td"><strong>{r.supplier_name}</strong><span className="block text-xs text-ink-soft">{r.supplier_location} · reliability {r.reliability}/5 · {r.lead_days ?? "?"}d</span>{r.recommended && <span className="badge bg-kite-600 text-white">Lowest total cost</span>}{!r.eligible && <span className="block text-xs text-red-700">{r.reasons.join(", ")}</span>}</td><td className="td"><StatusBadge status={r.freshness} /><span className="block text-xs text-ink-faint">{new Date(r.verified_at).toLocaleDateString()}</span></td><td className="td text-right">{money(r.supplier_price)}</td><td className="td text-right">{money(r.sourcing_costs)}</td><td className="td text-right font-semibold">{money(r.acquisition_cost)}</td><td className="td text-right">{money(r.suggested_price)}</td><td className="td text-right">{money(r.projected_profit)}<span className="block text-xs text-ink-faint">{r.margin_percent}%</span></td>
                <td className="td">{can("products.approve") && r.eligible && ["pending_approval", "approved"].includes(p.status) && <div className="flex gap-1"><input className="input w-24 py-1.5" placeholder="Price" value={price[v.id] || ""} onChange={(e) => setPrice({ ...price, [v.id]: e.target.value })} aria-label="Override selling price" /><button className="btn-primary btn-sm" onClick={() => act(() => api(`/admin/variants/${v.id}/approve`, { body: { offer_id: r.offer_id, selling_price: price[v.id] || null } }), "Variant approved")}>Approve</button></div>}</td></tr>)}</tbody></table>
            {cmp[v.id].rows.length === 0 && <p className="mt-2 text-sm text-ink-soft">No offers recorded for this variant.</p>}</div>)}
        </section>
      ))}
    </>
  );
}
