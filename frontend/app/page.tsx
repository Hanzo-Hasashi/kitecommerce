import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { Empty } from "@/components/ui";
import { serverGet, type Product } from "@/lib/api";

export const dynamic = "force-dynamic";

const STEPS = [
  ["We compare suppliers", "We keep a controlled list of suppliers in Lusaka, Monze, Choma and trusted online sources, and compare the full cost, not just the sticker price."],
  ["You order and pay", "You order at the price shown. We confirm your order once your payment has been verified."],
  ["We secure your phone", "We re-confirm availability with the supplier, buy it for you and prepare it for delivery or collection."],
  ["You receive it", "Delivery or collection in your town. You see the real status of your order at every step."],
];

export default async function Home() {
  const [list, cats] = await Promise.all([
    serverGet<{ items: Product[] }>("/catalog/products?page_size=8&sort=newest"),
    serverGet<{ id: number; name: string; slug: string }[]>("/catalog/categories"),
  ]);
  const products = list?.items ?? [];
  return (
    <>
      <section className="bg-gradient-to-b from-kite-50 to-surface">
        <div className="container-page grid items-center gap-10 py-14 md:grid-cols-2 md:py-20">
          <div>
            <span className="badge bg-white text-kite-700 shadow-card">Lusaka · Monze · Choma</span>
            <h1 className="mt-4 text-4xl font-extrabold leading-tight sm:text-5xl">Find Better Deals.<br /><span className="text-kite-600">Shop With Confidence.</span></h1>
            <p className="mt-4 max-w-lg text-lg text-ink-soft">Discover trusted electronics, compare prices and access products sourced for the Zambian market.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/products" className="btn-primary">Explore Products</Link>
              <Link href="/how-it-works" className="btn-secondary">How It Works</Link>
            </div>
            <ul className="mt-8 grid max-w-md grid-cols-2 gap-3 text-sm text-ink-soft">
              {["Verified suppliers only", "Prices shown in ZMW", "Payment checked before ordering", "Real order status"].map((t) => (
                <li key={t} className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-kite-600 text-[11px] text-white">✓</span>{t}</li>
              ))}
            </ul>
          </div>
          <div className="card relative mx-auto w-full max-w-sm p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">How we price</p>
            <p className="mt-2 text-lg font-bold">One honest price, delivered.</p>
            <p className="mt-2 text-sm text-ink-soft">We compare supplier price, transport and handling across verified suppliers, then add a small, fixed service margin. You see one clear total before you confirm.</p>
            <div className="mt-5 space-y-2 text-sm">
              {["Supplier price", "Transport and handling", "Our service margin"].map((r) => <div key={r} className="flex justify-between rounded-xl bg-surface px-3 py-2"><span>{r}</span><span className="text-ink-faint">included</span></div>)}
              <div className="flex justify-between rounded-xl bg-kite-600 px-3 py-2 font-semibold text-white"><span>Your total</span><span>Shown before you pay</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="container-page mt-12">
        <h2 className="mb-4 text-xl font-bold">Browse categories</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(cats ?? []).map((c) => (
            <Link key={c.id} href={`/products?category_id=${c.id}`} className="card flex items-center justify-center px-3 py-5 text-center text-sm font-semibold transition hover:border-kite-500 hover:text-kite-600">{c.name}</Link>
          ))}
        </div>
      </section>

      <section className="container-page mt-14">
        <div className="mb-4 flex items-end justify-between"><h2 className="text-xl font-bold">Latest arrivals</h2><Link href="/products" className="text-sm font-semibold text-kite-600">See all</Link></div>
        {products.length ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{products.map((p) => <ProductCard key={p.id} p={p} />)}</div>
        ) : (
          <Empty title="Products are being added" hint="We only list products after our team has verified a supplier, the price and availability. Please check back soon." />
        )}
      </section>

      <section className="container-page mt-16">
        <h2 className="text-xl font-bold">How sourcing works</h2>
        <p className="mt-1 text-sm text-ink-soft">We do not hold stock. We source your phone after you order, from suppliers we have checked.</p>
        <ol className="mt-5 grid gap-4 md:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="card p-5"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-kite-600 text-sm font-bold text-white">{i + 1}</span><h3 className="mt-3 font-semibold">{t}</h3><p className="mt-1 text-sm text-ink-soft">{d}</p></li>
          ))}
        </ol>
      </section>

      <section className="container-page mt-16 grid gap-4 md:grid-cols-3">
        {[["Why shop with KiteCommerce", "Clear totals before you pay, no surprise fees, and an order timeline that reflects what has really happened."],
          ["Trust and verification", "Suppliers are approved by our team before we use them. Products are reviewed and approved before they are listed."],
          ["Customer support", "Questions about an order? Open a support request and track the reply, or look up your order any time."]].map(([t, d]) => (
          <div key={t} className="card p-6"><h3 className="font-bold">{t}</h3><p className="mt-2 text-sm text-ink-soft">{d}</p></div>
        ))}
      </section>
    </>
  );
}
