"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Alert } from "@/components/ui";
import { api } from "@/lib/api";

function Inner() {
  const token = useSearchParams().get("token") || "";
  const [m, setM] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => { api("/auth/verify-email", { body: { token }, auth: false }).then(() => setM({ ok: true, t: "Your email is verified." })).catch((e) => setM({ ok: false, t: e.message })); }, [token]);
  return m ? <Alert kind={m.ok ? "success" : "error"}>{m.t}</Alert> : <p className="text-sm text-ink-soft">Verifying…</p>;
}
export default function Verify() { return <div className="container-page max-w-md py-12"><Suspense><Inner /></Suspense></div>; }
