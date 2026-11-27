/** Business details. Payment instructions are configured via env so nothing is invented in code. */
export const SITE = {
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@kitecommerce.example",
  supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || "",
  payment: {
    mobile_money: process.env.NEXT_PUBLIC_MOBILE_MONEY_INSTRUCTIONS || "",
    bank_transfer: process.env.NEXT_PUBLIC_BANK_INSTRUCTIONS || "",
    cash_on_collection: "Pay in person when you collect. Collection is arranged after we confirm your order.",
  } as Record<string, string>,
};
export const PAYMENT_LABELS: Record<string, string> = { mobile_money: "Mobile money", bank_transfer: "Bank transfer", cash_on_collection: "Cash on collection" };
