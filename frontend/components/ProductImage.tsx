import { mediaUrl } from "@/lib/api";

export function ProductImage({ images, alt, className = "" }: { images: { key: string; alt: string; main: boolean }[]; alt: string; className?: string }) {
  const main = images.find((i) => i.main) || images[0];
  if (!main) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-br from-kite-50 to-white ${className}`} role="img" aria-label={`${alt}: photo coming soon`}>
        <div className="text-center text-ink-faint">
          <svg className="mx-auto h-10 w-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="7" y="2" width="10" height="20" rx="2.5" /><path d="M11 18.5h2" strokeLinecap="round" /></svg>
          <span className="mt-1 block text-xs">Photo coming soon</span>
        </div>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mediaUrl(main.key)} alt={main.alt || alt} loading="lazy" className={`object-contain ${className}`} />;
}
