import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyBox } from "@/components/BuyBox";
import { ProductCard } from "@/components/ProductCard";
import { ProductGallery } from "@/components/ProductGallery";
import { serverGet, serverGetState, type Product } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const product = await serverGet<Product>(`/catalog/products/${params.slug}`);
  return { title: product ? product.name : "Product" };
}

export default async function ProductPage({ params }: { params: { slug: string } }) {
  const result = await serverGetState<Product>(`/catalog/products/${params.slug}`);
  if (result.status === "not_found") notFound();
  if (result.status !== "ok") {
    return (
      <div className="container-page product-unavailable-state">
        <div className="product-unavailable-icon" aria-hidden="true">↻</div>
        <span className="home-kicker">Product details</span>
        <h1>We can’t load this product right now.</h1>
        <p>Our catalogue service is temporarily unavailable. Your cart and account remain safe—please try again shortly.</p>
        <div><Link href={`/products/${params.slug}`} className="btn-primary">Try again</Link><Link href="/products" className="btn-secondary">Browse products</Link></div>
      </div>
    );
  }
  const product = result.data;

  const [related, reviews] = await Promise.all([
    serverGet<{ items: Product[] }>(`/catalog/products?category_id=${product.category_id}&page_size=5`),
    serverGet<{ count: number; average: number | null; reviews: { rating: number; body: string }[] }>(`/catalog/products/${product.slug}/reviews`),
  ]);
  const relatedProducts = (related?.items ?? []).filter((item) => item.id !== product.id).slice(0, 4);
  const availability = product.variants.some((variant) => variant.availability === "available_to_source" || (!variant.availability && !!variant.price));

  return (
    <div className="container-page product-page">
      <nav className="product-breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link><span aria-hidden="true">/</span>
        <Link href="/products">Products</Link><span aria-hidden="true">/</span>
        {product.category_name && <><Link href={`/products?category_id=${product.category_id}`}>{product.category_name}</Link><span aria-hidden="true">/</span></>}
        <span aria-current="page">{product.name}</span>
      </nav>

      <div className="product-detail-layout">
        <ProductGallery images={product.images} name={product.name} categorySlug={product.category_slug} />
        <section className="product-detail-info" aria-labelledby="product-title">
          <div className="product-detail-badges">
            <span className="product-detail-category">{product.category_name || product.brand}</span>
            <span className={`product-detail-availability ${availability ? "is-ready" : "needs-check"}`}><i aria-hidden="true" />{availability ? "Available to source" : "Price & availability check"}</span>
          </div>
          <p className="product-detail-brand">{product.brand}</p>
          <h1 id="product-title">{product.name}</h1>
          <p className="product-detail-model">Model {product.model}</p>
          {reviews?.count ? (
            <div className="product-detail-rating" aria-label={`${reviews.average} out of 5 from ${reviews.count} verified purchases`}>
              <span aria-hidden="true">★</span><strong>{reviews.average}</strong><span>{reviews.count} verified purchase review{reviews.count === 1 ? "" : "s"}</span>
            </div>
          ) : <p className="product-detail-rating product-rating-new"><span aria-hidden="true">✦</span> Carefully reviewed before it is listed</p>}

          <div className="product-buy-panel">
            <BuyBox product={product} />
            <p className="product-buy-reassurance"><span aria-hidden="true">✓</span> No charge until you choose to place an order. Supplier price is checked again before purchase.</p>
          </div>

          <div className="product-assurances">
            <div><span className="product-assurance-icon">01</span><span><b>Clear total</b><small>Delivery shown at checkout</small></span></div>
            <div><span className="product-assurance-icon">02</span><span><b>Sourced for you</b><small>No warehouse stock claims</small></span></div>
            <div><span className="product-assurance-icon">03</span><span><b>Real support</b><small>Questions before you order?</small></span></div>
          </div>
          <Link href="/support" className="product-ask-link">Ask about this product <span aria-hidden="true">→</span></Link>
        </section>
      </div>

      <div className="product-detail-sections">
        <section className="product-info-card">
          <span className="home-kicker">Product overview</span>
          <h2>About this {product.category_name?.toLowerCase() || "product"}</h2>
          <p>{product.description || `Explore the ${product.name} from ${product.brand}. Our team confirms current supplier availability and the final price before you commit to an order.`}</p>
        </section>
        <section className="product-info-card">
          <span className="home-kicker">At a glance</span>
          <h2>Specifications</h2>
          <dl className="product-spec-list">
            <div><dt>Brand</dt><dd>{product.brand}</dd></div>
            <div><dt>Model</dt><dd>{product.model}</dd></div>
            {Object.entries(product.specs || {}).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}
          </dl>
        </section>
        <section className="product-delivery-card">
          <div><span className="home-kicker">The KiteCommerce difference</span><h2>Know what happens next.</h2><p>{product.sourcing_note} If the current supplier offer changes, we’ll tell you before asking you to proceed.</p></div>
          <ol>
            <li><span>1</span>Choose your product and variant</li>
            <li><span>2</span>Review delivery and payment options</li>
            <li><span>3</span>We verify payment and reconfirm sourcing</li>
          </ol>
          <p className="product-policy-note">Delivery availability and fees depend on your location. See our <Link href="/terms">terms and policies</Link>.</p>
        </section>
        {reviews?.reviews?.length ? (
          <section className="product-info-card product-reviews-card">
            <span className="home-kicker">From verified customers</span><h2>Customer reviews</h2>
            {reviews.reviews.map((review, index) => <blockquote key={`${review.rating}-${index}`}><span aria-label={`${review.rating} out of 5`}>{"★".repeat(review.rating)}</span><p>{review.body}</p></blockquote>)}
          </section>
        ) : null}
      </div>

      {relatedProducts.length > 0 && (
        <section className="product-related">
          <div className="home-section-heading"><div><span className="home-kicker">More to explore</span><h2>Similar products</h2></div><Link href={`/products?category_id=${product.category_id}`} className="home-view-all">View category <span aria-hidden="true">→</span></Link></div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{relatedProducts.map((item) => <ProductCard key={item.id} p={item} />)}</div>
        </section>
      )}
    </div>
  );
}
