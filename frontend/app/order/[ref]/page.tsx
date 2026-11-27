"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { OrderView } from "@/components/OrderView";
import { PageTitle } from "@/components/ui";

function Inner({ reference }: { reference: string }) {
  const sp = useSearchParams();
  return <OrderView reference={reference} email={sp.get("email") || undefined} justPlaced={sp.get("placed") === "1"} />;
}
export default function OrderPage({ params }: { params: { ref: string } }) {
  return <div className="container-page py-8"><PageTitle title="Your order" /><Suspense><Inner reference={params.ref} /></Suspense></div>;
}
