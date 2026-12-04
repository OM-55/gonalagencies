import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <p className="font-display text-5xl font-bold text-brand-primary">404</p>
      <div className="max-w-md space-y-1.5">
        <h1 className="font-display text-2xl font-bold text-ink-primary">
          Page not found
        </h1>
        <p className="text-sm text-ink-secondary">
          The product or category you are looking for may have been moved or
          removed.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Button asChild variant="accent">
          <Link href="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/search">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Search Appliances</span>
          </Link>
        </Button>
      </div>
    </div>
  );
}
