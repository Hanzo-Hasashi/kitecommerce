import { Skeleton } from "@/components/ui";

export default function ProductLoading() {
  return (
    <div className="container-page product-page" role="status" aria-label="Loading product details">
      <Skeleton className="mb-5 h-5 max-w-sm" />
      <div className="grid gap-8 md:grid-cols-2">
        <Skeleton className="aspect-square" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-14" />
          <Skeleton className="h-44" />
        </div>
      </div>
      <span className="sr-only">Loading product details…</span>
    </div>
  );
}
