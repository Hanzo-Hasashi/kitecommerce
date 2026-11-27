import { PageTitle } from "@/components/ui";
export const metadata = { title: "FAQ" };
const Q = [
  ["Do you keep phones in stock?", "No. We source each phone from a verified supplier after you order and pay. That is how we keep prices competitive."],
  ["When is my order confirmed?", "After we have verified your payment. Submitting a payment reference does not confirm an order by itself."],
  ["How do I pay?", "Choose mobile money, bank transfer or cash on collection at checkout. Payment instructions are shown on your order page; we verify every payment manually."],
  ["How much is delivery?", "It depends on your town (Lusaka, Monze or Choma at the moment). The fee is shown at checkout before you confirm."],
  ["Can I track my order?", "Yes. Your order page shows each stage as our team completes it. We do not provide live GPS tracking."],
  ["What if the supplier no longer has the phone?", "We tell you straight away and either offer an equivalent option or cancel and refund a verified payment."],
  ["What about returns and warranty?", "Our terms and policies describe exactly what we offer. We only promise what we have agreed with suppliers."],
];
export default function FAQ() {
  return <div className="container-page max-w-3xl py-8"><PageTitle title="Frequently asked questions" /><div className="space-y-3">{Q.map(([q, a]) => <details key={q} className="card p-5"><summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-2 text-sm text-ink-soft">{a}</p></details>)}</div></div>;
}
