"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, PageTitle } from "@/components/ui";

export default function Track() {
  const router = useRouter();
  const [ref, setRef] = useState(""); const [email, setEmail] = useState("");
  return (
    <div className="container-page max-w-lg py-10">
      <PageTitle title="Track your order" sub="Enter your order reference and the email used at checkout." />
      <form className="card space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); router.push(`/order/${encodeURIComponent(ref.trim())}?email=${encodeURIComponent(email.trim())}`); }}>
        <Field label="Order reference"><input className="input" required value={ref} onChange={(e) => setRef(e.target.value)} placeholder="KC-XXXXXXXX" /></Field>
        <Field label="Email"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <button className="btn-primary w-full">Find my order</button>
      </form>
    </div>
  );
}
