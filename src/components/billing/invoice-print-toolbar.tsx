"use client";

import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function InvoicePrintToolbar({
  invoiceId,
  invoiceNumber,
}: {
  invoiceId: string;
  invoiceNumber: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-token-lg border border-line bg-surface p-3.5 print:hidden">
      <div>
        <p className="font-mono text-sm font-bold text-ink-primary">
          {invoiceNumber}
        </p>
        <p className="text-xs text-ink-secondary">
          A4 Print-Ready View · Immutable Official Record
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Print / Save as PDF</span>
        </Button>
        <Button asChild size="sm" variant="outline">
          <a href={`/api/invoices/${invoiceId}/pdf?download=1`}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download PDF</span>
          </a>
        </Button>
      </div>
    </div>
  );
}
