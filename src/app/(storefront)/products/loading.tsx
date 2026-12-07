import { Card } from "@/components/ui/card";

export default function ProductsLoading() {
  return (
    <div
      className="mx-auto max-w-[1360px] space-y-8 px-4 py-8 sm:py-10 lg:px-6"
      aria-busy="true"
      aria-label="Loading appliances catalogue"
    >
      <div className="space-y-3 border-b border-line pb-6">
        <div className="h-3 w-36 animate-pulse rounded bg-subtle" />
        <div className="h-9 w-64 animate-pulse rounded bg-subtle" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-subtle" />
        <div className="flex flex-wrap gap-2 pt-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-8 w-24 animate-pulse rounded-full bg-subtle"
            />
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="hidden space-y-4 lg:col-span-3 lg:block">
          <Card className="space-y-3 p-4">
            <div className="h-5 w-28 animate-pulse rounded bg-subtle" />
            <div className="h-9 w-full animate-pulse rounded bg-subtle" />
            <div className="h-9 w-full animate-pulse rounded bg-subtle" />
            <div className="h-9 w-full animate-pulse rounded bg-subtle" />
          </Card>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-9 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="overflow-hidden p-3 sm:p-4">
              <div className="aspect-square w-full animate-pulse rounded-token-md bg-subtle sm:aspect-[4/3]" />
              <div className="mt-4 space-y-2.5">
                <div className="h-3 w-20 animate-pulse rounded bg-subtle" />
                <div className="h-5 w-full animate-pulse rounded bg-subtle" />
                <div className="h-6 w-28 animate-pulse rounded bg-subtle" />
                <div className="h-10 w-full animate-pulse rounded-token-md bg-subtle" />
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
