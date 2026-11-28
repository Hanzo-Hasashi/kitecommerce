import Link from "next/link";
import type { Product } from "@/lib/api";
import { money, specLine } from "@/lib/format";
import { ProductImage } from "./ProductImage";
import { QuickAddButton } from "./QuickAddButton";

export function ProductCard({ p }: { p: Product }) {
  const variant = p.variants[0];
  const storages = Array.from(new Set(p.variants.map((x) => x.storage_gb).filter((value): value is number => value !== null))).sort((a, b) => a - b);
  const available = !!variant && (variant.availability ? variant.availability === "available_to_source" : !!variant.price);
  const canQuickAdd = p.variants.length === 1 && available;

  return (
    <article className="card product-card group">
      <Link href={`/products/${p.slug}`} className="product-card-image-link" aria-label={`View ${p.brand} ${p.name}`}>
        <ProductImage images={p.images} alt={`${p.brand} ${p.name}`} categorySlug={p.category_slug} className="product-card-image" />
        <span className="product-card-category">{p.category_name || p.brand}</span>
      </Link>
      <div className="product-card-content">
        <div className="product-card-heading">
          <span className="product-card-brand">{p.brand}</span>
          <span className={`product-availability ${available ? "is-available" : "needs-check"}`}>
            <i aria-hidden="true" />{available ? "Ready to source" : "Availability check"}
          </span>
        </div>
        <Link href={`/products/${p.slug}`} className="product-card-title-link">
          <h3 className="product-card-title">{p.name}</h3>
        </Link>
        <p className="product-card-specs">{storages.length ? storages.map((storage) => `${storage}GB`).join(" / ") : variant ? specLine(variant) : p.model}</p>
        <div className="product-card-footer">
          <div className="product-card-price">
            <span>{p.price_from ? "From" : "Price"}</span>
            <strong>{p.price_from ? money(p.price_from) : "Being re-confirmed"}</strong>
          </div>
          <span className="product-card-sourcing">Sourced to order</span>
        </div>
        <div className="product-card-actions">
          {canQuickAdd ? <QuickAddButton variantId={variant?.id} available={available} /> : (
            <Link href={`/products/${p.slug}`} className="product-card-details">
              {p.variants.length > 1 ? "Choose options" : "Check availability"} <span aria-hidden="true">→</span>
            </Link>
          )}
          {canQuickAdd && <Link href={`/products/${p.slug}`} className="product-card-details" aria-label={`View details for ${p.name}`}>Details</Link>}
        </div>
      </div>
    </article>
  );
}
