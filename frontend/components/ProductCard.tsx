import Link from "next/link";
import type { Product } from "@/lib/api";
import { money } from "@/lib/format";
import { ProductImage } from "./ProductImage";

export function ProductCard({ p }: { p: Product }) {
  const v = p.variants[0];
  const storages = Array.from(new Set(p.variants.map((x) => x.storage_gb).filter(Boolean))).sort((a, b) => (a as number) - (b as number));
  return (
    <Link href={`/products/${p.slug}`} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-pop">
      <ProductImage images={p.images} alt={p.name} className="aspect-[4/3] w-full p-4" />
      <div className="flex flex-1 flex-col gap-1 p-4">
        <span className="text-xs font-semibold uppercase tracking-wide text-kite-600">{p.brand}</span>
        <h3 className="font-semibold leading-snug">{p.name}</h3>
        <p className="text-xs text-ink-soft">{[v?.ram_gb ? `${v.ram_gb}GB RAM` : "", storages.length ? storages.map((s) => `${s}GB`).join(" / ") : ""].filter(Boolean).join(" · ")}</p>
        <div className="mt-auto flex items-end justify-between pt-3">
          <div><span className="text-[11px] text-ink-faint">From</span><p className="text-lg font-bold text-navy-900">{money(p.price_from)}</p></div>
          <span className="badge bg-kite-50 text-kite-700">Sourced to order</span>
        </div>
      </div>
    </Link>
  );
}
