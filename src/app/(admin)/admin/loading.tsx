import { Card } from "@/components/ui/card";

export default function AdminLoading() {
  return (
    <div
      className="mx-auto max-w-6xl space-y-6"
      aria-busy="true"
      aria-label="Loading admin view"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="h-7 w-52 animate-pulse rounded bg-subtle" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-subtle" />
        </div>
        <div className="h-9 w-28 animate-pulse rounded-token-md bg-subtle" />
      </div>

      <Card className="space-y-3 p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="h-11 animate-pulse rounded-token-md bg-subtle md:col-span-5" />
          <div className="h-11 animate-pulse rounded-token-md bg-subtle md:col-span-3" />
          <div className="h-11 animate-pulse rounded-token-md bg-subtle md:col-span-2" />
          <div className="h-11 animate-pulse rounded-token-md bg-subtle md:col-span-2" />
        </div>
      </Card>

      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="flex items-center justify-between gap-4 p-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-48 animate-pulse rounded bg-subtle" />
              <div className="h-3.5 w-72 max-w-full animate-pulse rounded bg-subtle" />
            </div>
            <div className="h-9 w-24 animate-pulse rounded-token-md bg-subtle" />
          </Card>
        ))}
      </div>
    </div>
  );
}
