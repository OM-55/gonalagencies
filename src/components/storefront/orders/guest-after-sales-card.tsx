"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import {
  RETURN_REASON_LABELS,
  SERVICE_TIME_SLOTS,
  type ReturnReasonCode,
} from "@/lib/after-sales/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export interface TrackedAfterSalesSummary {
  returns: {
    id: string;
    returnNumber: string;
    requestType: string;
    productTitle: string;
    quantity: number;
    status: string;
    refundStatus: string;
    customerVisibleNote: string | null;
  }[];
  warranties: {
    id: string;
    warrantyNumber: string;
    productTitle: string;
    warrantyType: string;
    startDate: string;
    endDate: string | null;
    durationMonths: number;
  }[];
  serviceRequests: {
    id: string;
    requestNumber: string;
    productTitle: string;
    status: string;
    preferredDate: string | null;
    preferredSlot: string | null;
    serviceFee: number;
    assignedTechnicianName: string | null;
  }[];
}

export function GuestAfterSalesCard({
  orderNumber,
  phone,
  orderStatus,
  items,
  afterSales,
  onSubmitted,
}: {
  orderNumber: string;
  phone: string;
  orderStatus: string;
  items: { id: string; productTitle: string; quantity: number }[];
  afterSales?: TrackedAfterSalesSummary;
  onSubmitted: () => void;
}) {
  const [openForm, setOpenForm] = React.useState<null | "return" | "service">(
    null
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const [itemId, setItemId] = React.useState(items[0]?.id ?? "");
  const [reqType, setReqType] = React.useState<"return" | "replacement">(
    "replacement"
  );
  const [qty, setQty] = React.useState(1);
  const [reasonCode, setReasonCode] = React.useState<ReturnReasonCode>(
    "damaged_in_transit"
  );
  const [description, setDescription] = React.useState("");

  const [srvType, setSrvType] = React.useState<"installation" | "demo" | "service">(
    "installation"
  );
  const [preferredDate, setPreferredDate] = React.useState("");
  const [preferredSlot, setPreferredSlot] = React.useState<string>(
    SERVICE_TIME_SLOTS[0]
  );

  const canReturn =
    orderStatus === "delivered" || orderStatus === "return_requested";
  const canService = orderStatus !== "cancelled";

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/after-sales/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "return",
          orderNumber,
          phone,
          orderItemId: itemId || items[0]?.id,
          requestType: reqType,
          quantity: qty,
          reasonCode,
          description,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        referenceNumber?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not submit request.");
        return;
      }
      setSuccess(`Submitted ${data.referenceNumber}. Our Sakoli showroom team will review it shortly.`);
      setOpenForm(null);
      setDescription("");
      onSubmitted();
    } catch {
      setError("Network error while submitting request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/after-sales/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "service",
          orderNumber,
          phone,
          orderItemId: itemId || items[0]?.id,
          requestType: srvType,
          preferredDate,
          preferredSlot,
          issueDescription: description,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        referenceNumber?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not book installation/service.");
        return;
      }
      setSuccess(`Booked request ${data.referenceNumber}!`);
      setOpenForm(null);
      setDescription("");
      onSubmitted();
    } catch {
      setError("Network error while booking visit.");
    } finally {
      setSubmitting(false);
    }
  };

  const returns = afterSales?.returns ?? [];
  const warranties = afterSales?.warranties ?? [];
  const services = afterSales?.serviceRequests ?? [];

  return (
    <Card>
      <CardHeader className="border-b border-line pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-brand-primary" />
            <span>Returns, Warranty &amp; Installation</span>
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            {canReturn && (
              <Button
                type="button"
                size="sm"
                variant={openForm === "return" ? "primary" : "outline"}
                onClick={() =>
                  setOpenForm((p) => (p === "return" ? null : "return"))
                }
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Return / Replace</span>
              </Button>
            )}
            {canService && (
              <Button
                type="button"
                size="sm"
                variant={openForm === "service" ? "primary" : "outline"}
                onClick={() =>
                  setOpenForm((p) => (p === "service" ? null : "service"))
                }
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Installation / Service</span>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4 text-xs">
        {error && (
          <div className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-2.5 text-status-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-2.5 text-status-success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {openForm === "return" && canReturn && (
          <form
            onSubmit={handleReturnSubmit}
            className="space-y-3 rounded-token-md border border-line bg-canvas p-3.5"
          >
            <div className="grid gap-2.5 sm:grid-cols-3">
              <select
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary sm:col-span-2"
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.productTitle} (Qty {it.quantity})
                  </option>
                ))}
              </select>
              <Input
                type="number"
                min={1}
                max={20}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value) || 1)}
                className="h-9 text-xs"
              />
              <select
                value={reqType}
                onChange={(e) =>
                  setReqType(e.target.value as "return" | "replacement")
                }
                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
              >
                <option value="replacement">Replacement</option>
                <option value="return">Return &amp; Refund</option>
              </select>
              <select
                value={reasonCode}
                onChange={(e) =>
                  setReasonCode(e.target.value as ReturnReasonCode)
                }
                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary sm:col-span-2"
              >
                {Object.entries(RETURN_REASON_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              required
              minLength={8}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue..."
              className="w-full rounded-token-sm border border-line bg-surface p-2 text-xs text-ink-primary"
            />
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Submit Request</span>
            </Button>
          </form>
        )}

        {openForm === "service" && canService && (
          <form
            onSubmit={handleServiceSubmit}
            className="space-y-3 rounded-token-md border border-line bg-canvas p-3.5"
          >
            <div className="grid gap-2.5 sm:grid-cols-2">
              <select
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary sm:col-span-2"
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.productTitle}
                  </option>
                ))}
              </select>
              <select
                value={srvType}
                onChange={(e) =>
                  setSrvType(
                    e.target.value as "installation" | "demo" | "service"
                  )
                }
                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
              >
                <option value="installation">Installation</option>
                <option value="demo">Product Demo</option>
                <option value="service">Service Visit</option>
              </select>
              <Input
                type="date"
                required
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="h-9 text-xs"
              />
              <select
                value={preferredSlot}
                onChange={(e) => setPreferredSlot(e.target.value)}
                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary sm:col-span-2"
              >
                {SERVICE_TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional notes for technician..."
              className="h-9 text-xs"
            />
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Book Visit</span>
            </Button>
          </form>
        )}

        {warranties.length > 0 && (
          <div className="space-y-1.5">
            <p className="font-bold uppercase tracking-wider text-ink-secondary">
              Warranties ({warranties.length})
            </p>
            {warranties.map((w) => (
              <div
                key={w.id}
                className="rounded border border-line bg-canvas px-3 py-2"
              >
                <span className="font-mono font-bold text-ink-primary">
                  {w.warrantyNumber}
                </span>{" "}
                · {w.productTitle} ·{" "}
                {w.endDate
                  ? `Valid ${w.startDate} → ${w.endDate}`
                  : `Started ${w.startDate}`}
              </div>
            ))}
          </div>
        )}

        {returns.length > 0 && (
          <div className="space-y-1.5">
            <p className="font-bold uppercase tracking-wider text-ink-secondary">
              Return / Replacement Requests ({returns.length})
            </p>
            {returns.map((r) => (
              <div
                key={r.id}
                className="rounded border border-line bg-canvas px-3 py-2"
              >
                <span className="font-mono font-bold">{r.returnNumber}</span>{" "}
                <Badge variant="info" className="ml-1">
                  {r.status.replace(/_/g, " ")}
                </Badge>{" "}
                · {r.productTitle} (Qty {r.quantity})
                {r.customerVisibleNote && (
                  <p className="mt-1 font-medium text-brand-primary">
                    Update: {r.customerVisibleNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {services.length > 0 && (
          <div className="space-y-1.5">
            <p className="font-bold uppercase tracking-wider text-ink-secondary">
              Installation &amp; Service ({services.length})
            </p>
            {services.map((s) => (
              <div
                key={s.id}
                className="rounded border border-line bg-canvas px-3 py-2"
              >
                <span className="font-mono font-bold">{s.requestNumber}</span>{" "}
                <Badge variant="info" className="ml-1">
                  {s.status.replace(/_/g, " ")}
                </Badge>{" "}
                · {s.productTitle}
                {s.preferredDate ? ` · ${s.preferredDate}` : ""}
              </div>
            ))}
          </div>
        )}

        {returns.length === 0 &&
          warranties.length === 0 &&
          services.length === 0 &&
          !openForm && (
            <p className="text-ink-secondary">
              Book an installation visit or submit a return/replacement request
              after delivery using the buttons above.
            </p>
          )}
      </CardContent>
    </Card>
  );
}
