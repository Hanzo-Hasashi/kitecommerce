import Link from "next/link";
import { PageTitle } from "@/components/ui";
export const metadata = { title: "How it works" };
const S = [
  ["Supplier discovery", "We maintain a controlled list of suppliers: phone shops in Lusaka, Monze and Choma, and approved online sources. We do not scrape the internet for random listings."],
  ["Verification", "Our team verifies each supplier, checks the exact model, storage, RAM, colour and condition, and confirms the current price and availability."],
  ["Price comparison", "We compare the full cost of getting a phone to you: supplier price, transport and handling. A lower sticker price is not always the lower total."],
  ["Approval and listing", "A product is listed only after an administrator reviews and approves it. Unapproved products are never shown."],
  ["Your order", "You order at the listed price. We confirm the order once your payment is verified, not before."],
  ["Fulfilment", "We re-confirm with the supplier, buy the phone, prepare it, and deliver or hand it over for collection. Each step updates your order status."],
];
export default function How() {
  return (
    <div className="container-page max-w-3xl py-8">
      <PageTitle title="How KiteCommerce works" sub="We do not keep stock. We source your phone from checked suppliers after you order." />
      <ol className="space-y-3">{S.map(([t, d], i) => <li key={t} className="card flex gap-4 p-5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-kite-600 font-bold text-white">{i + 1}</span><div><h2 className="font-bold">{t}</h2><p className="mt-1 text-sm text-ink-soft">{d}</p></div></li>)}</ol>
      <p className="mt-6 text-sm text-ink-soft">Because supplier prices and availability can change, we re-verify before buying. Questions? <Link className="font-semibold text-kite-600" href="/support">Contact support</Link>.</p>
    </div>
  );
}
