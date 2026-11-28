const CATEGORY_IMAGES: Record<string, string> = {
  smartphones: "/images/smartphone.jpg",
  "feature-phones": "/images/smartphone.jpg",
  tablets: "/images/tablets.jpg",
  laptops: "/images/laptop.jpg",
  "phone-accessories": "/images/accessories.jpg",
  "computer-accessories": "/images/gaming.jpg",
  audio: "/images/headphones.jpg",
  headphones: "/images/headphones.jpg",
  gaming: "/images/gaming.jpg",
  wearables: "/images/watch.jpg",
};

export function categoryImage(slug: string, name = ""): string {
  const key = `${slug} ${name}`.toLowerCase();
  const exact = CATEGORY_IMAGES[slug.toLowerCase()];
  if (exact) return exact;
  if (/laptop|computer|macbook/.test(key)) return CATEGORY_IMAGES.laptops;
  if (/tablet|ipad/.test(key)) return CATEGORY_IMAGES.tablets;
  if (/audio|headphone|earphone|speaker/.test(key)) return CATEGORY_IMAGES.audio;
  if (/gaming|console|playstation/.test(key)) return CATEGORY_IMAGES.gaming;
  if (/watch|wearable/.test(key)) return CATEGORY_IMAGES.wearables;
  if (/accessor|charger|cable/.test(key)) return CATEGORY_IMAGES["phone-accessories"];
  return CATEGORY_IMAGES.smartphones;
}

export function productImage(name: string, categorySlug = ""): string {
  const key = `${categorySlug} ${name}`.toLowerCase();
  if (/laptop|computer|macbook|thinkpad/.test(key)) return CATEGORY_IMAGES.laptops;
  if (/tablet|ipad/.test(key)) return CATEGORY_IMAGES.tablets;
  if (/audio|headphone|earphone|airpod|speaker/.test(key)) return CATEGORY_IMAGES.audio;
  if (/gaming|console|playstation|xbox/.test(key)) return CATEGORY_IMAGES.gaming;
  if (/watch|wearable/.test(key)) return CATEGORY_IMAGES.wearables;
  return categoryImage(categorySlug, name);
}
