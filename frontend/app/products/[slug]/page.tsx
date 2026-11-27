/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyBox } from "@/components/BuyBox";
import { ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { serverGet, mediaUrl, type Product } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const p = await serverGet<Product>(`/catalog/products/${params.slug}`);
  return { title: p ? p.name : "Product" };
}

export default async function ProductPage({ params }: { params: { slug: string } }) {
  const p = await serverGet<Product>(`/catalog/products/${params.slug}`);
  if (!p) notFound();
  const [related, reviews] = await Promise.all([
    serverGet<{ items: Product[] }>(`/catalog/products?category_id=${p.category_id}&page_size=5`),
    serverGet<{ count: number; average: number | null; reviews: { rating: number; body: string }[] }>(`/catalog/products/${p.slug}/reviews`),
  ]);
  const rel = (related?.items ?? []).filter((x) => x.id !== p.id).slice(0, 4);
  return (
    <div className="container-page py-8">
      <nav className="mb-4 text-sm text-ink-soft" aria-label="Breadcrumb"><Link href="/products" className="hover:underline">Products</Link> / {p.name}</nav>
      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <div className="card overflow-hidden"><ProductImage images={p.images} alt={p.name} className="aspect-square w-full p-6" /></div>
          {p.images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {p.images.map((i) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={i.key} src={mediaUrl(i.key)} alt={i.alt || p.name} loading="lazy" className="card h-16 w-16 object-contain p-1" />)}
            </div>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-kite-600">{p.brand}</p>
          <h1 className="mt-1 text-3xl font-extrabold">{p.name}</h1>
          <p className="mt-1 text-sm text-ink-soft">Model: {p.model}</p>
          {reviews && reviews.count > 0 && <p className="mt-2 text-sm">★ {reviews.average} <span className="text-ink-soft">({reviews.count} verified purchase review{reviews.count === 1 ? "" : "s"})</span></p>}
          <div className="mt-5"><BuyBox product={p} /></div>
          <div className="card mt-6 space-y-2 p-4 text-sm">
            <p className="font-semibold">Sourced to order</p>
            <p className="text-ink-soft">{p.sourcing_note} Availability and price are re-confirmed with the supplier before we buy; if anything changes you will be told before you are charged more.</p>
          </div>
        </div>
      </div>
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <section className="card p-6"><h2 className="font-bold">Description</h2><p className="mt-2 whitespace-pre-line text-sm text-ink-soft">{p.description || "No description has been added yet."}</p></section>
        <section className="card p-6"><h2 className="font-bold">Specifications</h2>
          <dl className="mt-2 divide-y divide-line text-sm">
            <div className="flex justify-between py-2"><dt className="text-ink-soft">Brand</dt><dd>{p.brand}</dd></div>
            <div className="flex justify-between py-2"><dt className="text-ink-soft">Model</dt><dd>{p.model}</dd></div>
            {Object.entries(p.specs || {}).map(([k, v]) => <div key={k} className="flex justify-between py-2"><dt className="text-ink-soft">{k}</dt><dd>{String(v)}</dd></div>)}
          </dl></section>
        <section className="card p-6 md:col-span-2"><h2 className="font-bold">Delivery, returns and warranty</h2>
          <p className="mt-2 text-sm text-ink-soft">Delivery fees and estimated times depend on your town and are shown at checkout. Warranty and return terms are set out in our <Link href="/terms" className="font-semibold text-kite-600">terms and policies</Link>; we only state what we have actually agreed with suppliers.</p></section>
      </div>
      {rel.length > 0 && <section className="mt-12"><h2 className="mb-4 text-xl font-bold">Related products</h2><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{rel.map((x) => <ProductCard key={x.id} p={x} />)}</div></section>}
    </div>
  );
}
