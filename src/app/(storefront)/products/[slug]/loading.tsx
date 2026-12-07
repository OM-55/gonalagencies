import { Card } from "@/components/ui/card";

export default function ProductDetailLoading() {
  return (
    <div
      className="mx-auto max-w-[1360px] space-y-8 px-4 py-8 sm:py-10 lg:px-6"
      aria-busy="true"
      aria-label="Loading product details"
    >
      <div className="h-4 w-56 animate-pulse rounded bg-subtle" />

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          <div className="aspect-[4/3] w-full animate-pulse rounded-token-lg bg-subtle" />
          <div className="flex gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-16 w-16 animate-pulse rounded-token-sm bg-subtle"
              />
            ))}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-6">
          <div className="h-4 w-28 animate-pulse rounded bg-subtle" />
          <div className="h-9 w-full animate-pulse rounded bg-subtle" />
          <Card className="space-y-3 p-5">
            <div className="h-8 w-40 animate-pulse rounded bg-subtle" />
            <div className="h-4 w-48 animate-pulse rounded bg-subtle" />
            <div className="h-12 w-full animate-pulse rounded-token-md bg-subtle" />
          </Card>
          <div className="grid grid-cols-2 gap-3">
            <div className="h-20 animate-pulse rounded-token-md bg-subtle" />
            <div className="h-20 animate-pulse rounded-token-md bg-subtle" />
          </div>
        </div>
      </div>
    </div>
  );
}
