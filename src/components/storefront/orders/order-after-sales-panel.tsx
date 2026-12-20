"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
  Wrench,
} from "lucide-react";
import {
  submitCustomerReturnAction,
  submitCustomerServiceRequestAction,
  submitCustomerWarrantyClaimAction,
  type CustomerAfterSalesActionResult,
} from "@/app/(storefront)/account/after-sales/actions";
import {
  INSTALLATION_MODE_LABELS,
  REFUND_STATUS_LABELS,
  RETURN_REASON_LABELS,
  RETURN_STATUS_META,
  SERVICE_STATUS_META,
  SERVICE_TIME_SLOTS,
  WARRANTY_CLAIM_STATUS_META,
  WARRANTY_TYPE_LABELS,
  type InstallationMode,
  type ReturnRequestRecord,
  type ServiceRequestRecord,
  type WarrantyClaimRecord,
  type WarrantyRecord,
} from "@/lib/after-sales/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatINR } from "@/lib/utils";

const EMPTY: CustomerAfterSalesActionResult = { error: null, success: null };

export function OrderAfterSalesPanel({
  orderId,
  orderNumber,
  orderStatus,
  customerPhone,
  items,
  returns,
  warranties,
  warrantyClaims,
  serviceRequests,
  itemPolicies,
  globalReturnWindowDays,
}: {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  customerPhone: string;
  items: { id: string; productTitle: string; sku: string; quantity: number }[];
  returns: ReturnRequestRecord[];
  warranties: WarrantyRecord[];
  warrantyClaims: WarrantyClaimRecord[];
  serviceRequests: ServiceRequestRecord[];
  itemPolicies: Record<
    string,
    {
      isReturnable: boolean;
      returnWindowDays: number | null;
      installationMode: InstallationMode;
      installationFee: number | null;
    }
  >;
  globalReturnWindowDays: number;
}) {
  const [openForm, setOpenForm] = React.useState<
    null | "return" | "service" | "claim"
  >(null);
  const [selectedWarrantyId, setSelectedWarrantyId] = React.useState<string>(
    warranties[0]?.id ?? ""
  );
  const [uploadedPaths, setUploadedPaths] = React.useState<string[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  const [retState, retAction, isSubmittingRet] = React.useActionState(
    submitCustomerReturnAction,
    EMPTY
  );
  const [srvState, srvAction, isSubmittingSrv] = React.useActionState(
    submitCustomerServiceRequestAction,
    EMPTY
  );
  const [clmState, clmAction, isSubmittingClm] = React.useActionState(
    submitCustomerWarrantyClaimAction,
    EMPTY
  );

  React.useEffect(() => {
    if (retState.success || srvState.success || clmState.success) {
      setOpenForm(null);
      setUploadedPaths([]);
    }
  }, [retState.success, srvState.success, clmState.success]);

  const canRequestReturn =
    orderStatus === "delivered" || orderStatus === "return_requested";
  const canRequestService = orderStatus !== "cancelled";

  const handleEvidenceUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadedPaths.length >= 4) {
      setUploadError("You can attach up to 4 photos or PDFs.");
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("orderId", orderId);
      const res = await fetch("/api/after-sales/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { ok?: boolean; path?: string; error?: string };
      if (!res.ok || !json.ok || !json.path) {
        setUploadError(json.error ?? "Upload failed.");
        return;
      }
      setUploadedPaths((prev) => [...prev, json.path!]);
    } catch {
      setUploadError("Network error during upload.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const errorBanner =
    retState.error || srvState.error || clmState.error || uploadError;
  const successBanner = retState.success || srvState.success || clmState.success;

  return (
    <Card>
      <CardHeader className="border-b border-line pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <span>Returns, Warranty &amp; Installation</span>
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            {canRequestReturn && (
              <Button
                type="button"
                size="sm"
                variant={openForm === "return" ? "primary" : "outline"}
                onClick={() =>
                  setOpenForm((prev) => (prev === "return" ? null : "return"))
                }
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Return / Replace</span>
              </Button>
            )}
            {canRequestService && (
              <Button
                type="button"
                size="sm"
                variant={openForm === "service" ? "primary" : "outline"}
                onClick={() =>
                  setOpenForm((prev) => (prev === "service" ? null : "service"))
                }
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Installation / Service</span>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4 text-sm">
        {errorBanner && (
          <div className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
        )}
        {successBanner && (
          <div className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-xs text-status-success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
        )}

        {/* FORM 1: RETURN / REPLACEMENT */}
        {openForm === "return" && canRequestReturn && (
          <form
            action={retAction}
            className="space-y-3 rounded-token-md border border-line bg-canvas p-4 text-xs"
          >
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="orderNumber" value={orderNumber} />
            <input
              type="hidden"
              name="evidencePathsJson"
              value={JSON.stringify(uploadedPaths)}
            />
            <p className="font-display text-sm font-bold text-ink-primary">
              Submit Return or Replacement Request
            </p>
            <p className="text-ink-secondary">
              Standard window: {globalReturnWindowDays} days from delivery /
              pickup (per-product rules &amp; consumer-law damage protections
              apply).
            </p>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="font-semibold text-ink-primary">Appliance</label>
                <select
                  name="orderItemId"
                  className="h-10 w-full rounded-token-md border border-line bg-surface px-2.5 text-xs text-ink-primary"
                >
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.productTitle} (Qty {item.quantity})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary">Quantity</label>
                <Input
                  name="quantity"
                  type="number"
                  min={1}
                  max={20}
                  defaultValue={1}
                  className="h-10 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary">
                  Request Type
                </label>
                <select
                  name="requestType"
                  defaultValue="replacement"
                  className="h-10 w-full rounded-token-md border border-line bg-surface px-2.5 text-xs text-ink-primary"
                >
                  <option value="replacement">Replacement</option>
                  <option value="return">Return &amp; Refund</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="font-semibold text-ink-primary">Reason</label>
                <select
                  name="reasonCode"
                  defaultValue="damaged_in_transit"
                  className="h-10 w-full rounded-token-md border border-line bg-surface px-2.5 text-xs text-ink-primary"
                >
                  {Object.entries(RETURN_REASON_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary">
                Describe the issue *
              </label>
              <textarea
                name="description"
                rows={2}
                required
                minLength={8}
                placeholder="Explain the damage, defect, or wrong model received..."
                className="w-full rounded-token-md border border-line bg-surface p-2.5 text-xs text-ink-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 font-semibold text-ink-primary">
                <Upload className="h-3.5 w-3.5" />
                <span>Supporting Photos (optional, max 4, JPG/PNG/WebP/PDF)</span>
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleEvidenceUpload}
                disabled={uploading}
                className="block w-full text-xs text-ink-secondary"
              />
              {uploadedPaths.length > 0 && (
                <p className="text-status-success">
                  {uploadedPaths.length} private file(s) attached securely.
                </p>
              )}
            </div>

            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={isSubmittingRet || uploading}>
                {isSubmittingRet && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Submit Request</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setOpenForm(null)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {/* FORM 2: INSTALLATION / SERVICE */}
        {openForm === "service" && canRequestService && (
          <form
            action={srvAction}
            className="space-y-3 rounded-token-md border border-line bg-canvas p-4 text-xs"
          >
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="orderNumber" value={orderNumber} />
            <p className="font-display text-sm font-bold text-ink-primary">
              Book Installation or Technician Visit
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <label className="font-semibold text-ink-primary">Appliance</label>
                <select
                  name="orderItemId"
                  className="h-10 w-full rounded-token-md border border-line bg-surface px-2.5 text-xs text-ink-primary"
                >
                  {items.map((item) => {
                    const pol = itemPolicies[item.id];
                    const modeLabel =
                      INSTALLATION_MODE_LABELS[
                        pol?.installationMode ?? "not_required"
                      ];
                    const feeLabel =
                      pol?.installationFee && pol.installationFee > 0
                        ? ` · ${formatINR(pol.installationFee)}`
                        : " · Free";
                    return (
                      <option key={item.id} value={item.id}>
                        {item.productTitle} ({modeLabel}
                        {pol?.installationMode !== "not_required" ? feeLabel : ""})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary">
                  Visit Type
                </label>
                <select
                  name="requestType"
                  defaultValue="installation"
                  className="h-10 w-full rounded-token-md border border-line bg-surface px-2.5 text-xs text-ink-primary"
                >
                  <option value="installation">Installation</option>
                  <option value="demo">Product Demo</option>
                  <option value="service">Service / Technician Visit</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary">
                  Preferred Date *
                </label>
                <Input
                  name="preferredDate"
                  type="date"
                  required
                  className="h-10 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary">
                  Preferred Time Slot
                </label>
                <select
                  name="preferredSlot"
                  defaultValue={SERVICE_TIME_SLOTS[0]}
                  className="h-10 w-full rounded-token-md border border-line bg-surface px-2.5 text-xs text-ink-primary"
                >
                  {SERVICE_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-ink-primary">
                  Contact Mobile
                </label>
                <Input
                  name="contactPhone"
                  defaultValue={customerPhone}
                  className="h-10 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary">
                Notes / Installation Details (optional)
              </label>
              <Input
                name="issueDescription"
                placeholder="e.g. Wall-mount bracket needed, 2nd floor flat..."
                className="h-10 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={isSubmittingSrv}>
                {isSubmittingSrv && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Book Request</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setOpenForm(null)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {/* FORM 3: WARRANTY CLAIM */}
        {openForm === "claim" && warranties.length > 0 && (
          <form
            action={clmAction}
            className="space-y-3 rounded-token-md border border-line bg-canvas p-4 text-xs"
          >
            <input type="hidden" name="orderNumber" value={orderNumber} />
            <input
              type="hidden"
              name="warrantyRecordId"
              value={selectedWarrantyId || warranties[0].id}
            />
            <input
              type="hidden"
              name="evidencePathsJson"
              value={JSON.stringify(uploadedPaths)}
            />
            <p className="font-display text-sm font-bold text-ink-primary">
              Log Warranty Claim
            </p>
            <textarea
              name="issueDescription"
              rows={2}
              required
              minLength={10}
              placeholder="Describe the issue with your appliance..."
              className="w-full rounded-token-md border border-line bg-surface p-2.5 text-xs text-ink-primary"
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={isSubmittingClm}>
                {isSubmittingClm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Submit Claim</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setOpenForm(null)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {/* EXISTING WARRANTIES */}
        {warranties.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
              Warranty Coverage ({warranties.length})
            </p>
            {warranties.map((wr) => (
              <div
                key={wr.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-token-md border border-line bg-canvas p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-ink-primary">
                      {wr.warrantyNumber}
                    </span>
                    <Badge variant="info">
                      {WARRANTY_TYPE_LABELS[wr.warrantyType]}
                    </Badge>
                  </div>
                  <p className="font-medium text-ink-primary">
                    {wr.productTitleSnapshot}
                  </p>
                  <p className="text-ink-secondary">
                    {wr.endDate
                      ? `Valid ${wr.startDate} → ${wr.endDate} (${wr.durationMonths} mo)`
                      : `Started ${wr.startDate} · Terms per brand warranty card`}
                    {wr.serialNumber ? ` · S/N: ${wr.serialNumber}` : ""}
                  </p>
                </div>
                {wr.warrantyType !== "none" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedWarrantyId(wr.id);
                      setOpenForm("claim");
                    }}
                  >
                    Claim Warranty
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* EXISTING RETURNS */}
        {returns.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
              Return &amp; Replacement Requests ({returns.length})
            </p>
            {returns.map((r) => (
              <div
                key={r.id}
                className="rounded-token-md border border-line bg-canvas p-3 text-xs"
              >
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
                      {r.refundAmount > 0 ? ` (${formatINR(r.refundAmount)})` : ""}
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-ink-primary">
                  {r.productTitleSnapshot} (Qty {r.quantity}) —{" "}
                  {RETURN_REASON_LABELS[r.reasonCode]}
                </p>
                {r.customerVisibleNote && (
                  <p className="mt-1 font-medium text-brand-primary">
                    Showroom Update: {r.customerVisibleNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* EXISTING SERVICE / INSTALLATION REQUESTS */}
        {serviceRequests.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
              Installation &amp; Service Visits ({serviceRequests.length})
            </p>
            {serviceRequests.map((s) => (
              <div
                key={s.id}
                className="rounded-token-md border border-line bg-canvas p-3 text-xs"
              >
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
                <p className="mt-1 text-ink-primary">
                  {s.productTitleSnapshot}
                  {s.preferredDate ? ` · ${s.preferredDate}` : ""}
                  {s.preferredSlot ? ` (${s.preferredSlot})` : ""}
                </p>
                {s.assignedTechnicianName && (
                  <p className="mt-0.5 text-ink-secondary">
                    Technician: <strong>{s.assignedTechnicianName}</strong>
                    {s.assignedTechnicianPhone
                      ? ` (${s.assignedTechnicianPhone})`
                      : ""}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* EXISTING WARRANTY CLAIMS */}
        {warrantyClaims.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
              Warranty Claims ({warrantyClaims.length})
            </p>
            {warrantyClaims.map((c) => (
              <div
                key={c.id}
                className="rounded-token-md border border-line bg-canvas p-3 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-ink-primary">
                    {c.claimNumber}
                  </span>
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
                    Update: {c.resolutionNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {returns.length === 0 &&
          warranties.length === 0 &&
          serviceRequests.length === 0 &&
          warrantyClaims.length === 0 &&
          !openForm && (
            <p className="text-xs text-ink-secondary">
              {canRequestReturn
                ? "Need a return, replacement, or appliance installation? Use the buttons above."
                : "Warranty cards and return/replacement options automatically activate once your order is delivered or picked up from our Sakoli showroom."}
            </p>
          )}
      </CardContent>
    </Card>
  );
}
