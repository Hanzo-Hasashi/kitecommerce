"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Empty, Field, PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { ProductImage } from "@/components/ProductImage";
import { useAuth } from "@/lib/auth";
import { clearCart, loadCart } from "@/lib/cart";
import { money, specLine } from "@/lib/format";
import { PAYMENT_LABELS } from "@/lib/site";

type Zone = { id: number; name: string; delivery_fee: string; collection_available: boolean; delivery_available: boolean; estimated_days: string };
type Cart = { lines: { variant_id: number; name?: string; quantity: number; line_total?: string; available: boolean; storage_gb?: number; colour?: string; condition?: string; ram_gb?: number; image_key?: string | null; category_slug?: string }[]; subtotal: string; delivery_fee: string; total: string; all_available: boolean };

export default function Checkout() {
  const { user } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [zones, setZones] = useState<Zone[]>([]);
  const [cart, setCart] = useState<Cart | null>(null);
  const [empty, setEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ name: "", email: "", phone: "", fulfilment_method: "delivery", delivery_zone_id: "", address_line1: "", delivery_instructions: "", payment_method: "mobile_money", notes: "", terms: false });
  const set = (k: string, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => { api<Zone[]>("/delivery-zones", { auth: false }).then(setZones).catch(() => setError("Could not load delivery locations.")); }, []);
  useEffect(() => { if (user) setF((p) => ({ ...p, name: p.name || user.full_name, email: p.email || user.email, phone: p.phone || user.phone || "" })); }, [user]);
  useEffect(() => {
    const items = loadCart();
    if (!items.length) { setEmpty(true); return; }
    api<Cart>("/cart/validate", { body: { items, delivery_zone_id: f.fulfilment_method === "delivery" && f.delivery_zone_id ? Number(f.delivery_zone_id) : null }, auth: false })
      .then(setCart).catch((e) => setError(e.message));
  }, [f.delivery_zone_id, f.fulfilment_method]);

  if (empty) return <div className="container-page py-10"><Empty title="Nothing to check out" action={<Link href="/products" className="btn-primary btn-sm">Browse products</Link>} /></div>;

  const zone = zones.find((z) => String(z.id) === f.delivery_zone_id);
  const valid1 = f.name.trim().length > 1 && /\S+@\S+\.\S+/.test(f.email) && f.phone.trim().length >= 7;
  const valid2 = f.fulfilment_method === "collection" ? true : !!zone && f.address_line1.trim().length > 2;
  const canPlace = valid1 && valid2 && f.terms && cart?.all_available;

  async function place() {
    if (busy) return; // prevents duplicate submissions
    setBusy(true); setError(null);
    try {
      const o = await api<{ reference: string }>("/checkout", { body: {
        items: loadCart(), name: f.name, email: f.email, phone: f.phone, fulfilment_method: f.fulfilment_method,
        delivery_zone_id: f.delivery_zone_id ? Number(f.delivery_zone_id) : null, address_line1: f.address_line1 || null,
        delivery_instructions: f.delivery_instructions || null, payment_method: f.payment_method, notes: f.notes || null, terms_accepted: f.terms } });
      clearCart();
      router.push(`/order/${o.reference}?email=${encodeURIComponent(f.email)}&placed=1`);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <div className="container-page py-8">
      <PageTitle title="Checkout" />
      <ol className="mb-6 flex gap-2 text-xs font-semibold" aria-label="Progress">
        {["Your details", "Delivery", "Payment and review"].map((s, i) => <li key={s} className={`flex-1 rounded-full px-3 py-2 text-center ${step === i + 1 ? "bg-kite-600 text-white" : step > i + 1 ? "bg-kite-100 text-kite-700" : "bg-white text-ink-faint"}`}>{i + 1}. {s}</li>)}
      </ol>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="card space-y-4 p-5">
          {step === 1 && (<>
            <Field label="Full name"><input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" /></Field>
            <Field label="Email"><input className="input" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" /></Field>
            <Field label="Phone number"><input className="input" type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" placeholder="0971 234 567" /></Field>
            {!user && <p className="text-xs text-ink-soft">Checking out as a guest. <Link className="font-semibold text-kite-600" href="/login">Sign in</Link> to keep your order history.</p>}
            <button className="btn-primary" disabled={!valid1} onClick={() => setStep(2)}>Continue</button>
          </>)}
          {step === 2 && (<>
            <fieldset><legend className="label">How would you like to receive it?</legend>
              <div className="flex gap-3">{["delivery", "collection"].map((m) => <label key={m} className={`flex-1 cursor-pointer rounded-xl border p-3 text-sm ${f.fulfilment_method === m ? "border-kite-600 bg-kite-50" : "border-line"}`}><input type="radio" className="mr-2" name="fm" checked={f.fulfilment_method === m} onChange={() => set("fulfilment_method", m)} />{m === "delivery" ? "Delivery" : "Collection"}</label>)}</div></fieldset>
            <Field label="Your town"><select className="input" value={f.delivery_zone_id} onChange={(e) => set("delivery_zone_id", e.target.value)}><option value="">Select…</option>{zones.filter((z) => f.fulfilment_method === "delivery" ? z.delivery_available : z.collection_available).map((z) => <option key={z.id} value={z.id}>{z.name}{f.fulfilment_method === "delivery" ? ` (${money(z.delivery_fee)}, ${z.estimated_days} days)` : ""}</option>)}</select></Field>
            {f.fulfilment_method === "delivery" && <>
              <Field label="Delivery address"><input className="input" value={f.address_line1} onChange={(e) => set("address_line1", e.target.value)} autoComplete="street-address" /></Field>
              <Field label="Delivery instructions (optional)"><textarea className="input" rows={2} value={f.delivery_instructions} onChange={(e) => set("delivery_instructions", e.target.value)} /></Field></>}
            <div className="flex gap-3"><button className="btn-ghost" onClick={() => setStep(1)}>Back</button><button className="btn-primary" disabled={!valid2} onClick={() => setStep(3)}>Continue</button></div>
          </>)}
          {step === 3 && (<>
            <fieldset><legend className="label">Payment method</legend>
              <div className="space-y-2">{Object.entries(PAYMENT_LABELS).map(([k, l]) => <label key={k} className={`block cursor-pointer rounded-xl border p-3 text-sm ${f.payment_method === k ? "border-kite-600 bg-kite-50" : "border-line"}`}><input type="radio" className="mr-2" name="pm" checked={f.payment_method === k} onChange={() => set("payment_method", k)} />{l}</label>)}</div></fieldset>
            <Field label="Order notes (optional)"><textarea className="input" rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={f.terms} onChange={(e) => set("terms", e.target.checked)} /><span>I agree to the <Link href="/terms" target="_blank" className="font-semibold text-kite-600">terms and policies</Link>, including that my order is confirmed only after payment is verified.</span></label>
            <div className="flex gap-3"><button className="btn-ghost" onClick={() => setStep(2)}>Back</button><button className="btn-primary" disabled={!canPlace || busy} onClick={place}>{busy ? "Placing order…" : `Place order${cart ? ` · ${money(cart.total)}` : ""}`}</button></div>
          </>)}
        </div>
        <aside className="card h-fit space-y-3 p-5">
          <h2 className="font-bold">Order summary</h2>
          {cart?.lines.map((l) => <div key={l.variant_id} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-ink-soft">
              <ProductImage images={l.image_key ? [{ key: l.image_key, alt: l.name || "Product", main: true }] : []} alt={l.name || "Product"} categorySlug={l.category_slug} className="checkout-line-image" />
              <span className="min-w-0">{l.quantity} × {l.name} <span className="block text-xs">{specLine(l)}</span></span>
            </span><span className="shrink-0">{money(l.line_total)}</span>
          </div>)}
          <hr className="border-line" />
          <div className="flex justify-between text-sm"><span className="text-ink-soft">Subtotal</span><span>{money(cart?.subtotal)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-ink-soft">Delivery</span><span>{f.fulfilment_method === "collection" ? money(0) : zone ? money(zone.delivery_fee) : "Choose your town"}</span></div>
          <div className="flex justify-between text-sm"><span className="text-ink-soft">Discounts</span><span>{money(0)}</span></div>
          <div className="flex justify-between border-t border-line pt-3 text-lg font-extrabold"><span>Total</span><span>{money(cart?.total)}</span></div>
          <p className="text-xs text-ink-faint">The final amount is recalculated by our server when you place the order.</p>
        </aside>
      </div>
    </div>
  );
}
