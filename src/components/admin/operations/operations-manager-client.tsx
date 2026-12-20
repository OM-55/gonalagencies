"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Boxes,
  CheckCircle2,
  ExternalLink,
  Headphones,
  Loader2,
  RotateCcw,
  Search,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import {
  processReturnInventoryAction,
  recordManualRefundAction,
  triggerWarrantyExpiryRemindersAction,
  updateReturnRequestStatusAction,
  updateServiceRequestAction,
  updateWarrantyClaimAction,
  updateWarrantyRecordAction,
  type OperationsActionResult,
} from "@/app/(admin)/admin/operations/actions";
import {
  INSTALLATION_MODE_LABELS,
  REFUND_MODE_LABELS,
  REFUND_STATUS_LABELS,
  RETURN_REASON_LABELS,
  RETURN_STATUS_META,
  SERVICE_STATUS_META,
  SERVICE_TIME_SLOTS,
  WARRANTY_CLAIM_STATUS_META,
  WARRANTY_TYPE_LABELS,
  type ReturnRequestRecord,
  type ServiceRequestRecord,
  type WarrantyClaimRecord,
  type WarrantyRecord,
} from "@/lib/after-sales/types";
import type {
  AdminStaffOption,
  SupportTicketRecord,
} from "@/lib/support/types";
import { SupportTicketsPanel } from "./support-tickets-panel";
import { formatOrderDateTimeIST } from "@/lib/orders/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatINR } from "@/lib/utils";

const EMPTY: OperationsActionResult = { error: null, success: null };

export function OperationsManagerClient({
  initialTab,
  tickets,
  staffOptions,
  returns,
  warranties,
  warrantyClaims,
  serviceRequests,
  kpis,
  isOwnerOrManager,
}: {
  initialTab: "tickets" | "returns" | "warranties" | "installations";
  tickets: SupportTicketRecord[];
  staffOptions: AdminStaffOption[];
  returns: ReturnRequestRecord[];
  warranties: WarrantyRecord[];
  warrantyClaims: WarrantyClaimRecord[];
  serviceRequests: ServiceRequestRecord[];
  kpis: {
    openTickets: number;
    pendingReturns: number;
    openWarrantyClaims: number;
    openInstallations: number;
    failedInvoices: number;
    resolvedRecent: number;
  };
  isOwnerOrManager: boolean;
}) {
  const [tab, setTab] = React.useState<
    "tickets" | "returns" | "warranties" | "installations"
  >(initialTab);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [reminderMsg, setReminderMsg] = React.useState<OperationsActionResult>(EMPTY);
  const [ticketFeedback, setTicketFeedback] =
    React.useState<OperationsActionResult>(EMPTY);
  const [isSendingReminders, startReminderTransition] = React.useTransition();

  const [retStatusState, retStatusAction, isUpdatingRet] = React.useActionState(
    updateReturnRequestStatusAction,
    EMPTY
  );
  const [retStockState, retStockAction, isProcessingStock] = React.useActionState(
    processReturnInventoryAction,
    EMPTY
  );
  const [refundState, refundAction, isSavingRefund] = React.useActionState(
    recordManualRefundAction,
    EMPTY
  );
  const [wrState, wrAction, isSavingWr] = React.useActionState(
    updateWarrantyRecordAction,
    EMPTY
  );
  const [claimState, claimAction, isSavingClaim] = React.useActionState(
    updateWarrantyClaimAction,
    EMPTY
  );
  const [srvState, srvAction, isSavingSrv] = React.useActionState(
    updateServiceRequestAction,
    EMPTY
  );

  const feedbackError =
    ticketFeedback.error ||
    retStatusState.error ||
    retStockState.error ||
    refundState.error ||
    wrState.error ||
    claimState.error ||
    srvState.error ||
    reminderMsg.error;
  const feedbackSuccess =
    ticketFeedback.success ||
    retStatusState.success ||
    retStockState.success ||
    refundState.success ||
    wrState.success ||
    claimState.success ||
    srvState.success ||
    reminderMsg.success;

  const q = search.trim().toLowerCase();

  const filteredReturns = React.useMemo(
    () =>
      returns.filter((r) => {
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        if (!q) return true;
        return (
          r.returnNumber.toLowerCase().includes(q) ||
          r.orderNumberSnapshot.toLowerCase().includes(q) ||
          r.productTitleSnapshot.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.customerPhone.toLowerCase().includes(q)
        );
      }),
    [returns, statusFilter, q]
  );

  const filteredWarranties = React.useMemo(
    () =>
      warranties.filter((w) => {
        if (!q) return true;
        return (
          w.warrantyNumber.toLowerCase().includes(q) ||
          w.orderNumberSnapshot.toLowerCase().includes(q) ||
          (w.invoiceNumberSnapshot ?? "").toLowerCase().includes(q) ||
          w.productTitleSnapshot.toLowerCase().includes(q) ||
          w.skuSnapshot.toLowerCase().includes(q) ||
          (w.serialNumber ?? "").toLowerCase().includes(q) ||
          w.customerName.toLowerCase().includes(q) ||
          w.customerPhone.toLowerCase().includes(q)
        );
      }),
    [warranties, q]
  );

  const filteredClaims = React.useMemo(
    () =>
      warrantyClaims.filter((c) => {
        if (statusFilter !== "all" && c.status !== statusFilter) return false;
        if (!q) return true;
        return (
          c.claimNumber.toLowerCase().includes(q) ||
          (c.warrantyNumber ?? "").toLowerCase().includes(q) ||
          (c.orderNumberSnapshot ?? "").toLowerCase().includes(q) ||
          (c.productTitleSnapshot ?? "").toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q) ||
          c.customerPhone.toLowerCase().includes(q)
        );
      }),
    [warrantyClaims, statusFilter, q]
  );

  const filteredServices = React.useMemo(
    () =>
      serviceRequests.filter((s) => {
        if (statusFilter !== "all" && s.status !== statusFilter) return false;
        if (!q) return true;
        return (
          s.requestNumber.toLowerCase().includes(q) ||
          s.orderNumberSnapshot.toLowerCase().includes(q) ||
          s.productTitleSnapshot.toLowerCase().includes(q) ||
          s.customerName.toLowerCase().includes(q) ||
          s.customerPhone.toLowerCase().includes(q) ||
          (s.assignedTechnicianName ?? "").toLowerCase().includes(q)
        );
      }),
    [serviceRequests, statusFilter, q]
  );

  const handleTriggerReminders = () => {
    setReminderMsg(EMPTY);
    startReminderTransition(async () => {
      const res = await triggerWarrantyExpiryRemindersAction();
      setReminderMsg(res);
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-ink-primary">
            Operations &amp; After-Sales Care
          </h1>
          <p className="text-sm text-ink-secondary">
            Manage returns, replacements, manual refund records, warranty claims,
            and appliance installations in one workspace.
          </p>
        </div>

        <Button asChild size="sm" variant="outline">
          <Link href="/admin/billing">Billing &amp; GST Invoices</Link>
        </Button>
      </div>

      {/* KPI Operational Indicators (All 6 M13.6 Queues) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => {
            setTab("tickets");
            setStatusFilter("all");
          }}
          className="rounded-token-lg border border-line bg-surface p-3.5 text-left transition-colors hover:border-brand-primary/50"
        >
          <p className="text-xs font-medium text-ink-secondary">Open Tickets</p>
          <p className="price-numeric mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-ink-primary">
            <span>{kpis.openTickets}</span>
            {kpis.openTickets > 0 && (
              <AlertTriangle className="h-4 w-4 text-status-warning" />
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("returns");
            setStatusFilter("all");
          }}
          className="rounded-token-lg border border-line bg-surface p-3.5 text-left transition-colors hover:border-brand-primary/50"
        >
          <p className="text-xs font-medium text-ink-secondary">Pending Returns</p>
          <p className="price-numeric mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-ink-primary">
            <span>{kpis.pendingReturns}</span>
            {kpis.pendingReturns > 0 && (
              <AlertTriangle className="h-4 w-4 text-status-warning" />
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("warranties");
            setStatusFilter("all");
          }}
          className="rounded-token-lg border border-line bg-surface p-3.5 text-left transition-colors hover:border-brand-primary/50"
        >
          <p className="text-xs font-medium text-ink-secondary">Warranty Claims</p>
          <p className="price-numeric mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-ink-primary">
            <span>{kpis.openWarrantyClaims}</span>
            {kpis.openWarrantyClaims > 0 && (
              <AlertTriangle className="h-4 w-4 text-status-warning" />
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("installations");
            setStatusFilter("all");
          }}
          className="rounded-token-lg border border-line bg-surface p-3.5 text-left transition-colors hover:border-brand-primary/50"
        >
          <p className="text-xs font-medium text-ink-secondary">Installations</p>
          <p className="price-numeric mt-1 font-display text-2xl font-bold text-ink-primary">
            {kpis.openInstallations}
          </p>
        </button>

        <Link
          href="/admin/billing"
          className="rounded-token-lg border border-line bg-surface p-3.5 text-left transition-colors hover:border-brand-primary/50"
        >
          <p className="text-xs font-medium text-ink-secondary">Invoice Failures</p>
          <p className="price-numeric mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-ink-primary">
            <span>{kpis.failedInvoices}</span>
            {kpis.failedInvoices > 0 && (
              <AlertTriangle className="h-4 w-4 text-status-danger" />
            )}
          </p>
        </Link>

        <div className="rounded-token-lg border border-line bg-surface p-3.5">
          <p className="text-xs font-medium text-ink-secondary">Resolved Cases</p>
          <p className="price-numeric mt-1 font-display text-2xl font-bold text-status-success">
            {kpis.resolvedRecent}
          </p>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackError && (
        <div className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg px-3.5 py-2.5 text-sm text-status-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{feedbackError}</span>
        </div>
      )}
      {feedbackSuccess && (
        <div className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg px-3.5 py-2.5 text-sm text-status-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{feedbackSuccess}</span>
        </div>
      )}

      {/* Tabs + Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["tickets", `Support Tickets (${tickets.length})`, Headphones],
              ["returns", `Returns & Refunds (${returns.length})`, RotateCcw],
              [
                "warranties",
                `Warranties & Claims (${warranties.length}/${warrantyClaims.length})`,
                ShieldCheck,
              ],
              [
                "installations",
                `Installations & Service (${serviceRequests.length})`,
                Wrench,
              ],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setStatusFilter("all");
              }}
              className={cn(
                "inline-flex min-h-[40px] items-center gap-2 rounded-token-md border px-3.5 py-2 text-xs font-semibold transition-colors",
                tab === key
                  ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                  : "border-line bg-surface text-ink-primary hover:bg-subtle"
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ref #, order #, invoice #, product, phone..."
            className="pl-9"
          />
        </div>
      </div>

      {/* TAB 0: CUSTOMER SUPPORT TICKETS */}
      {tab === "tickets" && (
        <SupportTicketsPanel
          tickets={tickets}
          staffOptions={staffOptions}
          searchQuery={search}
          isOwnerOrManager={isOwnerOrManager}
          onFeedback={setTicketFeedback}
        />
      )}

      {/* TAB 1: RETURNS, REPLACEMENTS & MANUAL REFUNDS */}
      {tab === "returns" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                "all",
                "requested",
                "under_review",
                "approved",
                "pickup_pending",
                "received",
                "resolved",
                "rejected",
              ] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "rounded-token-sm border px-2.5 py-1 text-xs font-semibold",
                  statusFilter === st
                    ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                    : "border-line bg-surface text-ink-secondary"
                )}
              >
                {st === "all" ? "All Statuses" : RETURN_STATUS_META[st].label}
              </button>
            ))}
          </div>

          {filteredReturns.length === 0 ? (
            <Card className="p-8 text-center text-sm text-ink-secondary">
              No return or replacement requests match this filter yet.
            </Card>
          ) : (
            filteredReturns.map((req) => (
              <Card key={req.id}>
                <CardHeader className="border-b border-line pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-ink-primary">
                          {req.returnNumber}
                        </span>
                        <Badge
                          variant={
                            req.requestType === "replacement" ? "info" : "warning"
                          }
                        >
                          {req.requestType === "replacement"
                            ? "Replacement"
                            : "Return"}
                        </Badge>
                        <Badge variant={RETURN_STATUS_META[req.status].variant}>
                          {RETURN_STATUS_META[req.status].label}
                        </Badge>
                        {req.stockAction !== "none" && (
                          <Badge variant="success">
                            Stock: {req.stockAction.replace(/_/g, " ")}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-ink-secondary">
                        Order{" "}
                        <Link
                          href={`/admin/orders/${req.orderId}`}
                          className="font-mono font-semibold text-brand-primary hover:underline"
                        >
                          {req.orderNumberSnapshot}
                        </Link>{" "}
                        · {req.productTitleSnapshot} (Qty {req.quantity}) ·{" "}
                        {req.customerName} ({req.customerPhone}) ·{" "}
                        {formatOrderDateTimeIST(req.createdAt)}
                      </p>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 pt-4 text-xs">
                  <div className="rounded-token-md border border-line bg-canvas p-3">
                    <p className="font-semibold text-ink-primary">
                      Reason: {RETURN_REASON_LABELS[req.reasonCode]}
                    </p>
                    <p className="mt-1 text-ink-secondary">{req.description}</p>
                    {req.evidencePaths.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {req.evidencePaths.map((p, idx) => (
                          <a
                            key={p}
                            href={`/api/after-sales/attachment?path=${encodeURIComponent(p)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 font-semibold text-brand-primary hover:underline"
                          >
                            <span>Evidence #{idx + 1}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Step 1: Workflow Status Update */}
                  <form
                    action={retStatusAction}
                    className="grid gap-3 rounded-token-md border border-line bg-surface p-3 md:grid-cols-4"
                  >
                    <input type="hidden" name="returnId" value={req.id} />
                    <div className="space-y-1">
                      <label className="font-semibold text-ink-primary">
                        Workflow Status
                      </label>
                      <select
                        name="status"
                        defaultValue={req.status}
                        className="h-9 w-full rounded-token-sm border border-line bg-canvas px-2 text-xs text-ink-primary"
                      >
                        <option value="requested">Requested</option>
                        <option value="under_review">Under Review</option>
                        <option value="info_requested">Request More Info</option>
                        {isOwnerOrManager && (
                          <>
                            <option value="approved">Approved</option>
                            <option value="rejected">Rejected</option>
                          </>
                        )}
                        <option value="pickup_pending">
                          Pickup / Return Pending
                        </option>
                        <option value="received">Received at Showroom</option>
                        {isOwnerOrManager && (
                          <option value="resolved">Resolved</option>
                        )}
                      </select>
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <label className="font-semibold text-ink-primary">
                        Customer-Visible Update Note
                      </label>
                      <Input
                        name="customerVisibleNote"
                        defaultValue={req.customerVisibleNote ?? ""}
                        placeholder="e.g. Approved — bring unit to Sakoli showroom or await pickup"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button
                        type="submit"
                        size="sm"
                        className="w-full"
                        disabled={isUpdatingRet}
                      >
                        {isUpdatingRet && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>Save Status</span>
                      </Button>
                    </div>
                  </form>

                  {/* Step 2 & 3: Owner/Manager Atomic Inventory & Manual Refund Controls */}
                  {isOwnerOrManager && (
                    <div className="grid gap-3 lg:grid-cols-2">
                      {/* Exact-Once Inventory Action */}
                      <div className="rounded-token-md border border-line bg-canvas p-3">
                        <p className="mb-2 flex items-center gap-1.5 font-semibold text-ink-primary">
                          <Boxes className="h-3.5 w-3.5 text-brand-primary" />
                          <span>Inventory Ledger Action (Exact-Once)</span>
                        </p>
                        {req.stockProcessedAt ? (
                          <p className="text-status-success">
                            Completed:{" "}
                            <strong>{req.stockAction.replace(/_/g, " ")}</strong>{" "}
                            ({req.inspectionCondition}) on{" "}
                            {formatOrderDateTimeIST(req.stockProcessedAt)}. Locked
                            against duplicate stock changes.
                          </p>
                        ) : (
                          <form action={retStockAction} className="space-y-2">
                            <input type="hidden" name="returnId" value={req.id} />
                            <div className="grid gap-2 sm:grid-cols-2">
                              <select
                                name="condition"
                                defaultValue="damaged_defective"
                                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
                              >
                                <option value="resellable">
                                  Resellable Condition
                                </option>
                                <option value="damaged_defective">
                                  Damaged / Defective (RMA)
                                </option>
                                <option value="wrong_item">Wrong Item</option>
                              </select>
                              <select
                                name="stockAction"
                                defaultValue={
                                  req.requestType === "replacement"
                                    ? "replacement_dispatched"
                                    : "damaged_no_restock"
                                }
                                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
                              >
                                <option value="restocked">
                                  Restock (+{req.quantity} sellable stock)
                                </option>
                                <option value="damaged_no_restock">
                                  Damaged Write-Off (0 sellable restock)
                                </option>
                                <option value="replacement_dispatched">
                                  Dispatch Replacement (-{req.quantity} stock)
                                </option>
                              </select>
                            </div>
                            <Button
                              type="submit"
                              size="sm"
                              variant="outline"
                              disabled={isProcessingStock}
                            >
                              {isProcessingStock && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              <span>Commit Stock Movement</span>
                            </Button>
                          </form>
                        )}
                      </div>

                      {/* Manual Refund Tracker (Zero Payment Gateway) */}
                      <div className="rounded-token-md border border-line bg-canvas p-3">
                        <p className="mb-2 font-semibold text-ink-primary">
                          Manual Refund Tracking (No Payment Gateway)
                        </p>
                        {req.refundStatus === "completed" ? (
                          <p className="text-status-success">
                            Refund Completed:{" "}
                            <strong>{formatINR(req.refundAmount)}</strong> via{" "}
                            {req.refundMode
                              ? REFUND_MODE_LABELS[req.refundMode]
                              : "Manual"}{" "}
                            {req.refundReference ? `(Ref: ${req.refundReference})` : ""}
                            . Locked against duplicate refund.
                          </p>
                        ) : (
                          <form action={refundAction} className="space-y-2">
                            <input type="hidden" name="returnId" value={req.id} />
                            <div className="grid gap-2 sm:grid-cols-2">
                              <select
                                name="refundStatus"
                                defaultValue={req.refundStatus}
                                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
                              >
                                {Object.entries(REFUND_STATUS_LABELS).map(
                                  ([k, v]) => (
                                    <option key={k} value={k}>
                                      {v}
                                    </option>
                                  )
                                )}
                              </select>
                              <Input
                                name="refundAmount"
                                type="number"
                                step="0.01"
                                min="0"
                                defaultValue={req.refundAmount}
                                placeholder="Refund ₹"
                                className="h-9 text-xs"
                              />
                              <select
                                name="refundMode"
                                defaultValue={req.refundMode ?? ""}
                                className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
                              >
                                <option value="">Select Mode</option>
                                {Object.entries(REFUND_MODE_LABELS).map(
                                  ([k, v]) => (
                                    <option key={k} value={k}>
                                      {v}
                                    </option>
                                  )
                                )}
                              </select>
                              <Input
                                name="refundReference"
                                defaultValue={req.refundReference ?? ""}
                                placeholder="UPI UTR / Cash receipt #"
                                className="h-9 text-xs"
                              />
                            </div>
                            <Button
                              type="submit"
                              size="sm"
                              variant="outline"
                              disabled={isSavingRefund}
                            >
                              {isSavingRefund && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              <span>Update Refund Record</span>
                            </Button>
                          </form>
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB 2: WARRANTIES & WARRANTY CLAIMS */}
      {tab === "warranties" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-ink-primary">
              Warranty Claims ({filteredClaims.length})
            </h2>
            {isOwnerOrManager && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isSendingReminders}
                onClick={handleTriggerReminders}
              >
                {isSendingReminders ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Bell className="h-3.5 w-3.5" />
                )}
                <span>Send 30-Day Expiry Reminders</span>
              </Button>
            )}
          </div>

          {filteredClaims.length === 0 ? (
            <Card className="p-6 text-center text-sm text-ink-secondary">
              No warranty claims submitted yet.
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredClaims.map((claim) => (
                <Card key={claim.id}>
                  <CardContent className="space-y-3 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-ink-primary">
                          {claim.claimNumber}
                        </span>
                        <Badge
                          variant={WARRANTY_CLAIM_STATUS_META[claim.status].variant}
                        >
                          {WARRANTY_CLAIM_STATUS_META[claim.status].label}
                        </Badge>
                        {claim.warrantyNumber && (
                          <span className="font-mono text-ink-secondary">
                            {claim.warrantyNumber}
                          </span>
                        )}
                      </div>
                      <span className="text-ink-secondary">
                        {formatOrderDateTimeIST(claim.createdAt)}
                      </span>
                    </div>
                    <p className="text-ink-primary">
                      <strong>{claim.productTitleSnapshot}</strong> ·{" "}
                      {claim.customerName} ({claim.customerPhone}) —{" "}
                      {claim.issueDescription}
                    </p>
                    <form
                      action={claimAction}
                      className="grid gap-2.5 sm:grid-cols-4"
                    >
                      <input type="hidden" name="claimId" value={claim.id} />
                      <select
                        name="status"
                        defaultValue={claim.status}
                        className="h-9 rounded-token-sm border border-line bg-canvas px-2 text-xs text-ink-primary"
                      >
                        {Object.entries(WARRANTY_CLAIM_STATUS_META).map(
                          ([k, meta]) => (
                            <option key={k} value={k}>
                              {meta.label}
                            </option>
                          )
                        )}
                      </select>
                      <Input
                        name="brandServiceRef"
                        defaultValue={claim.brandServiceRef ?? ""}
                        placeholder="Brand Service Ticket #"
                        className="h-9 text-xs"
                      />
                      <Input
                        name="resolutionNote"
                        defaultValue={claim.resolutionNote ?? ""}
                        placeholder="Resolution / customer note"
                        className="h-9 text-xs"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={isSavingClaim}
                      >
                        {isSavingClaim && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>Save Claim</span>
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Warranty Registry Search & Serial Capture */}
          <div className="space-y-3">
            <h2 className="font-display text-base font-bold text-ink-primary">
              Warranty Registry ({filteredWarranties.length})
            </h2>
            {filteredWarranties.length === 0 ? (
              <Card className="p-6 text-center text-sm text-ink-secondary">
                Warranty records are created automatically when orders are marked
                Delivered or Picked Up.
              </Card>
            ) : (
              filteredWarranties.map((wr) => (
                <Card key={wr.id}>
                  <CardContent className="space-y-3 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-ink-primary">
                          {wr.warrantyNumber}
                        </span>
                        <Badge variant="info">
                          {WARRANTY_TYPE_LABELS[wr.warrantyType]}
                        </Badge>
                        <Link
                          href={`/admin/orders/${wr.orderId}`}
                          className="font-mono font-semibold text-brand-primary hover:underline"
                        >
                          {wr.orderNumberSnapshot}
                        </Link>
                        {wr.invoiceNumberSnapshot && (
                          <span className="font-mono text-ink-secondary">
                            Inv: {wr.invoiceNumberSnapshot}
                          </span>
                        )}
                      </div>
                      <span className="font-semibold text-ink-primary">
                        {wr.endDate
                          ? `Valid: ${wr.startDate} → ${wr.endDate}`
                          : `Started: ${wr.startDate} (Duration per brand card)`}
                      </span>
                    </div>

                    <p className="text-ink-secondary">
                      <strong className="text-ink-primary">
                        {wr.productTitleSnapshot}
                      </strong>{" "}
                      ({wr.skuSnapshot}) · {wr.customerName} ({wr.customerPhone})
                    </p>

                    <form
                      action={wrAction}
                      className="grid gap-2.5 sm:grid-cols-5"
                    >
                      <input type="hidden" name="warrantyId" value={wr.id} />
                      <Input
                        name="serialNumber"
                        defaultValue={wr.serialNumber ?? ""}
                        placeholder="Appliance Serial #"
                        className="h-9 font-mono text-xs"
                      />
                      <Input
                        name="startDate"
                        type="date"
                        defaultValue={wr.startDate}
                        className="h-9 text-xs"
                      />
                      <Input
                        name="durationMonths"
                        type="number"
                        min={0}
                        max={240}
                        defaultValue={wr.durationMonths}
                        placeholder="Months"
                        className="h-9 text-xs"
                      />
                      <Input
                        name="warrantyProvider"
                        defaultValue={wr.warrantyProvider ?? ""}
                        placeholder="Provider / Brand"
                        className="h-9 text-xs"
                      />
                      <Button type="submit" size="sm" variant="outline" disabled={isSavingWr}>
                        {isSavingWr && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>Save Record</span>
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: INSTALLATIONS & TECHNICIAN VISITS */}
      {tab === "installations" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                "all",
                "requested",
                "scheduled",
                "assigned",
                "in_progress",
                "completed",
                "cancelled",
              ] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "rounded-token-sm border px-2.5 py-1 text-xs font-semibold",
                  statusFilter === st
                    ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                    : "border-line bg-surface text-ink-secondary"
                )}
              >
                {st === "all" ? "All Statuses" : SERVICE_STATUS_META[st].label}
              </button>
            ))}
          </div>

          {filteredServices.length === 0 ? (
            <Card className="p-8 text-center text-sm text-ink-secondary">
              No installation or service requests match this filter yet.
            </Card>
          ) : (
            filteredServices.map((srv) => (
              <Card key={srv.id}>
                <CardContent className="space-y-3 p-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-ink-primary">
                          {srv.requestNumber}
                        </span>
                        <Badge variant="primary" className="capitalize">
                          {srv.requestType}
                        </Badge>
                        <Badge variant={SERVICE_STATUS_META[srv.status].variant}>
                          {SERVICE_STATUS_META[srv.status].label}
                        </Badge>
                        <Badge variant="subtle">
                          {srv.serviceFee === 0
                            ? "Free Installation"
                            : `${formatINR(srv.serviceFee)} (${srv.feeStatus})`}
                        </Badge>
                      </div>
                      <p className="text-ink-secondary">
                        Order{" "}
                        <Link
                          href={`/admin/orders/${srv.orderId}`}
                          className="font-mono font-semibold text-brand-primary hover:underline"
                        >
                          {srv.orderNumberSnapshot}
                        </Link>{" "}
                        · <strong className="text-ink-primary">{srv.productTitleSnapshot}</strong>{" "}
                        ·{" "}
                        {INSTALLATION_MODE_LABELS[
                          srv.installationModeSnapshot as keyof typeof INSTALLATION_MODE_LABELS
                        ] ?? srv.installationModeSnapshot}
                      </p>
                      <p className="text-ink-secondary">
                        {srv.customerName} ({srv.customerPhone}) ·{" "}
                        {[
                          srv.serviceAddressSnapshot.line1,
                          srv.serviceAddressSnapshot.city,
                          srv.serviceAddressSnapshot.pincode,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                      {srv.issueDescription && (
                        <p className="text-ink-primary">
                          Request Note: {srv.issueDescription}
                        </p>
                      )}
                    </div>
                  </div>

                  <form
                    action={srvAction}
                    className="grid gap-2.5 rounded-token-md border border-line bg-canvas p-3 sm:grid-cols-3 lg:grid-cols-6"
                  >
                    <input type="hidden" name="serviceId" value={srv.id} />
                    <select
                      name="status"
                      defaultValue={srv.status}
                      className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
                    >
                      {Object.entries(SERVICE_STATUS_META).map(([k, meta]) => (
                        <option key={k} value={k}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                    <Input
                      name="assignedTechnicianName"
                      defaultValue={srv.assignedTechnicianName ?? ""}
                      placeholder="Technician Name"
                      className="h-9 text-xs"
                    />
                    <Input
                      name="assignedTechnicianPhone"
                      defaultValue={srv.assignedTechnicianPhone ?? ""}
                      placeholder="Technician Mobile"
                      className="h-9 text-xs"
                    />
                    <Input
                      name="preferredDate"
                      type="date"
                      defaultValue={srv.preferredDate ?? ""}
                      className="h-9 text-xs"
                    />
                    <select
                      name="preferredSlot"
                      defaultValue={srv.preferredSlot ?? SERVICE_TIME_SLOTS[0]}
                      className="h-9 rounded-token-sm border border-line bg-surface px-2 text-xs text-ink-primary"
                    >
                      {SERVICE_TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-1.5">
                      <Input
                        name="serviceFee"
                        type="number"
                        min={0}
                        defaultValue={srv.serviceFee}
                        placeholder="Fee ₹"
                        className="h-9 w-20 text-xs"
                      />
                      <select
                        name="feeStatus"
                        defaultValue={srv.feeStatus}
                        className="h-9 flex-1 rounded-token-sm border border-line bg-surface px-1.5 text-xs text-ink-primary"
                      >
                        <option value="free">Free</option>
                        <option value="pending">Pending</option>
                        <option value="collected">Collected</option>
                        <option value="waived">Waived</option>
                      </select>
                    </div>
                    <Input
                      name="serviceNotes"
                      defaultValue={srv.serviceNotes ?? ""}
                      placeholder="Internal / visit notes"
                      className="h-9 text-xs sm:col-span-2 lg:col-span-3"
                    />
                    <Input
                      name="completionNotes"
                      defaultValue={srv.completionNotes ?? ""}
                      placeholder="Completion details / serial verified"
                      className="h-9 text-xs sm:col-span-2 lg:col-span-2"
                    />
                    <Button type="submit" size="sm" disabled={isSavingSrv}>
                      {isSavingSrv && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Save Visit</span>
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
