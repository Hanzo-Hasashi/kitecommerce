import { beforeEach, describe, expect, it } from "vitest";

const store: Record<string, string> = {};
// @ts-expect-error minimal window stub for node test env
globalThis.window = { localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } }, dispatchEvent: () => true };
import { addToCart, clampQty, loadCart, removeFromCart, setQty } from "./cart";

describe("cart", () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; });
  it("clamps quantities", () => { expect(clampQty(0)).toBe(1); expect(clampQty(99)).toBe(10); expect(clampQty(NaN)).toBe(1); expect(clampQty(2.9)).toBe(2); });
  it("merges same variant", () => { addToCart(1); addToCart(1, 2); expect(loadCart()).toEqual([{ variant_id: 1, quantity: 3 }]); });
  it("never exceeds the max", () => { addToCart(1, 9); addToCart(1, 9); expect(loadCart()[0].quantity).toBe(10); });
  it("sets and removes", () => { addToCart(1); addToCart(2); setQty(2, 4); removeFromCart(1); expect(loadCart()).toEqual([{ variant_id: 2, quantity: 4 }]); });
  it("ignores corrupt storage", () => { store["kite_cart_v1"] = "{not json"; expect(loadCart()).toEqual([]); store["kite_cart_v1"] = JSON.stringify([{ variant_id: "x" }, { variant_id: 5, quantity: 50 }]); expect(loadCart()).toEqual([{ variant_id: 5, quantity: 10 }]); });
});
