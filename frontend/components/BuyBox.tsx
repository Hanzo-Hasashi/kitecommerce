"use client";
import Link from "next/link";
import { useState } from "react";
import { api, type Product } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { addToCart } from "@/lib/cart";
import { money, specLine } from "@/lib/format";
import { Alert } from "./ui";

export function BuyBox({ product }: { product: Product }) {
  const { user } = useAuth();
  const [vid, setVid] = useState(product.variants[0]?.id);
  const [added, setAdded] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const v = product.variants.find((x) => x.id === vid);
  if (!v) return <Alert kind="info">This product is not currently available to order.</Alert>;
  const available = v.availability ? v.availability === "available_to_source" : !!v.price;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-3xl font-extrabold text-navy-900">{v.price ? money(v.price) : "Price being re-confirmed"}</p>
        <p className="text-xs text-ink-soft">{v.price ? "Price in ZMW. Delivery is calculated at checkout." : "We only show a price when a supplier quote is current."}</p>
      </div>
      <fieldset>
        <legend className="label">Choose a variant</legend>
        <div className="flex flex-wrap gap-2">
          {product.variants.map((x) => (
            <button key={x.id} type="button" onClick={() => { setVid(x.id); setAdded(false); }} aria-pressed={x.id === vid}
              className={`rounded-xl border px-3 py-2 text-left text-sm transition ${x.id === vid ? "border-kite-600 bg-kite-50 text-kite-700" : "border-line bg-white hover:border-kite-200"}`}>
              <span className="block font-semibold">{specLine(x)}</span><span className="text-xs text-ink-soft">{x.price ? money(x.price) : "Check current price"}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {available ? <div className="flex gap-3">
        <button className="btn-primary flex-1" onClick={() => { addToCart(v.id); setAdded(true); }}>Add to cart</button>
        {user && <button className="btn-secondary" onClick={async () => {
          try { await api(`/me/saved/${product.id}`, { method: "POST" }); setMsg("Saved to your account."); }
          catch (error) { setMsg((error as Error).message); }
        }}>Save</button>}
      </div> : <Alert kind="info">We need to re-confirm this supplier’s price and availability before accepting an order. <Link href="/support" className="font-semibold underline">Ask us to check</Link>.</Alert>}
      {added && <Alert kind="success">Added to cart. <Link href="/cart" className="font-semibold underline">View cart</Link></Alert>}
      {msg && <Alert kind="info">{msg}</Alert>}
    </div>
  );
}
