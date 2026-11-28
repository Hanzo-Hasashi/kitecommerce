import Link from "next/link";
import Image from "next/image";
import { ProductCard } from "@/components/ProductCard";
import { serverGet, type Product } from "@/lib/api";
import { categoryImage } from "@/lib/catalogVisuals";

export const dynamic = "force-dynamic";

const STEPS = [
  ["We compare suppliers", "We check availability and compare the full cost across trusted suppliers."],
  ["You order with confidence", "See one clear price up front. We verify your payment before placing the order."],
  ["We source your tech", "Once availability is confirmed, we secure your item and prepare it for delivery or collection."],
  ["You follow every step", "Track your order from confirmation to the moment it reaches you."],
];

const FALLBACK_CATEGORIES = ["Phones", "Laptops", "Audio", "Accessories"];

export default async function Home() {
  const [list, cats] = await Promise.all([
    serverGet<{ items: Product[] }>("/catalog/products?page_size=8&sort=newest"),
    serverGet<{ id: number; name: string; slug: string }[]>("/catalog/categories"),
  ]);
  const products = list?.items ?? [];
  const categories = cats?.length ? cats : FALLBACK_CATEGORIES.map((name) => ({ id: 0, name, slug: name.toLowerCase() }));

  return (
    <>
      <section className="home-hero">
        <div className="container-page">
          <div className="home-hero-grid">
            <div className="home-hero-copy">
              <div className="home-eyebrow"><span className="home-eyebrow-dot" /> A smarter way to shop in Zambia</div>
              <h1>Discover. Compare.<br /><span>Shop with confidence.</span></h1>
              <p className="home-hero-description">Quality tech, sourced from trusted suppliers. Find the right device at a fair price, with a real person in your corner.</p>
              <form className="home-search" action="/products" role="search">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
                <input type="search" name="q" aria-label="Search products" placeholder="Search phones, laptops, accessories..." />
                <button type="submit" aria-label="Search">Search</button>
              </form>
              <div className="home-hero-actions">
                <Link href="/products" className="home-explore-button">Explore products <span aria-hidden="true">→</span></Link>
                <Link href="/how-it-works" className="home-process-link">How it works <span aria-hidden="true">↗</span></Link>
              </div>
              <div className="home-trust-row">
                <span><i>✓</i> Verified suppliers</span>
                <span><i>✓</i> Prices in ZMW</span>
                <span><i>✓</i> Order tracking</span>
              </div>
            </div>
            <div className="hero-photo-stage">
              <Image src="/images/team-office.jpg" alt="People comparing electronics together" fill priority sizes="(max-width: 680px) 100vw, (max-width: 1024px) 46vw, 520px" className="hero-photo" />
              <div className="hero-photo-shade" />
              <div className="hero-photo-copy">
                <span>Good tech. Sourced with care.</span>
                <strong>Find the right fit.<br />We’ll help with the rest.</strong>
              </div>
              <div className="hero-photo-proof"><span aria-hidden="true">✓</span><span><b>Clear prices</b><small>Before you place an order</small></span></div>
              <div className="hero-photo-location">Lusaka <i /> Monze <i /> Choma</div>
            </div>
          </div>
          <div className="home-benefits">
            <div className="home-benefit">
              <span className="home-benefit-icon">01</span>
              <span><b>Trusted sourcing</b><small>Suppliers checked by our team</small></span>
            </div>
            <div className="home-benefit">
              <span className="home-benefit-icon">02</span>
              <span><b>Transparent pricing</b><small>Know the total before you order</small></span>
            </div>
            <div className="home-benefit">
              <span className="home-benefit-icon">03</span>
              <span><b>Human support</b><small>Real help when you need it</small></span>
            </div>
          </div>
        </div>
      </section>

      <section className="container-page home-section home-categories">
        <div className="home-section-heading">
          <div><span className="home-kicker">Find your next favourite</span><h2>Shop by category</h2></div>
          <Link href="/products" className="home-view-all">Browse everything <span aria-hidden="true">→</span></Link>
        </div>
        <div className="home-category-grid">
          {categories.slice(0, 6).map((category, index) => (
            <Link key={category.id || category.slug} href={category.id ? `/products?category_id=${category.id}` : `/products?q=${encodeURIComponent(category.name)}`} className="home-category-card">
              <span className="home-category-image">
                <Image src={categoryImage(category.slug, category.name)} alt="" fill sizes="(max-width: 680px) 50vw, 25vw" className="home-category-photo" />
              </span>
              <span className="home-category-copy"><span className="home-category-name">{category.name}</span><span className="home-category-link">Explore category <span aria-hidden="true">→</span></span></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-products-section">
        <div className="container-page home-section">
          <div className="home-section-heading">
            <div><span className="home-kicker">Considered picks, fair prices</span><h2>Latest arrivals</h2><p>Every item is reviewed before it reaches the shop.</p></div>
            <Link href="/products" className="home-view-all">See all products <span aria-hidden="true">→</span></Link>
          </div>
          {products.length ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{products.map((product) => <ProductCard key={product.id} p={product} />)}</div>
          ) : (
            <div className="home-catalogue-empty">
              <span className="home-empty-sparkle" aria-hidden="true">✳</span>
              <div>
                <h3>{list ? "New products are being carefully checked." : "Our live catalogue is temporarily unavailable."}</h3>
                <p>{list ? "We only publish a product once the supplier, price and availability have been reviewed. Explore a category or ask us to source a specific model." : "Our product service didn’t respond. Try again shortly, or tell us what you’re looking for and our team can help."}</p>
              </div>
              <Link href={list ? "/products" : "/support?subject=Catalogue%20help"} className="home-empty-link">{list ? "Browse products" : "Contact our team"} <span aria-hidden="true">→</span></Link>
            </div>
          )}
        </div>
      </section>

      <section className="container-page home-source-banner">
        <div className="home-source-photo">
          <Image src="/images/team-lifestyle.jpg" alt="" fill sizes="(max-width: 680px) 100vw, 44vw" className="home-source-image" />
          <div className="home-source-shade" />
          <span className="home-source-photo-label">Better choices start with good advice</span>
        </div>
        <div className="home-source-copy">
          <span className="home-kicker">Need something specific?</span>
          <h2>Tell us what you’re looking for.</h2>
          <p>Share the model, specs or budget you have in mind. We’ll help you understand the sourcing options before you decide.</p>
          <Link href="/support?subject=Help%20me%20source%20a%20product" className="home-source-button">Ask us to source it <span aria-hidden="true">→</span></Link>
          <span className="home-source-footnote">No pressure to order. We’ll explain the next steps first.</span>
        </div>
      </section>

      <section className="container-page home-section home-sourcing">
        <div className="home-section-heading">
          <div><span className="home-kicker">A better way to buy</span><h2>From search to your doorstep</h2><p>We take the guesswork out of sourcing your next device.</p></div>
          <Link href="/how-it-works" className="home-view-all">Learn more <span aria-hidden="true">→</span></Link>
        </div>
        <ol className="home-steps">
          {STEPS.map(([title, detail], index) => (
            <li className="home-step-card" key={title}>
              <span className="home-step-number">0{index + 1}</span>
              <span className="home-step-line" aria-hidden="true" />
              <h3>{title}</h3>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container-page home-bottom-cta">
        <div><span className="home-kicker">Shopping should feel simple</span><h2>Good tech is closer than you think.</h2><p>Start with a search. We’ll take it from there.</p></div>
        <Link href="/products" className="home-explore-button">Find your next device <span aria-hidden="true">→</span></Link>
      </section>
    </>
  );
}
