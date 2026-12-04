"use client";

import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-status-danger-bg text-status-danger">
        <AlertTriangle className="h-7 w-7" aria-hidden="true" />
      </span>
      <div className="max-w-md space-y-1.5">
        <h1 className="font-display text-2xl font-bold text-ink-primary">
          Something went wrong
        </h1>
        <p className="text-sm text-ink-secondary">
          This page could not be loaded right now. Check your internet
          connection and try again.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="accent" onClick={reset}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Try Again</span>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Back to Home</Link>
        </Button>
      </div>
    </div>
  );
}
