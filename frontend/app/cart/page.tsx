"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Alert, Empty, PageTitle, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { ProductImage } from "@/components/ProductImage";
import { loadCart, removeFromCart, setQty } from "@/lib/cart";
import { money, specLine } from "@/lib/format";

type Line = { variant_id: number; slug?: string; name?: string; storage_gb?: number; ram_gb?: number; colour?: string; condition?: string; quantity: number; unit_price?: string; line_total?: string; available: boolean; image_key?: string | null; category_slug?: string };
type Cart = { lines: Line[]; subtotal: string; all_available: boolean };

export default function CartPage() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [empty, setEmpty] = useState(false);

  const refresh = useCallback(async () => {
    const items = loadCart();
    setEmpty(items.length === 0);
    if (!items.length) { setCart(null); return; }
    try { setCart(await api<Cart>("/cart/validate", { body: { items }, auth: false })); setError(null); }
    catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  if (empty) return <div className="container-page py-10"><PageTitle title="Your cart" /><Empty title="Your cart is empty" hint="Browse our products and add something you like." action={<Link href="/products" className="btn-primary btn-sm">Browse products</Link>} /></div>;
  return (
    <div className="container-page py-8">
      <PageTitle title="Your cart" />
      {error && <Alert>{error}</Alert>}
      {!cart && !error && <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>}
      {cart && (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <ul className="space-y-3">
            {cart.lines.map((l) => (
              <li key={l.variant_id} className="card flex flex-wrap items-center gap-4 p-4">
                {l.available ? (
                  <>
                    <ProductImage images={l.image_key ? [{ key: l.image_key, alt: l.name || "Product", main: true }] : []} alt={l.name || "Product"} categorySlug={l.category_slug} className="cart-line-image" />
                    <div className="min-w-0 flex-1"><Link href={`/products/${l.slug}`} className="font-semibold hover:text-kite-600">{l.name}</Link><p className="text-xs text-ink-soft">{specLine(l)}</p><p className="mt-1 text-sm">{money(l.unit_price)} each</p></div>
                    <label className="flex items-center gap-2 text-sm"><span className="sr-only">Quantity</span>
                      <select className="input w-20" value={l.quantity} onChange={(e) => { setQty(l.variant_id, Number(e.target.value)); refresh(); }}>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}</select></label>
                    <p className="w-28 text-right font-bold">{money(l.line_total)}</p>
                  </>
                ) : (
                  <>
                    <ProductImage images={l.image_key ? [{ key: l.image_key, alt: l.name || "Product", main: true }] : []} alt={l.name || "Product"} categorySlug={l.category_slug} className="cart-line-image" />
                    <div className="min-w-0 flex-1"><Link href={l.slug ? `/products/${l.slug}` : "/products"} className="font-semibold">{l.name || "Product"}</Link><p className="text-xs text-red-700">Availability has changed. Remove this item or check with our team before continuing.</p></div>
                  </>
                )}
                <button className="btn-ghost btn-sm" onClick={() => { removeFromCart(l.variant_id); refresh(); }}>Remove</button>
              </li>
            ))}
          </ul>
          <aside className="card h-fit space-y-3 p-5">
            <h2 className="font-bold">Summary</h2>
            <div className="flex justify-between text-sm"><span className="text-ink-soft">Subtotal</span><span className="font-semibold">{money(cart.subtotal)}</span></div>
            <p className="text-xs text-ink-faint">Delivery is added at checkout once you choose your town.</p>
            {!cart.all_available && <Alert>Remove unavailable items to continue.</Alert>}
            <Link href="/checkout" aria-disabled={!cart.all_available} className={`btn-primary w-full ${cart.all_available ? "" : "pointer-events-none opacity-50"}`}>Checkout</Link>
          </aside>
        </div>
      )}
    </div>
  );
}
