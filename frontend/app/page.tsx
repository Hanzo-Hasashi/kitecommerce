import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { serverGet, type Product } from "@/lib/api";

export const dynamic = "force-dynamic";

const STEPS = [
  ["We compare suppliers", "We check availability and compare the full cost across trusted suppliers."],
  ["You order with confidence", "See one clear price up front. We verify your payment before placing the order."],
  ["We source your tech", "Once availability is confirmed, we secure your item and prepare it for delivery or collection."],
  ["You follow every step", "Track your order from confirmation to the moment it reaches you."],
];

const FALLBACK_CATEGORIES = ["Phones", "Laptops", "Audio", "Accessories"];

function CategoryIcon({ name }: { name: string }) {
  const category = name.toLowerCase();
  if (category.includes("laptop") || category.includes("computer") || category.includes("tablet")) {
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="12" rx="1.5" /><path d="M2.5 19h19l-1.6-3H4.1L2.5 19Z" /></svg>;
  }
  if (category.includes("audio") || category.includes("head") || category.includes("sound")) {
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 13v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="12" width="4" height="7" rx="2" /><rect x="17" y="12" width="4" height="7" rx="2" /></svg>;
  }
  if (category.includes("accessor")) {
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M9 5V3h6v2M8 11h8m-8 4h5" /></svg>;
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>;
}

function HeroArtwork() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="hero-art-glow" />
      <div className="hero-art-orbit hero-art-orbit-one" />
      <div className="hero-art-orbit hero-art-orbit-two" />
      <div className="hero-laptop">
        <div className="hero-laptop-screen">
          <div className="hero-screen-bar"><span /><span /><span /></div>
          <div className="hero-screen-content">
            <div className="hero-screen-copy"><i /><i /><i /></div>
            <div className="hero-screen-product">
              <span className="hero-screen-camera" />
              <span className="hero-screen-shine" />
            </div>
          </div>
        </div>
        <div className="hero-laptop-base" />
      </div>
      <div className="hero-phone">
        <div className="hero-phone-screen">
          <span className="hero-phone-speaker" />
          <div className="hero-phone-image"><span className="hero-phone-camera" /></div>
          <span className="hero-phone-line hero-phone-line-long" />
          <span className="hero-phone-line" />
          <span className="hero-phone-button" />
        </div>
      </div>
      <div className="hero-float hero-float-check">
        <span className="hero-float-icon">✓</span>
        <span><b>Supplier verified</b><small>Before it gets listed</small></span>
      </div>
      <div className="hero-float hero-float-price">
        <span className="hero-price-icon">K</span>
        <span><small>No surprises</small><b>Clear price, up front</b></span>
      </div>
      <div className="hero-art-caption"><span className="hero-caption-dot" /> Good tech. Sourced with care.</div>
    </div>
  );
}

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
            <HeroArtwork />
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
              <span className={`home-category-icon home-category-icon-${index % 4}`}><CategoryIcon name={category.name} /></span>
              <span className="home-category-name">{category.name}</span>
              <span className="home-category-arrow" aria-hidden="true">↗</span>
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
                <h3>{list ? "We’re finding the right products for you." : "Our catalogue is taking a short break."}</h3>
                <p>{list ? "New products are carefully checked before they go live. Browse categories or check back soon." : "We couldn’t connect to the live catalogue just now. You can still explore how KiteCommerce works."}</p>
              </div>
              <Link href={list ? "/products" : "/how-it-works"} className="home-empty-link">{list ? "Browse products" : "How it works"} <span aria-hidden="true">→</span></Link>
            </div>
          )}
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
