import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { requireCustomerSession } from "@/lib/auth/customer";
import { getCustomerAfterSalesHub } from "@/lib/after-sales/server";
import {
  REFUND_STATUS_LABELS,
  RETURN_REASON_LABELS,
  RETURN_STATUS_META,
  SERVICE_STATUS_META,
  WARRANTY_CLAIM_STATUS_META,
  WARRANTY_TYPE_LABELS,
} from "@/lib/after-sales/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Warranties, Returns & Installations | My Account",
  robots: { index: false, follow: false },
};

export default async function CustomerAfterSalesPage() {
  const session = await requireCustomerSession("/account/after-sales");
  const hub = await getCustomerAfterSalesHub(session.userId);

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 px-4 py-8 sm:py-10 lg:px-6">
      <div className="space-y-2 border-b border-line pb-5">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link href="/" className="hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href="/account" className="hover:text-brand-primary">
            My Account
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-semibold text-ink-primary">
            Warranties, Returns &amp; Installations
          </span>
        </nav>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-ink-primary sm:text-3xl">
              My Warranties, Returns &amp; Installations
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              View appliance warranty coverage, track return/replacement status,
              and check technician visit updates.
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/account/orders">Open My Orders</Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/account">
                <ArrowLeft className="h-4 w-4" />
                <span>Account</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Warranties */}
      <Card>
        <CardHeader className="border-b border-line pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-brand-primary" />
            <span>My Appliance Warranties ({hub.warranties.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-4 text-sm">
          {hub.warranties.length === 0 ? (
            <p className="text-xs text-ink-secondary">
              Warranty cards appear automatically after your appliance order is
              delivered or picked up from Gonal Showroom, Sakoli.
            </p>
          ) : (
            hub.warranties.map((wr) => (
              <div
                key={wr.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-token-md border border-line bg-canvas p-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-ink-primary">
                      {wr.warrantyNumber}
                    </span>
                    <Badge variant="info">
                      {WARRANTY_TYPE_LABELS[wr.warrantyType]}
                    </Badge>
                    {wr.invoiceNumberSnapshot && (
                      <span className="font-mono text-ink-secondary">
                        Invoice {wr.invoiceNumberSnapshot}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-ink-primary">
                    {wr.productTitleSnapshot}
                  </p>
                  <p className="text-ink-secondary">
                    {wr.endDate
                      ? `Valid: ${wr.startDate} → ${wr.endDate} (${wr.durationMonths} months)`
                      : `Started: ${wr.startDate} (Duration per brand warranty card)`}
                    {wr.warrantyProvider ? ` · ${wr.warrantyProvider}` : ""}
                    {wr.serialNumber ? ` · S/N ${wr.serialNumber}` : ""}
                  </p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/account/orders/${wr.orderNumberSnapshot}`}>
                    View Order &amp; Claim
                  </Link>
                </Button>
              </div>
            ))
          )}

          {hub.warrantyClaims.length > 0 && (
            <div className="space-y-2 border-t border-line pt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                Warranty Claims ({hub.warrantyClaims.length})
              </p>
              {hub.warrantyClaims.map((c) => (
                <div
                  key={c.id}
                  className="rounded-token-sm border border-line bg-surface p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold">{c.claimNumber}</span>
                    <Badge variant={WARRANTY_CLAIM_STATUS_META[c.status].variant}>
                      {WARRANTY_CLAIM_STATUS_META[c.status].label}
                    </Badge>
                    {c.brandServiceRef && (
                      <span className="font-mono text-ink-secondary">
                        Brand Ref: {c.brandServiceRef}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-ink-primary">{c.issueDescription}</p>
                  {c.resolutionNote && (
                    <p className="mt-1 font-medium text-brand-primary">
                      Showroom Update: {c.resolutionNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Returns & Replacements */}
      <Card>
        <CardHeader className="border-b border-line pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <RotateCcw className="h-4 w-4 text-brand-primary" />
            <span>Returns &amp; Replacements ({hub.returns.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-4 text-xs">
          {hub.returns.length === 0 ? (
            <p className="text-ink-secondary">
              No return or replacement requests submitted. To submit one, open a
              delivered order in{" "}
              <Link
                href="/account/orders"
                className="font-semibold text-brand-primary underline"
              >
                My Orders
              </Link>
              .
            </p>
          ) : (
            hub.returns.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-token-md border border-line bg-canvas p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-ink-primary">
                      {r.returnNumber}
                    </span>
                    <Badge variant={RETURN_STATUS_META[r.status].variant}>
                      {RETURN_STATUS_META[r.status].label}
                    </Badge>
                    {r.refundStatus !== "not_applicable" && (
                      <Badge variant="subtle">
                        {REFUND_STATUS_LABELS[r.refundStatus]}
                        {r.refundAmount > 0
                          ? ` (${formatINR(r.refundAmount)})`
                          : ""}
                      </Badge>
                    )}
                  </div>
                  <p className="font-semibold text-ink-primary">
                    {r.productTitleSnapshot} (Qty {r.quantity}) ·{" "}
                    {RETURN_REASON_LABELS[r.reasonCode]}
                  </p>
                  {r.customerVisibleNote && (
                    <p className="font-medium text-brand-primary">
                      Showroom Update: {r.customerVisibleNote}
                    </p>
                  )}
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/account/orders/${r.orderNumberSnapshot}`}>
                    View Order
                  </Link>
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Installations & Service */}
      <Card>
        <CardHeader className="border-b border-line pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Wrench className="h-4 w-4 text-brand-primary" />
            <span>Installation &amp; Service Visits ({hub.serviceRequests.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-4 text-xs">
          {hub.serviceRequests.length === 0 ? (
            <p className="text-ink-secondary">
              No installation or service visits booked yet. Book directly from
              any order page.
            </p>
          ) : (
            hub.serviceRequests.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-token-md border border-line bg-canvas p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-ink-primary">
                      {s.requestNumber}
                    </span>
                    <Badge variant={SERVICE_STATUS_META[s.status].variant}>
                      {SERVICE_STATUS_META[s.status].label}
                    </Badge>
                    <Badge variant="subtle">
                      {s.serviceFee === 0 ? "Free" : formatINR(s.serviceFee)}
                    </Badge>
                  </div>
                  <p className="font-semibold text-ink-primary">
                    {s.productTitleSnapshot}
                  </p>
                  <p className="text-ink-secondary">
                    Preferred: {s.preferredDate || "TBD"}{" "}
                    {s.preferredSlot ? `(${s.preferredSlot})` : ""}
                    {s.assignedTechnicianName
                      ? ` · Technician: ${s.assignedTechnicianName}${s.assignedTechnicianPhone ? ` (${s.assignedTechnicianPhone})` : ""}`
                      : ""}
                  </p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/account/orders/${s.orderNumberSnapshot}`}>
                    View Order
                  </Link>
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
