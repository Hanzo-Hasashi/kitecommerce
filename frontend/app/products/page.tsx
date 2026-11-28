import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { Alert, Empty } from "@/components/ui";
import { serverGet, type Product } from "@/lib/api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Products" };

type SP = Record<string, string | undefined>;

export default async function Products({ searchParams }: { searchParams: SP }) {
  const params = new URLSearchParams();
  for (const k of ["q", "category_id", "brand", "condition", "min_price", "max_price", "sort", "page"]) if (searchParams[k]) params.set(k, searchParams[k]!);
  params.set("page_size", "12");
  const [data, cats] = await Promise.all([
    serverGet<{ total: number; page: number; page_size: number; items: Product[] }>(`/catalog/products?${params}`),
    serverGet<{ id: number; name: string; slug: string }[]>("/catalog/categories"),
  ]);
  const page = Number(searchParams.page || 1);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const hasCatalogFilters = ["q", "category_id", "brand", "condition", "min_price", "max_price"].some((key) => searchParams[key]);
  const link = (p: number) => { const n = new URLSearchParams(params); n.set("page", String(p)); n.delete("page_size"); return `/products?${n}`; };

  return (
    <div className="container-page products-page">
      <div className="products-heading">
        <div>
          <nav className="product-breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Shop</span></nav>
          <span className="home-kicker">Thoughtful tech, clearly priced</span>
          <h1>Explore the catalogue</h1>
          <p>Compare carefully sourced electronics, with current ZMW pricing and variants shown upfront.</p>
        </div>
        <div className="products-heading-note"><span>✓</span> Supplier price checked before you order</div>
      </div>
      {data && <div className="products-result-count">{data.total} product{data.total === 1 ? "" : "s"}{searchParams.q ? <> matching <strong>“{searchParams.q}”</strong></> : ""}</div>}
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <form method="get" className="card products-filter h-fit space-y-4 p-4" aria-label="Filters">
          <div><label className="label" htmlFor="q">Search</label><input id="q" name="q" defaultValue={searchParams.q} className="input" placeholder="Name, brand or model" /></div>
          <div><label className="label" htmlFor="category_id">Category</label>
            <select id="category_id" name="category_id" defaultValue={searchParams.category_id || ""} className="input"><option value="">All</option>{(cats ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div><label className="label" htmlFor="brand">Brand</label><input id="brand" name="brand" defaultValue={searchParams.brand} className="input" placeholder="e.g. Samsung" /></div>
          <div><label className="label" htmlFor="condition">Condition</label>
            <select id="condition" name="condition" defaultValue={searchParams.condition || ""} className="input"><option value="">Any</option><option value="new">New</option><option value="refurbished">Refurbished</option><option value="used">Used</option></select></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label" htmlFor="min_price">Min (K)</label><input id="min_price" name="min_price" type="number" min="0" defaultValue={searchParams.min_price} className="input" /></div>
            <div><label className="label" htmlFor="max_price">Max (K)</label><input id="max_price" name="max_price" type="number" min="0" defaultValue={searchParams.max_price} className="input" /></div>
          </div>
          <div><label className="label" htmlFor="sort">Sort by</label>
            <select id="sort" name="sort" defaultValue={searchParams.sort || "newest"} className="input"><option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></div>
          <button className="btn-primary w-full" type="submit">Apply filters</button>
          <Link href="/products" className="block text-center text-xs text-ink-soft underline">Clear all</Link>
        </form>
        <div>
          {!data ? <div className="products-state-card"><Alert>We couldn’t connect to the live catalogue. Check your connection and try again.</Alert><div className="products-state-actions"><Link href="/products" className="btn-secondary btn-sm">Try again</Link><Link href="/support?subject=Help%20me%20source%20a%20product" className="home-view-all">Ask us to source a product →</Link></div></div>
            : data.items.length === 0 ? <Empty
              title={hasCatalogFilters ? "No products match your filters" : "No products are listed just yet"}
              hint={hasCatalogFilters ? "Try removing a filter or searching for a different brand or model." : "We only list products after checking current supplier availability and pricing. Ask us to source the model you need."}
              action={<Link href={hasCatalogFilters ? "/products" : "/support?subject=Help%20me%20source%20a%20product"} className="btn-secondary btn-sm">{hasCatalogFilters ? "Reset filters" : "Request a product"}</Link>}
            />
            : <>
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">{data.items.map((p) => <ProductCard key={p.id} p={p} />)}</div>
              {pages > 1 && (
                <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pagination">
                  {page > 1 && <Link className="btn-secondary btn-sm" href={link(page - 1)}>Previous</Link>}
                  <span className="text-sm text-ink-soft">Page {page} of {pages}</span>
                  {page < pages && <Link className="btn-secondary btn-sm" href={link(page + 1)}>Next</Link>}
                </nav>
              )}
            </>}
        </div>
        <section className="products-source-cta">
          <div><span className="home-kicker">Can’t find your model?</span><h2>We can help source the right one.</h2><p>Tell us the model, specs or budget you have in mind. We’ll explain the options before you decide.</p></div>
          <Link href="/support?subject=Help%20me%20source%20a%20product" className="home-explore-button">Make a sourcing request <span aria-hidden="true">→</span></Link>
        </section>
      </div>
    </div>
  );
}
