import Image from "next/image";
import { mediaUrl } from "@/lib/api";
import { productImage } from "@/lib/catalogVisuals";

export function ProductImage({ images, alt, className = "", categorySlug = "" }: {
  images: { key: string; alt: string; main: boolean }[];
  alt: string;
  className?: string;
  categorySlug?: string;
}) {
  const main = images.find((i) => i.main) || images[0];
  if (!main) {
    return (
      <div className={`product-image-fallback ${className}`} role="img" aria-label={`${alt}, representative category photograph`}>
        <Image src={productImage(alt, categorySlug)} alt="" fill sizes="(max-width: 680px) 50vw, (max-width: 1024px) 33vw, 25vw" className="product-image-fallback-photo" />
        <span className="product-image-label">Representative photo</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mediaUrl(main.key)} alt={main.alt || alt} loading="lazy" decoding="async" className={`object-contain ${className}`} />;
}
