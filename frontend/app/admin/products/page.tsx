"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Alert, Field, PageTitle, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { money } from "@/lib/format";

type P = { id: number; name: string; brand: string; status: string; variants: { id: number; sku: string; selling_price: string | null; estimated_unit_cost: string | null }[] };
type Cat = { id: number; name: string };

export default function Products() {
  const { can } = useAuth();
  const [rows, setRows] = useState<P[]>([]); const [cats, setCats] = useState<Cat[]>([]); const [msg, setMsg] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ name: "", brand: "", model: "", model_number: "", category_id: "", description: "", sku: "", storage_gb: "", ram_gb: "", colour: "", condition: "new" });
  const [cat, setCat] = useState("");
  const load = useCallback(() => { api<P[]>("/admin/products").then(setRows).catch((e) => setErr(e.message)); api<Cat[]>("/catalog/categories", { auth: false }).then(setCats); }, []);
  useEffect(() => { load(); }, [load]);
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
  return (
    <>
      <PageTitle title="Products" sub="Products stay private until approved and published." />
      {err && <Alert>{err}</Alert>}{msg && <div className="mb-3"><Alert kind="info">{msg}</Alert></div>}
      <div className="card mb-6 overflow-x-auto"><table className="w-full"><thead className="border-b border-line"><tr><th className="th">Product</th><th className="th">Status</th><th className="th">Variants</th><th className="th text-right">Sell / cost (internal)</th></tr></thead>
        <tbody className="divide-y divide-line">{rows.map((p) => <tr key={p.id}><td className="td"><Link className="font-semibold text-kite-600" href={`/admin/products/${p.id}`}>{p.brand} {p.name}</Link></td><td className="td"><StatusBadge status={p.status} /></td><td className="td">{p.variants.length}</td><td className="td text-right text-xs">{p.variants.map((v) => `${v.selling_price ? money(v.selling_price) : "—"} / ${v.estimated_unit_cost ? money(v.estimated_unit_cost) : "—"}`).join(", ")}</td></tr>)}
          {rows.length === 0 && <tr><td className="td text-ink-soft" colSpan={4}>No products yet.</td></tr>}</tbody></table></div>
      {can("products.write") && (<>
        <form className="card mb-4 flex gap-2 p-4" onSubmit={async (e) => { e.preventDefault(); try { await api("/admin/categories", { body: { name: cat } }); setCat(""); setMsg("Category added"); load(); } catch (x) { setMsg((x as Error).message); } }}>
          <input className="input" placeholder="New category name" value={cat} onChange={(e) => setCat(e.target.value)} required /><button className="btn-secondary btn-sm">Add category</button></form>
        <form className="card grid gap-3 p-5 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); try { await api("/admin/products", { body: { name: f.name, brand: f.brand, model: f.model, model_number: f.model_number || null, description: f.description, category_id: Number(f.category_id), variants: [{ sku: f.sku, storage_gb: f.storage_gb ? Number(f.storage_gb) : null, ram_gb: f.ram_gb ? Number(f.ram_gb) : null, colour: f.colour, condition: f.condition }] } }); setMsg("Product created as a draft"); load(); } catch (x) { setMsg((x as Error).message); } }}>
          <h2 className="font-bold sm:col-span-2">New product (first variant)</h2>
          <Field label="Name"><input className="input" required value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Brand"><input className="input" required value={f.brand} onChange={(e) => set("brand", e.target.value)} /></Field>
          <Field label="Model"><input className="input" required value={f.model} onChange={(e) => set("model", e.target.value)} /></Field>
          <Field label="Model number"><input className="input" value={f.model_number} onChange={(e) => set("model_number", e.target.value)} /></Field>
          <Field label="Category"><select className="input" required value={f.category_id} onChange={(e) => set("category_id", e.target.value)}><option value="">Select…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="SKU"><input className="input" required value={f.sku} onChange={(e) => set("sku", e.target.value)} /></Field>
          <Field label="Storage (GB)"><input className="input" type="number" value={f.storage_gb} onChange={(e) => set("storage_gb", e.target.value)} /></Field>
          <Field label="RAM (GB)"><input className="input" type="number" value={f.ram_gb} onChange={(e) => set("ram_gb", e.target.value)} /></Field>
          <Field label="Colour"><input className="input" value={f.colour} onChange={(e) => set("colour", e.target.value)} /></Field>
          <Field label="Condition"><select className="input" value={f.condition} onChange={(e) => set("condition", e.target.value)}><option>new</option><option>refurbished</option><option>used</option></select></Field>
          <div className="sm:col-span-2"><Field label="Description"><textarea className="input" rows={3} value={f.description} onChange={(e) => set("description", e.target.value)} /></Field></div>
          <button className="btn-primary sm:col-span-2 sm:w-fit">Create draft product</button>
        </form></>)}
    </>
  );
}
