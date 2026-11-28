"use client";

import Image from "next/image";
import { useState } from "react";
import { mediaUrl } from "@/lib/api";
import { productImage } from "@/lib/catalogVisuals";

type GalleryImage = { key: string; alt: string; main: boolean };

export function ProductGallery({ images, name, categorySlug }: { images: GalleryImage[]; name: string; categorySlug?: string }) {
  const [active, setActive] = useState(() => Math.max(0, images.findIndex((image) => image.main)));
  const image = images[active];

  return (
    <div className="product-gallery">
      <div className={`product-gallery-main ${image ? "" : "is-representative"}`}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(image.key)} alt={image.alt || name} fetchPriority="high" className="product-gallery-photo" />
        ) : (
          <Image src={productImage(name, categorySlug)} alt={`${name}, representative category photograph`} fill sizes="(max-width: 768px) 100vw, 50vw" priority className="product-gallery-photo" />
        )}
        {!image && <span className="product-image-label">Representative photo</span>}
      </div>
      {images.length > 1 && (
        <div className="product-gallery-thumbnails" role="group" aria-label="Product images">
          {images.map((item, index) => (
            <button type="button" key={item.key} aria-label={`View image ${index + 1} of ${images.length}`} aria-pressed={index === active}
              onClick={() => setActive(index)} className={`product-gallery-thumbnail ${index === active ? "is-active" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(item.key)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {!image && <p className="product-gallery-note">Illustrative category image. Confirm exact colour and finish with our team.</p>}
    </div>
  );
}
