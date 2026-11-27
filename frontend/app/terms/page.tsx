import { PageTitle } from "@/components/ui";
export const metadata = { title: "Terms and policies" };
export default function Terms() {
  return (
    <div className="container-page max-w-3xl py-8">
      <PageTitle title="Terms and policies" sub="Draft for owner review. Have these checked by a qualified person before launch." />
      <div className="card space-y-5 p-6 text-sm text-ink-soft">
        <section><h2 className="font-bold text-ink">Orders and payment</h2><p>An order is confirmed only after we verify payment. A payment reference submitted by a customer is a claim, not proof. If we cannot verify it we will contact you.</p></section>
        <section><h2 className="font-bold text-ink">Sourcing</h2><p>We source products from suppliers after you order. If a supplier can no longer fulfil your item we will tell you promptly, offer an alternative, or cancel and refund any verified payment.</p></section>
        <section><h2 className="font-bold text-ink">Delivery and collection</h2><p>Delivery fees and estimated times are shown at checkout and depend on your town. Estimates are not guarantees.</p></section>
        <section><h2 className="font-bold text-ink">Returns, refunds and warranty</h2><p>[OWNER TO COMPLETE: state the return window, refund method and any warranty actually agreed with suppliers.] Until completed, no warranty or return promise is made beyond what the law requires.</p></section>
        <section><h2 className="font-bold text-ink">Privacy</h2><p>We use your details to fulfil orders and provide support. We do not sell your data and we never store card details.</p></section>
      </div>
    </div>
  );
}
