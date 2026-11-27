export function money(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  const n = typeof v === "string" ? Number(v) : v;
  return "K" + n.toLocaleString("en-ZM", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function specLine(v: { storage_gb?: number | null; ram_gb?: number | null; colour?: string; condition?: string }): string {
  return [v.ram_gb ? `${v.ram_gb}GB RAM` : "", v.storage_gb ? `${v.storage_gb}GB` : "", v.colour, v.condition]
    .filter(Boolean).join(" · ");
}

export const ORDER_STEPS = [
  ["placed", "Order placed"], ["confirmed", "Order confirmed"], ["supplier_verification", "Supplier verification"],
  ["reserved", "Product reserved"], ["procurement", "Procurement in progress"], ["ready_for_dispatch", "Ready for dispatch"],
  ["dispatched", "Dispatched"], ["delivered", "Delivered"], ["completed", "Completed"],
] as const;

export function stepIndex(status: string): number {
  return ORDER_STEPS.findIndex(([k]) => k === status);
}

export function titleCase(s: string): string {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
