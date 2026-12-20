"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import {
  generateOrderInvoiceAction,
  saveBillingSettingsAction,
  updateBillingSequenceFloorAction,
  type BillingActionResult,
} from "@/app/(admin)/admin/billing/actions";
import {
  DOC_TYPE_SHORT_LABELS,
  formatInvoiceDateIST,
  GST_RATE_PRESETS,
  INDIAN_STATE_CODES,
  TAX_REGIME_LABELS,
  type BillingSequenceRecord,
  type BillingSettingsRecord,
  type BillingTaxRegime,
  type InvoiceRecord,
} from "@/lib/billing/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatINR } from "@/lib/utils";

const EMPTY_RESULT: BillingActionResult = { error: null, success: null };

export function BillingManagerClient({
  settings,
  sequences,
  currentFy,
  invoices,
  counts,
  canEditSettings,
}: {
  settings: BillingSettingsRecord;
  sequences: BillingSequenceRecord[];
  currentFy: string;
  invoices: InvoiceRecord[];
  counts: { issued: number; creditNotes: number; failed: number };
  canEditSettings: boolean;
}) {
  const [activeTab, setActiveTab] = React.useState<"ledger" | "settings">(
    "ledger"
  );
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "issued" | "credit_note" | "failed"
  >("all");
  const [search, setSearch] = React.useState("");

  // Settings controlled fields for conditional GST validation hints
  const [taxRegime, setTaxRegime] = React.useState<BillingTaxRegime>(
    settings.taxRegime
  );
  const [deliveryGstMode, setDeliveryGstMode] = React.useState(
    settings.deliveryGstMode
  );

  const [settingsState, settingsAction, isSavingSettings] =
    React.useActionState(saveBillingSettingsAction, EMPTY_RESULT);

  const [seqState, seqAction, isSavingSeq] = React.useActionState(
    updateBillingSequenceFloorAction,
    EMPTY_RESULT
  );

  const [retryState, retryAction, isRetrying] = React.useActionState(
    generateOrderInvoiceAction,
    EMPTY_RESULT
  );

  const filteredInvoices = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter === "failed" && inv.status !== "failed") return false;
      if (
        statusFilter === "credit_note" &&
        (inv.status !== "issued" || inv.docType !== "credit_note")
      ) {
        return false;
      }
      if (
        statusFilter === "issued" &&
        (inv.status !== "issued" || inv.docType === "credit_note")
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (inv.invoiceNumber ?? "").toLowerCase().includes(q) ||
        (inv.orderNumberSnapshot ?? "").toLowerCase().includes(q) ||
        (inv.buyerSnapshot.name ?? "").toLowerCase().includes(q) ||
        (inv.buyerSnapshot.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [invoices, statusFilter, search]);

  const invSeq = sequences.find((s) => s.docType === "invoice");
  const cnSeq = sequences.find((s) => s.docType === "credit_note");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-ink-primary">
              Billing, GST Invoices &amp; Credit Notes
            </h1>
            <Badge
              variant={
                settings.taxRegime === "gst_regular"
                  ? "success"
                  : settings.taxRegime === "gst_composition"
                    ? "info"
                    : "subtle"
              }
            >
              {TAX_REGIME_LABELS[settings.taxRegime]}
            </Badge>
          </div>
          <p className="text-sm text-ink-secondary">
            Immutable sequential bills for FY {currentFy}. Corrections are
            tracked strictly via Credit Notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={activeTab === "ledger" ? "primary" : "outline"}
            onClick={() => setActiveTab("ledger")}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>Invoice Ledger</span>
          </Button>
          {canEditSettings && (
            <Button
              type="button"
              size="sm"
              variant={activeTab === "settings" ? "primary" : "outline"}
              onClick={() => setActiveTab("settings")}
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              <span>Billing &amp; GST Settings</span>
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab("ledger");
            setStatusFilter("issued");
          }}
          className="rounded-token-lg border border-line bg-surface p-3.5 text-left transition-colors hover:border-brand-primary/50"
        >
          <p className="text-xs font-medium text-ink-secondary">
            Issued Invoices
          </p>
          <p className="price-numeric mt-1 font-display text-2xl font-bold text-ink-primary">
            {counts.issued}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
            Next: {settings.invoicePrefix}/{currentFy}/
            {String(invSeq?.nextNumber ?? 1).padStart(4, "0")}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("ledger");
            setStatusFilter("credit_note");
          }}
          className="rounded-token-lg border border-line bg-surface p-3.5 text-left transition-colors hover:border-brand-primary/50"
        >
          <p className="text-xs font-medium text-ink-secondary">Credit Notes</p>
          <p className="price-numeric mt-1 font-display text-2xl font-bold text-ink-primary">
            {counts.creditNotes}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
            Next: {settings.creditNotePrefix}/{currentFy}/
            {String(cnSeq?.nextNumber ?? 1).padStart(4, "0")}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("ledger");
            setStatusFilter("failed");
          }}
          className="rounded-token-lg border border-line bg-surface p-3.5 text-left transition-colors hover:border-brand-primary/50"
        >
          <p className="text-xs font-medium text-ink-secondary">
            Failed Generations
          </p>
          <p className="price-numeric mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-ink-primary">
            <span>{counts.failed}</span>
            {counts.failed > 0 && (
              <AlertTriangle
                className="h-4 w-4 text-status-danger"
                aria-hidden="true"
              />
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
            0 sequence numbers wasted
          </p>
        </button>

        <div className="rounded-token-lg border border-line bg-surface p-3.5">
          <p className="text-xs font-medium text-ink-secondary">
            Auto-Issue on Delivery
          </p>
          <p className="mt-1 font-display text-lg font-bold text-ink-primary">
            {settings.autoGenerateOnDelivery ? "Enabled" : "Manual 1-Click"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
            Prices:{" "}
            {settings.pricesIncludeGst ? "GST-Inclusive" : "GST-Exclusive"}
          </p>
        </div>
      </div>

      {/* TAB 1: INVOICE & CREDIT NOTE LEDGER */}
      {activeTab === "ledger" && (
        <Card>
          <CardHeader className="space-y-3 border-b border-line pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-base">
                Invoices &amp; Credit Notes ({filteredInvoices.length})
              </CardTitle>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/orders">Open Orders to Generate Bill</Link>
              </Button>
            </div>

            {retryState.error && (
              <div className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg px-3 py-2 text-xs text-status-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{retryState.error}</span>
              </div>
            )}
            {retryState.success && (
              <div className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg px-3 py-2 text-xs text-status-success">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{retryState.success}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search invoice #, order #, customer name or phone..."
                  className="pl-9"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", "All"],
                    ["issued", "Invoices"],
                    ["credit_note", "Credit Notes"],
                    ["failed", `Failed (${counts.failed})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={cn(
                      "rounded-token-md border px-3 py-1.5 text-xs font-semibold transition-colors",
                      statusFilter === key
                        ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                        : "border-line bg-surface text-ink-secondary hover:text-ink-primary"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredInvoices.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-secondary">
                No invoices match the selected filter yet. Open any order in{" "}
                <Link
                  href="/admin/orders"
                  className="font-semibold text-brand-primary underline"
                >
                  Admin → Orders
                </Link>{" "}
                and click <strong>Generate Bill / Invoice</strong>.
              </div>
            ) : (
              <div className="divide-y divide-line">
                {filteredInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-ink-primary">
                          {inv.invoiceNumber ?? "Generation Failed"}
                        </span>
                        <Badge
                          variant={
                            inv.status === "failed"
                              ? "danger"
                              : inv.docType === "credit_note"
                                ? "warning"
                                : inv.docType === "tax_invoice"
                                  ? "success"
                                  : "info"
                          }
                        >
                          {inv.status === "failed"
                            ? "Failed"
                            : DOC_TYPE_SHORT_LABELS[inv.docType]}
                        </Badge>
                        {inv.orderNumberSnapshot && inv.orderId && (
                          <Link
                            href={`/admin/orders/${inv.orderId}`}
                            className="font-mono text-xs font-semibold text-brand-primary hover:underline"
                          >
                            {inv.orderNumberSnapshot}
                          </Link>
                        )}
                        {inv.parentInvoiceNumber && (
                          <span className="text-xs text-ink-secondary">
                            against{" "}
                            <span className="font-mono font-semibold text-ink-primary">
                              {inv.parentInvoiceNumber}
                            </span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-ink-secondary">
                        {inv.buyerSnapshot.name || "Customer"}
                        {inv.buyerSnapshot.phone
                          ? ` · ${inv.buyerSnapshot.phone}`
                          : ""}{" "}
                        · {formatInvoiceDateIST(inv.issuedAt ?? inv.createdAt)}
                        {inv.taxTotal > 0 &&
                          ` · Tax ${formatINR(inv.taxTotal)} (${inv.isInterstate ? "IGST" : "CGST+SGST"})`}
                      </p>

                      {inv.status === "failed" && inv.failureReason && (
                        <p className="text-xs font-medium text-status-danger">
                          Reason: {inv.failureReason}
                        </p>
                      )}
                      {inv.creditNoteReason && (
                        <p className="text-xs text-ink-secondary">
                          Note: {inv.creditNoteReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="mr-2 text-right">
                        <p className="price-numeric font-display text-base font-bold text-ink-primary">
                          {inv.docType === "credit_note" ? "−" : ""}
                          {formatINR(inv.grandTotal)}
                        </p>
                      </div>

                      {inv.status === "issued" ? (
                        <>
                          <Button asChild size="sm" variant="outline">
                            <a href={`/api/invoices/${inv.id}/pdf?download=1`}>
                              <Download className="h-3.5 w-3.5" />
                              <span>PDF</span>
                            </a>
                          </Button>
                          <Button asChild size="sm" variant="ghost">
                            <Link
                              href={`/invoices/${inv.id}/print`}
                              target="_blank"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Print</span>
                            </Link>
                          </Button>
                        </>
                      ) : inv.orderId ? (
                        <form action={retryAction}>
                          <input
                            type="hidden"
                            name="orderId"
                            value={inv.orderId}
                          />
                          <Button
                            type="submit"
                            size="sm"
                            variant="primary"
                            disabled={isRetrying}
                          >
                            {isRetrying ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            <span>Retry</span>
                          </Button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: BILLING & GST CONFIGURATION (OWNER / MANAGER ONLY) */}
      {activeTab === "settings" && canEditSettings && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="border-b border-line pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-brand-primary" />
                <span>Tax Regime, Store Legal Details &amp; GST Rules</span>
              </CardTitle>
              <p className="text-xs text-ink-secondary">
                Starts safely in <strong>Unregistered Retail Bill</strong> mode.
                Do not switch to Regular GST or Composition GST until your GSTIN
                and CA-verified tax slabs are ready.
              </p>
            </CardHeader>
            <CardContent className="pt-5">
              <form action={settingsAction} className="space-y-6">
                {settingsState.error && (
                  <div className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg px-3.5 py-2.5 text-sm text-status-danger">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{settingsState.error}</span>
                  </div>
                )}
                {settingsState.success && (
                  <div className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg px-3.5 py-2.5 text-sm text-status-success">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{settingsState.success}</span>
                  </div>
                )}

                {/* Tax Regime Selection */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="taxRegime"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Active Billing &amp; Tax Mode
                    </label>
                    <select
                      id="taxRegime"
                      name="taxRegime"
                      value={taxRegime}
                      onChange={(e) =>
                        setTaxRegime(e.target.value as BillingTaxRegime)
                      }
                      className="h-10 w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                    >
                      <option value="unregistered_retail">
                        Unregistered Retail Bill (Default — No GST Collected)
                      </option>
                      <option value="gst_regular">
                        Regular GST (Tax Invoice — CGST/SGST or IGST)
                      </option>
                      <option value="gst_composition">
                        Composition GST (Bill of Supply — No Tax Collected)
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="gstin"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Store GSTIN{" "}
                      {taxRegime === "unregistered_retail"
                        ? "(Optional — leave blank if unregistered)"
                        : "(Required — 15 characters)"}
                    </label>
                    <Input
                      id="gstin"
                      name="gstin"
                      defaultValue={settings.gstin ?? ""}
                      placeholder="e.g. 27ABCDE1234F1Z5"
                      maxLength={15}
                      className="font-mono uppercase"
                    />
                  </div>
                </div>

                {taxRegime !== "unregistered_retail" && (
                  <label className="flex items-start gap-2.5 rounded-token-md border border-status-warning/40 bg-status-warning-bg/60 p-3 text-xs text-ink-primary">
                    <input
                      type="checkbox"
                      name="gstRegistrationConfirmed"
                      defaultChecked={settings.gstRegistrationConfirmed}
                      className="mt-0.5 h-4 w-4 rounded border-line"
                    />
                    <span>
                      <strong>Owner Confirmation Required:</strong> I confirm
                      that Gonal holds the active GST registration above and
                      product HSN/GST rates are verified for invoicing.
                    </span>
                  </label>
                )}

                {/* Business Legal Identity */}
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="legalName"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Legal Business Name
                    </label>
                    <Input
                      id="legalName"
                      name="legalName"
                      defaultValue={settings.legalName}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="tradeName"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Trade / Store Name
                    </label>
                    <Input
                      id="tradeName"
                      name="tradeName"
                      defaultValue={settings.tradeName}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="stateCode"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Store State &amp; GST Code
                    </label>
                    <select
                      id="stateCode"
                      name="stateCode"
                      defaultValue={settings.stateCode}
                      className="h-10 w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                    >
                      {INDIAN_STATE_CODES.map((st) => (
                        <option key={st.code} value={st.code}>
                          {st.code} — {st.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="registeredAddress"
                    className="text-xs font-semibold text-ink-primary"
                  >
                    Registered Business / Showroom Address
                  </label>
                  <textarea
                    id="registeredAddress"
                    name="registeredAddress"
                    rows={2}
                    defaultValue={settings.registeredAddress ?? ""}
                    placeholder="Enter exact showroom street address, Sakoli, Dist. Bhandara, Maharashtra - PIN"
                    className="w-full rounded-token-md border border-line bg-surface px-3 py-2 text-sm text-ink-primary"
                  />
                </div>

                {/* Tax Behavior, Prefixes & Delivery Tax Treatment */}
                <div className="grid gap-4 md:grid-cols-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="invoicePrefix"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Invoice Prefix
                    </label>
                    <Input
                      id="invoicePrefix"
                      name="invoicePrefix"
                      defaultValue={settings.invoicePrefix}
                      maxLength={12}
                      className="font-mono uppercase"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="creditNotePrefix"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Credit Note Prefix
                    </label>
                    <Input
                      id="creditNotePrefix"
                      name="creditNotePrefix"
                      defaultValue={settings.creditNotePrefix}
                      maxLength={12}
                      className="font-mono uppercase"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="defaultGstRate"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Fallback Product GST (%)
                    </label>
                    <Input
                      id="defaultGstRate"
                      name="defaultGstRate"
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      defaultValue={settings.defaultGstRate}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="deliverySacCode"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Delivery SAC Code
                    </label>
                    <Input
                      id="deliverySacCode"
                      name="deliverySacCode"
                      defaultValue={settings.deliverySacCode}
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="deliveryGstMode"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Delivery Charge Tax Treatment (when Regular GST active)
                    </label>
                    <select
                      id="deliveryGstMode"
                      name="deliveryGstMode"
                      value={deliveryGstMode}
                      onChange={(e) =>
                        setDeliveryGstMode(
                          e.target.value as BillingSettingsRecord["deliveryGstMode"]
                        )
                      }
                      className="h-10 w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                    >
                      <option value="exempt">No GST on Delivery (0%)</option>
                      <option value="highest_item_rate">
                        Composite Supply — Use Highest Product GST Rate
                      </option>
                      <option value="fixed_rate">
                        Fixed Delivery GST Rate (%)
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="deliveryGstRate"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Fixed Delivery GST Rate (%)
                    </label>
                    <Input
                      id="deliveryGstRate"
                      name="deliveryGstRate"
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      disabled={deliveryGstMode !== "fixed_rate"}
                      defaultValue={settings.deliveryGstRate}
                    />
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <label className="flex items-start gap-2.5 rounded-token-md border border-line bg-canvas p-3 text-xs text-ink-primary">
                    <input
                      type="checkbox"
                      name="pricesIncludeGst"
                      defaultChecked={settings.pricesIncludeGst}
                      className="mt-0.5 h-4 w-4 rounded border-line"
                    />
                    <span>
                      <strong>Storefront Prices Are GST-Inclusive</strong>{" "}
                      (Recommended: reverse-extracts GST inside existing selling
                      prices so checkout totals never jump).
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-token-md border border-line bg-canvas p-3 text-xs text-ink-primary">
                    <input
                      type="checkbox"
                      name="autoGenerateOnDelivery"
                      defaultChecked={settings.autoGenerateOnDelivery}
                      className="mt-0.5 h-4 w-4 rounded border-line"
                    />
                    <span>
                      <strong>Auto-Generate Invoice on Delivery / Pickup</strong>{" "}
                      (Optional: automatically issues a sequential bill when an
                      order is marked Delivered or Picked Up).
                    </span>
                  </label>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="defaultReturnWindowDays"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Default Return / Replacement Window (Days after Delivery)
                    </label>
                    <Input
                      id="defaultReturnWindowDays"
                      name="defaultReturnWindowDays"
                      type="number"
                      min={0}
                      max={365}
                      defaultValue={settings.defaultReturnWindowDays}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="warrantyStartPolicy"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Warranty Start Date Policy
                    </label>
                    <select
                      id="warrantyStartPolicy"
                      name="warrantyStartPolicy"
                      defaultValue={settings.warrantyStartPolicy}
                      className="h-10 w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                    >
                      <option value="invoice_then_delivery">
                        Invoice Date (fallback to Delivery / Pickup Date)
                      </option>
                      <option value="delivery_date">
                        Delivery / Showroom Pickup Date
                      </option>
                      <option value="invoice_date">Invoice Issue Date</option>
                      <option value="order_date">Order Placement Date</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="invoiceFooterNotes"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Invoice Footer / Warranty Note
                    </label>
                    <textarea
                      id="invoiceFooterNotes"
                      name="invoiceFooterNotes"
                      rows={2}
                      defaultValue={settings.invoiceFooterNotes ?? ""}
                      className="w-full rounded-token-md border border-line bg-surface px-3 py-2 text-sm text-ink-primary"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="bankDetailsText"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Optional Bank / Signatory Note
                    </label>
                    <Input
                      id="authorizedSignatoryName"
                      name="authorizedSignatoryName"
                      defaultValue={settings.authorizedSignatoryName ?? ""}
                      placeholder="Authorized Signatory Name (optional)"
                      className="mb-2"
                    />
                    <Input
                      id="bankDetailsText"
                      name="bankDetailsText"
                      defaultValue={settings.bankDetailsText ?? ""}
                      placeholder="Optional Bank / UPI info for B2B bills"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-line pt-4">
                  <p className="text-xs text-ink-secondary">
                    Standard Indian GST presets ({GST_RATE_PRESETS.join("%, ")}%)
                    can also be set per product in{" "}
                    <Link
                      href="/admin/products"
                      className="font-semibold text-brand-primary underline"
                    >
                      Products
                    </Link>
                    .
                  </p>
                  <Button type="submit" disabled={isSavingSettings}>
                    {isSavingSettings && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    <span>Save Billing Settings</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Financial Year Starting Number Configuration */}
          <Card>
            <CardHeader className="border-b border-line pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <FileText className="h-4 w-4 text-brand-primary" />
                <span>
                  Sequential Numbering Floor — Financial Year {currentFy}
                </span>
              </CardTitle>
              <p className="text-xs text-ink-secondary">
                If you already issued offline bills in FY {currentFy}, you can
                advance the next starting number forward (never backwards).
              </p>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {seqState.error && (
                <div className="rounded-token-md border border-status-danger/30 bg-status-danger-bg px-3 py-2 text-xs text-status-danger">
                  {seqState.error}
                </div>
              )}
              {seqState.success && (
                <div className="rounded-token-md border border-status-success/30 bg-status-success-bg px-3 py-2 text-xs text-status-success">
                  {seqState.success}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                {sequences.map((seq) => (
                  <form
                    key={seq.docType}
                    action={seqAction}
                    className="flex flex-wrap items-end gap-2.5 rounded-token-md border border-line bg-canvas p-3"
                  >
                    <input type="hidden" name="docType" value={seq.docType} />
                    <div className="min-w-[140px] flex-1 space-y-1">
                      <label className="text-xs font-semibold text-ink-primary">
                        {seq.docType === "invoice"
                          ? `Next Invoice # (${settings.invoicePrefix}/${currentFy}/...)`
                          : `Next Credit Note # (${settings.creditNotePrefix}/${currentFy}/...)`}
                      </label>
                      <Input
                        name="nextNumber"
                        type="number"
                        min={seq.nextNumber}
                        defaultValue={seq.nextNumber}
                      />
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={isSavingSeq}
                    >
                      Update Start #
                    </Button>
                  </form>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
