"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileMinus2,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react";
import {
  generateOrderInvoiceAction,
  issueCreditNoteAction,
  type BillingActionResult,
} from "@/app/(admin)/admin/billing/actions";
import {
  DOC_TYPE_SHORT_LABELS,
  formatInvoiceDateIST,
  type InvoiceRecord,
} from "@/lib/billing/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatINR } from "@/lib/utils";

const EMPTY: BillingActionResult = { error: null, success: null };

export function OrderInvoicePanel({
  orderId,
  orderStatus,
  invoices,
  canIssueCreditNote,
}: {
  orderId: string;
  orderStatus: string;
  invoices: InvoiceRecord[];
  canIssueCreditNote: boolean;
}) {
  const [showCreditForm, setShowCreditForm] = React.useState(false);
  const [creditKey, setCreditKey] = React.useState(() =>
    `cn-${orderId.slice(0, 8)}-${Date.now()}`
  );

  const [genState, genAction, isGenerating] = React.useActionState(
    generateOrderInvoiceAction,
    EMPTY
  );
  const [cnState, cnAction, isIssuingCn] = React.useActionState(
    issueCreditNoteAction,
    EMPTY
  );

  React.useEffect(() => {
    if (cnState.success) {
      setShowCreditForm(false);
      setCreditKey(`cn-${orderId.slice(0, 8)}-${Date.now()}`);
    }
  }, [cnState.success, orderId]);

  const primaryInvoice = invoices.find(
    (inv) => inv.status === "issued" && inv.docType !== "credit_note"
  );
  const failedAttempt = !primaryInvoice
    ? invoices.find((inv) => inv.status === "failed")
    : null;
  const creditNotes = invoices.filter(
    (inv) => inv.status === "issued" && inv.docType === "credit_note"
  );

  const totalCredited = creditNotes.reduce((sum, cn) => sum + cn.grandTotal, 0);
  const remainingCreditable = primaryInvoice
    ? Math.max(0, Math.round((primaryInvoice.grandTotal - totalCredited) * 100) / 100)
    : 0;

  return (
    <Card>
      <CardHeader className="border-b border-line pb-3">
        <CardTitle className="flex items-center justify-between gap-2 text-sm">
          <span className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <span>Invoice &amp; Billing</span>
          </span>
          {primaryInvoice && (
            <Badge variant="success">
              {DOC_TYPE_SHORT_LABELS[primaryInvoice.docType]}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3.5 pt-4 text-sm">
        {(genState.error || cnState.error) && (
          <div className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-2.5 text-xs text-status-danger">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{genState.error || cnState.error}</span>
          </div>
        )}
        {(genState.success || cnState.success) && (
          <div className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-2.5 text-xs text-status-success">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{genState.success || cnState.success}</span>
          </div>
        )}

        {!primaryInvoice ? (
          <div className="space-y-3">
            {failedAttempt && (
              <div className="rounded-token-md border border-status-danger/30 bg-status-danger-bg p-2.5 text-xs text-status-danger">
                <strong>Last generation failed:</strong>{" "}
                {failedAttempt.failureReason}
              </div>
            )}

            {orderStatus === "cancelled" ? (
              <p className="text-xs text-ink-secondary">
                No invoice was issued before this order was cancelled.
              </p>
            ) : (
              <form action={genAction} className="space-y-2.5">
                <input type="hidden" name="orderId" value={orderId} />
                <p className="text-xs text-ink-secondary">
                  Issue an immutable sequential bill / invoice for this order.
                </p>
                <Button
                  type="submit"
                  size="sm"
                  className="w-full"
                  disabled={isGenerating}
                >
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : failedAttempt ? (
                    <RefreshCw className="h-4 w-4" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  <span>
                    {failedAttempt
                      ? "Retry Generate Invoice"
                      : "Generate Bill / Invoice"}
                  </span>
                </Button>
              </form>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-token-md border border-line bg-canvas p-3">
              <p className="font-mono text-sm font-bold text-ink-primary">
                {primaryInvoice.invoiceNumber}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Issued {formatInvoiceDateIST(primaryInvoice.issuedAt)} ·{" "}
                <strong className="text-ink-primary">
                  {formatINR(primaryInvoice.grandTotal)}
                </strong>
              </p>
              {primaryInvoice.taxTotal > 0 && (
                <p className="mt-0.5 text-[11px] text-ink-secondary">
                  Taxable {formatINR(primaryInvoice.taxableSubtotal)} +{" "}
                  {primaryInvoice.isInterstate
                    ? `IGST ${formatINR(primaryInvoice.igstTotal)}`
                    : `CGST ${formatINR(primaryInvoice.cgstTotal)} + SGST ${formatINR(primaryInvoice.sgstTotal)}`}
                </p>
              )}
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button asChild size="sm" variant="primary" className="flex-1">
                  <a href={`/api/invoices/${primaryInvoice.id}/pdf?download=1`}>
                    <Download className="h-3.5 w-3.5" />
                    <span>Download PDF</span>
                  </a>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link
                    href={`/invoices/${primaryInvoice.id}/print`}
                    target="_blank"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print</span>
                  </Link>
                </Button>
              </div>
            </div>

            {/* Credit Notes List */}
            {creditNotes.length > 0 && (
              <div className="space-y-2 border-t border-line pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Issued Credit Notes ({creditNotes.length})
                </p>
                {creditNotes.map((cn) => (
                  <div
                    key={cn.id}
                    className="flex items-center justify-between gap-2 rounded-token-sm border border-line bg-surface px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-ink-primary">
                        {cn.invoiceNumber}
                      </p>
                      <p className="truncate text-[11px] text-ink-secondary">
                        −{formatINR(cn.grandTotal)} · {cn.creditNoteReason}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="ghost" className="h-7 px-2">
                      <a href={`/api/invoices/${cn.id}/pdf?download=1`}>
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Owner/Manager Issue Credit Note */}
            {canIssueCreditNote && remainingCreditable > 0 && (
              <div className="border-t border-line pt-3">
                {!showCreditForm ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() => setShowCreditForm(true)}
                  >
                    <FileMinus2 className="h-3.5 w-3.5" />
                    <span>Issue Credit Note</span>
                  </Button>
                ) : (
                  <form action={cnAction} className="space-y-2.5">
                    <input
                      type="hidden"
                      name="parentInvoiceId"
                      value={primaryInvoice.id}
                    />
                    <input type="hidden" name="orderId" value={orderId} />
                    <input type="hidden" name="idempotencyKey" value={creditKey} />

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-ink-primary">
                        Credit Amount (Max {formatINR(remainingCreditable)})
                      </label>
                      <Input
                        name="creditAmount"
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={remainingCreditable}
                        defaultValue={remainingCreditable}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-ink-primary">
                        Reason (Cancellation / Return / Price Revision)
                      </label>
                      <Input
                        name="reason"
                        placeholder="e.g. Order cancelled before dispatch"
                        required
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        variant="primary"
                        className="flex-1"
                        disabled={isIssuingCn}
                      >
                        {isIssuingCn && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>Confirm Credit Note</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowCreditForm(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
