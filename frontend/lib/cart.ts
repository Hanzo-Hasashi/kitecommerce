export type CartItem = { variant_id: number; quantity: number };
const KEY = "kite_cart_v1";
export const MAX_QTY = 10;

export function clampQty(q: number): number {
  if (!Number.isFinite(q)) return 1;
  return Math.min(MAX_QTY, Math.max(1, Math.floor(q)));
}

export function loadCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((i) => Number.isInteger(i?.variant_id)).map((i) => ({ variant_id: i.variant_id, quantity: clampQty(i.quantity) }));
  } catch { return []; }
}

export function saveCart(items: CartItem[]): void {
  window.localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event("kite-cart"));
}

export function addToCart(variantId: number, qty = 1): CartItem[] {
  const items = loadCart();
  const hit = items.find((i) => i.variant_id === variantId);
  if (hit) hit.quantity = clampQty(hit.quantity + qty); else items.push({ variant_id: variantId, quantity: clampQty(qty) });
  saveCart(items);
  return items;
}

export function setQty(variantId: number, qty: number): CartItem[] {
  const items = loadCart().map((i) => (i.variant_id === variantId ? { ...i, quantity: clampQty(qty) } : i));
  saveCart(items);
  return items;
}

export function removeFromCart(variantId: number): CartItem[] {
  const items = loadCart().filter((i) => i.variant_id !== variantId);
  saveCart(items);
  return items;
}

export function clearCart(): void { saveCart([]); }
