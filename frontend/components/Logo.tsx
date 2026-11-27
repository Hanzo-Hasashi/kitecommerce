export function KiteMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 3 42 20 24 45 6 20 24 3Z" fill="#0B57F5" />
      <path d="M24 3 42 20 24 25 6 20 24 3Z" fill="#3D82FF" />
      <path d="M24 25 24 45 6 20 24 25Z" fill="#0846C7" />
      <path d="M24 45c0 0 4 -4 2 -7s-5 -1 -3 -4" stroke="#0A1633" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Logo({ light = false, size = 32 }: { light?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <KiteMark size={size} />
      <span className={`text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-navy-900"}`}>
        Kite<span className={light ? "text-kite-200" : "text-kite-600"}>Commerce</span>
      </span>
    </span>
  );
}
