import { Skeleton } from "@/components/ui";

export default function ProductsLoading() {
  return (
    <div className="container-page products-page" role="status" aria-label="Loading products">
      <Skeleton className="mb-6 h-36" />
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <Skeleton className="h-[420px]" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => <Skeleton className="aspect-[3/4]" key={index} />)}
        </div>
      </div>
      <span className="sr-only">Loading product catalogue…</span>
    </div>
  );
}
