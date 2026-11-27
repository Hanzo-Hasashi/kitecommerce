import { ORDER_STEPS, stepIndex } from "@/lib/format";

export function Timeline({ status }: { status: string }) {
  if (status === "cancelled") return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">This order was cancelled.</p>;
  const idx = stepIndex(status);
  return (
    <ol className="space-y-0">
      {ORDER_STEPS.map(([key, label], i) => {
        const done = i <= idx, current = i === idx;
        return (
          <li key={key} className="relative flex gap-3 pb-5 last:pb-0">
            {i < ORDER_STEPS.length - 1 && <span className={`absolute left-[11px] top-6 h-full w-0.5 ${i < idx ? "bg-kite-600" : "bg-line"}`} aria-hidden="true" />}
            <span className={`z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? "bg-kite-600 text-white" : "border-2 border-line bg-white text-transparent"}`}>{done ? "✓" : "."}</span>
            <span className={`text-sm ${current ? "font-semibold text-kite-700" : done ? "text-ink" : "text-ink-faint"}`}>{label}{current && <span className="ml-2 badge bg-kite-50 text-kite-700">Current</span>}</span>
          </li>
        );
      })}
    </ol>
  );
}
