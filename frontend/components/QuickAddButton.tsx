"use client";

import Link from "next/link";
import { useState } from "react";
import { addToCart } from "@/lib/cart";

export function QuickAddButton({ variantId, available }: { variantId?: number; available: boolean }) {
  const [added, setAdded] = useState(false);
  const [error, setError] = useState(false);

  if (!variantId || !available) return null;

  if (added) {
    return <Link href="/cart" className="product-card-added" aria-live="polite">Added · view cart <span aria-hidden="true">→</span></Link>;
  }

  return (
    <div>
      <button type="button" className="product-card-add" onClick={() => {
        try {
          addToCart(variantId);
          setAdded(true);
          setError(false);
        } catch {
          setError(true);
        }
      }}>
        Add to cart <span aria-hidden="true">+</span>
      </button>
      {error && <span className="product-card-error" role="alert">Couldn’t add item. Please try again.</span>}
    </div>
  );
}
