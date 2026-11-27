import { titleCase } from "@/lib/format";

export function Alert({ kind = "error", children }: { kind?: "error" | "success" | "info"; children: React.ReactNode }) {
  const c = { error: "border-red-200 bg-red-50 text-red-800", success: "border-emerald-200 bg-emerald-50 text-emerald-800", info: "border-kite-200 bg-kite-50 text-kite-700" }[kind];
  return <div role={kind === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${c}`}>{children}</div>;
}

export function Skeleton({ className = "h-6 w-full" }: { className?: string }) {
  return <div className={`skeleton rounded-xl ${className}`} aria-hidden="true" />;
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
      <div className="mb-1 h-12 w-12 rounded-full bg-kite-50" />
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-sm text-sm text-ink-soft">{hint}</p>}
      {action}
    </div>
  );
}

const TONE: Record<string, string> = {
  paid: "bg-emerald-50 text-emerald-700", verified: "bg-emerald-50 text-emerald-700", completed: "bg-emerald-50 text-emerald-700",
  delivered: "bg-emerald-50 text-emerald-700", published: "bg-emerald-50 text-emerald-700", recently_verified: "bg-emerald-50 text-emerald-700", resolved: "bg-emerald-50 text-emerald-700",
  pending: "bg-amber-50 text-amber-700", awaiting_verification: "bg-amber-50 text-amber-700", verification_due: "bg-amber-50 text-amber-700",
  pending_approval: "bg-amber-50 text-amber-700", placed: "bg-kite-50 text-kite-700", open: "bg-kite-50 text-kite-700",
  cancelled: "bg-red-50 text-red-700", rejected: "bg-red-50 text-red-700", expired: "bg-red-50 text-red-700", suspended: "bg-red-50 text-red-700", unavailable: "bg-red-50 text-red-700",
};
export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${TONE[status] || "bg-slate-100 text-slate-700"}`}>{titleCase(status)}</span>;
}

export function PageTitle({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>{sub && <p className="mt-1 text-sm text-ink-soft">{sub}</p>}</div>
      {right}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className="block"><span className="label">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-ink-faint">{hint}</span>}</label>;
}
