import { Card } from "@/components/ui/card";

export default function AccountLoading() {
  return (
    <div
      className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:py-10 lg:px-6"
      aria-busy="true"
      aria-label="Loading account"
    >
      <div className="space-y-2 border-b border-line pb-5">
        <div className="h-3 w-32 animate-pulse rounded bg-subtle" />
        <div className="h-8 w-56 animate-pulse rounded bg-subtle" />
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="h-64 animate-pulse bg-subtle/40 lg:col-span-5" />
        <Card className="h-64 animate-pulse bg-subtle/40 lg:col-span-7" />
      </div>
    </div>
  );
}
