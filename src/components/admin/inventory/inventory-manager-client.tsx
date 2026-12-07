"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  History,
  Loader2,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
} from "lucide-react";
import type {
  AdminInventoryPageData,
  AdminInventoryProductItem,
} from "@/lib/inventory/server";
import {
  adjustInventoryAction,
  recordInStoreSaleAction,
} from "@/app/(admin)/admin/inventory/actions";
import { formatOrderDateTimeIST } from "@/lib/orders/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatINR } from "@/lib/utils";

const MOVEMENT_REASON_LABELS: Record<string, string> = {
  order_placed: "Online Order",
  order_cancelled_restock: "Cancelled Restock",
  in_store_sale: "In-Store Sale",
  supplier_restock: "Supplier Restock",
  audit_recount: "Physical Recount",
  damaged: "Damaged / Faulty",
  return_restock: "Return Restock",
  admin_stock_update: "Product Editor",
  initial_stock: "Initial Stock",
  manual_adjustment: "Manual Adjustment",
};

export function InventoryManagerClient({
  initialData,
  isOwnerOrManager,
  initialTab = "quick_sale",
  initialStockFilter = "all",
}: {
  initialData: AdminInventoryPageData;
  isOwnerOrManager: boolean;
  initialTab?: "quick_sale" | "stock" | "history";
  initialStockFilter?: "all" | "low" | "out";
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<
    "quick_sale" | "stock" | "history"
  >(initialTab);
  const [stockFilter, setStockFilter] = React.useState<"all" | "low" | "out">(
    initialStockFilter
  );
  const [searchQuery, setSearchQuery] = React.useState("");
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Quick In-Store Sale state (mobile-first)
  const [selectedSaleProductId, setSelectedSaleProductId] =
    React.useState<string>("");
  const [saleQty, setSaleQty] = React.useState(1);
  const [saleAmount, setSaleAmount] = React.useState("");
  const [saleCustomer, setSaleCustomer] = React.useState("");
  const [saleInvoiceRef, setSaleInvoiceRef] = React.useState("");
  const [saleNote, setSaleNote] = React.useState("");
  const [recordingSale, setRecordingSale] = React.useState(false);

  // Manual Stock Adjustment state
  const [adjustTarget, setAdjustTarget] =
    React.useState<AdminInventoryProductItem | null>(null);
  const [adjustMode, setAdjustMode] = React.useState<"delta" | "set">("delta");
  const [adjustValue, setAdjustValue] = React.useState("1");
  const [adjustReason, setAdjustReason] = React.useState<
    | "supplier_restock"
    | "audit_recount"
    | "damaged"
    | "return_restock"
    | "manual_adjustment"
  >("supplier_restock");
  const [adjustThreshold, setAdjustThreshold] = React.useState("");
  const [adjustNote, setAdjustNote] = React.useState("");
  const [savingAdjust, setSavingAdjust] = React.useState(false);

  const products = initialData.products;
  const selectedSaleProduct =
    products.find((p) => p.id === selectedSaleProductId) ?? null;

  const lowStockCount = products.filter(
    (p) => p.stockQty > 0 && p.stockQty <= p.lowStockThreshold
  ).length;
  const outOfStockCount = products.filter((p) => p.stockQty <= 0).length;

  const filteredProducts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (activeTab === "stock") {
        if (stockFilter === "out" && p.stockQty > 0) return false;
        if (
          stockFilter === "low" &&
          !(p.stockQty > 0 && p.stockQty <= p.lowStockThreshold)
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brandName.toLowerCase().includes(q) ||
        (p.modelNumber?.toLowerCase().includes(q) ?? false) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, activeTab, stockFilter]);

  const handleSelectForSale = (product: AdminInventoryProductItem) => {
    setSelectedSaleProductId(product.id);
    setSaleQty(1);
    setSaleAmount(String(product.sellingPrice));
    setFeedback(null);
  };

  const handleQtyChange = (nextQty: number) => {
    if (!selectedSaleProduct) return;
    const clamped = Math.max(1, Math.min(selectedSaleProduct.stockQty, nextQty));
    setSaleQty(clamped);
    setSaleAmount(String(selectedSaleProduct.sellingPrice * clamped));
  };

  const handleConfirmInStoreSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSaleProduct || recordingSale) return;
    setRecordingSale(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("productId", selectedSaleProduct.id);
      fd.append("quantity", String(saleQty));
      fd.append("saleAmount", saleAmount);
      fd.append("customerName", saleCustomer);
      fd.append("invoiceRef", saleInvoiceRef);
      fd.append("note", saleNote);

      const res = await recordInStoreSaleAction(fd);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setSelectedSaleProductId("");
        setSaleQty(1);
        setSaleAmount("");
        setSaleCustomer("");
        setSaleInvoiceRef("");
        setSaleNote("");
        router.refresh();
      }
    } finally {
      setRecordingSale(false);
    }
  };

  const openAdjustModal = (product: AdminInventoryProductItem) => {
    setAdjustTarget(product);
    setAdjustMode("delta");
    setAdjustValue("1");
    setAdjustReason("supplier_restock");
    setAdjustThreshold(String(product.lowStockThreshold));
    setAdjustNote("");
    setFeedback(null);
  };

  const handleConfirmAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || savingAdjust) return;
    setSavingAdjust(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("productId", adjustTarget.id);
      fd.append("mode", adjustMode);
      fd.append("value", adjustValue);
      fd.append("reason", adjustReason);
      fd.append("note", adjustNote);
      if (isOwnerOrManager) {
        fd.append("lowStockThreshold", adjustThreshold);
      }

      const res = await adjustInventoryAction(fd);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setAdjustTarget(null);
        router.refresh();
      }
    } finally {
      setSavingAdjust(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-primary">
            Showroom &amp; Online Stock Sync
          </p>
          <h1 className="font-display text-2xl font-bold text-ink-primary">
            Inventory &amp; Quick In-Store Sale
          </h1>
          <p className="text-sm text-ink-secondary">
            Record Sakoli showroom counter sales immediately to keep online
            stock accurate, or adjust inventory with full audit history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="subtle">{products.length} SKUs</Badge>
          {lowStockCount > 0 && (
            <Badge variant="warning">{lowStockCount} Low Stock</Badge>
          )}
          {outOfStockCount > 0 && (
            <Badge variant="danger">{outOfStockCount} Out of Stock</Badge>
          )}
        </div>
      </div>

      {/* Primary Mobile-Friendly Tabs */}
      <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab("quick_sale")}
          className={cn(
            "inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-token-md border px-3 py-2 text-xs font-bold transition-colors sm:rounded-full sm:px-4",
            activeTab === "quick_sale"
              ? "border-brand-accent bg-brand-accent text-brand-accent-fg"
              : "border-line bg-surface text-ink-primary hover:border-brand-primary"
          )}
        >
          <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Quick Sale</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("stock")}
          className={cn(
            "inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-token-md border px-3 py-2 text-xs font-bold transition-colors sm:rounded-full sm:px-4",
            activeTab === "stock"
              ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
              : "border-line bg-surface text-ink-primary hover:border-brand-primary"
          )}
        >
          <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Stock Levels</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={cn(
            "inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-token-md border px-3 py-2 text-xs font-bold transition-colors sm:rounded-full sm:px-4",
            activeTab === "history"
              ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
              : "border-line bg-surface text-ink-primary hover:border-brand-primary"
          )}
        >
          <History className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">History</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center gap-2.5 rounded-token-md border px-4 py-3 text-sm font-medium",
            feedback.type === "success"
              ? "border-status-success/30 bg-status-success-bg text-status-success"
              : "border-status-danger/30 bg-status-danger-bg text-status-danger"
          )}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: MOBILE-FIRST QUICK IN-STORE SALE                             */}
      {/* =================================================================== */}
      {activeTab === "quick_sale" && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Fast Product Search & Tap-to-Select */}
          <div className="space-y-3 lg:col-span-7">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-secondary"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search appliance by name, brand, model #, or SKU..."
                className="h-11 pl-10"
              />
            </div>

            <div className="space-y-2">
              {filteredProducts.map((product) => {
                const isSelected = selectedSaleProductId === product.id;
                const isOut = product.stockQty <= 0;
                const isLow =
                  product.stockQty > 0 &&
                  product.stockQty <= product.lowStockThreshold;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isOut}
                    onClick={() => handleSelectForSale(product)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-token-lg border p-3.5 text-left transition-colors",
                      isOut
                        ? "cursor-not-allowed border-line bg-subtle/50 opacity-60"
                        : isSelected
                          ? "border-brand-accent bg-brand-accent/[0.06] ring-1 ring-brand-accent/30"
                          : "border-line bg-surface hover:border-brand-primary/50"
                    )}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-brand-primary">
                        {product.brandName} ·{" "}
                        <span className="font-mono text-ink-secondary">
                          {product.sku}
                        </span>
                      </p>
                      <p className="line-clamp-2 font-display text-sm font-bold text-ink-primary">
                        {product.name}
                      </p>
                      <p className="price-numeric text-xs font-semibold text-ink-secondary">
                        Catalogue: {formatINR(product.sellingPrice)}
                        {product.modelNumber ? ` · ${product.modelNumber}` : ""}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <Badge
                        variant={isOut ? "danger" : isLow ? "warning" : "success"}
                      >
                        {isOut ? "Out (0)" : `${product.stockQty} in stock`}
                      </Badge>
                    </div>
                  </button>
                );
              })}

              {filteredProducts.length === 0 && (
                <Card className="p-6 text-center text-sm text-ink-secondary">
                  No products matched &ldquo;{searchQuery}&rdquo;.
                </Card>
              )}
            </div>
          </div>

          {/* Right: Confirm In-Store Sale Panel */}
          <div className="lg:col-span-5">
            <Card className="sticky top-20 border-t-2 border-t-brand-accent">
              <CardHeader className="border-b border-line pb-3.5">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShoppingBag className="h-4 w-4 text-brand-accent" />
                  <span>Record Showroom Sale</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                {!selectedSaleProduct ? (
                  <p className="py-6 text-center text-sm text-ink-secondary">
                    Tap any in-stock appliance on the left to deduct sold units
                    from online inventory immediately.
                  </p>
                ) : (
                  <form
                    onSubmit={handleConfirmInStoreSale}
                    className="space-y-4"
                  >
                    <div className="rounded-token-md border border-line bg-canvas p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-brand-primary">
                        {selectedSaleProduct.brandName} ·{" "}
                        {selectedSaleProduct.sku}
                      </p>
                      <p className="font-display text-sm font-bold text-ink-primary">
                        {selectedSaleProduct.name}
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">
                        Available online stock:{" "}
                        <strong className="price-numeric text-ink-primary">
                          {selectedSaleProduct.stockQty}
                        </strong>{" "}
                        · Catalogue price:{" "}
                        <strong className="price-numeric text-ink-primary">
                          {formatINR(selectedSaleProduct.sellingPrice)}
                        </strong>
                      </p>
                    </div>

                    {/* Quantity Stepper */}
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-primary">
                        Quantity Sold *
                      </label>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          disabled={saleQty <= 1}
                          onClick={() => handleQtyChange(saleQty - 1)}
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <Input
                          type="number"
                          min={1}
                          max={selectedSaleProduct.stockQty}
                          value={saleQty}
                          onChange={(e) =>
                            handleQtyChange(Number(e.target.value) || 1)
                          }
                          className="price-numeric text-center font-bold"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          disabled={saleQty >= selectedSaleProduct.stockQty}
                          onClick={() => handleQtyChange(saleQty + 1)}
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Sale Amount (Does NOT alter permanent catalogue price) */}
                    <div className="space-y-1">
                      <label
                        htmlFor="qs-amount"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Actual Sale Amount (₹)
                      </label>
                      <Input
                        id="qs-amount"
                        type="number"
                        min={0}
                        step={1}
                        required
                        value={saleAmount}
                        onChange={(e) => setSaleAmount(e.target.value)}
                      />
                      <p className="text-[11px] text-ink-secondary">
                        Negotiated counter price is saved on this sale only —
                        permanent website catalogue price stays unchanged.
                      </p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="qs-customer"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Customer Name (optional)
                        </label>
                        <Input
                          id="qs-customer"
                          value={saleCustomer}
                          onChange={(e) => setSaleCustomer(e.target.value)}
                          placeholder="Walk-in customer"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="qs-bill"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Bill / Book Ref (optional)
                        </label>
                        <Input
                          id="qs-bill"
                          value={saleInvoiceRef}
                          onChange={(e) => setSaleInvoiceRef(e.target.value)}
                          placeholder="e.g. BILL-402"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="qs-note"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Note (optional)
                      </label>
                      <Input
                        id="qs-note"
                        value={saleNote}
                        onChange={(e) => setSaleNote(e.target.value)}
                        placeholder="Cash counter sale / exchange note"
                      />
                    </div>

                    <Button
                      type="submit"
                      size="lg"
                      variant="accent"
                      disabled={recordingSale}
                      className="w-full"
                    >
                      {recordingSale ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Deducting Stock…</span>
                        </>
                      ) : (
                        <span>
                          Confirm Sale (−{saleQty} unit
                          {saleQty === 1 ? "" : "s"})
                        </span>
                      )}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: STOCK LEVELS & MANUAL ADJUSTMENTS                            */}
      {/* =================================================================== */}
      {activeTab === "stock" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-secondary" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by product, SKU, brand..."
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `All (${products.length})` },
                  { id: "low", label: `Low Stock (${lowStockCount})` },
                  { id: "out", label: `Out of Stock (${outOfStockCount})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStockFilter(pill.id)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    stockFilter === pill.id
                      ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                      : "border-line bg-surface text-ink-primary hover:border-brand-primary"
                  )}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* Inline Stock Adjustment Form */}
          {adjustTarget && (
            <Card className="border-brand-primary/40">
              <CardHeader className="border-b border-line pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <SlidersHorizontal className="h-4 w-4 text-brand-primary" />
                  <span>Adjust Stock: {adjustTarget.name}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form onSubmit={handleConfirmAdjust} className="space-y-4">
                  <p className="text-xs text-ink-secondary">
                    Current physical online stock:{" "}
                    <strong className="price-numeric text-ink-primary">
                      {adjustTarget.stockQty} units
                    </strong>{" "}
                    (SKU: {adjustTarget.sku})
                  </p>

                  <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-primary">
                        Adjustment Type
                      </label>
                      <select
                        value={adjustMode}
                        onChange={(e) =>
                          setAdjustMode(e.target.value as "delta" | "set")
                        }
                        className="min-h-[42px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                      >
                        <option value="delta">Add / Subtract (+ / −)</option>
                        <option value="set">Set Exact Physical Count</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-primary">
                        {adjustMode === "delta"
                          ? "Change (e.g. +5 or -2)"
                          : "New Exact Stock Count"}
                      </label>
                      <Input
                        type="number"
                        required
                        min={adjustMode === "set" ? 0 : -1000}
                        value={adjustValue}
                        onChange={(e) => setAdjustValue(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink-primary">
                        Reason *
                      </label>
                      <select
                        value={adjustReason}
                        onChange={(e) =>
                          setAdjustReason(
                            e.target.value as typeof adjustReason
                          )
                        }
                        className="min-h-[42px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                      >
                        <option value="supplier_restock">
                          Supplier Restock (+)
                        </option>
                        <option value="audit_recount">
                          Physical Count Audit
                        </option>
                        <option value="damaged">Damaged / Defective (−)</option>
                        <option value="return_restock">Return Restock (+)</option>
                        <option value="manual_adjustment">
                          Manual Adjustment
                        </option>
                      </select>
                    </div>

                    {isOwnerOrManager && (
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-ink-primary">
                          Low-Stock Alert Threshold
                        </label>
                        <Input
                          type="number"
                          min={0}
                          max={999}
                          value={adjustThreshold}
                          onChange={(e) => setAdjustThreshold(e.target.value)}
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink-primary">
                      Note (optional)
                    </label>
                    <Input
                      value={adjustNote}
                      onChange={(e) => setAdjustNote(e.target.value)}
                      placeholder="e.g. Received 4 units from Nagpur distributor"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="submit"
                      variant="accent"
                      disabled={savingAdjust}
                    >
                      {savingAdjust ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ArrowDownUp className="h-4 w-4" />
                      )}
                      <span>Save Stock Adjustment</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setAdjustTarget(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Product Stock List */}
          <div className="space-y-2.5">
            {filteredProducts.map((product) => {
              const isOut = product.stockQty <= 0;
              const isLow =
                product.stockQty > 0 &&
                product.stockQty <= product.lowStockThreshold;
              return (
                <Card key={product.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-ink-primary">
                          {product.name}
                        </span>
                        <Badge
                          variant={
                            isOut ? "danger" : isLow ? "warning" : "success"
                          }
                        >
                          {isOut
                            ? "Out of Stock"
                            : isLow
                              ? `Low Stock (${product.stockQty})`
                              : `In Stock (${product.stockQty})`}
                        </Badge>
                      </div>
                      <p className="text-xs text-ink-secondary">
                        {product.brandName} · {product.categoryName} · SKU:{" "}
                        <span className="font-mono">{product.sku}</span> · Alert
                        ≤ {product.lowStockThreshold}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {!isOut && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setActiveTab("quick_sale");
                            handleSelectForSale(product);
                          }}
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>Sell</span>
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => openAdjustModal(product)}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>Adjust</span>
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: IN-STORE SALES HISTORY & INVENTORY MOVEMENTS                 */}
      {/* =================================================================== */}
      {activeTab === "history" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Recent In-Store Sales */}
          <Card>
            <CardHeader className="border-b border-line pb-3.5">
              <CardTitle className="flex items-center justify-between text-base">
                <span>In-Store Sales History ({initialData.sales.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {initialData.sales.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-secondary">
                  No showroom sales recorded yet. Use Quick Sale whenever an
                  item sells at the Sakoli counter.
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {initialData.sales.map((sale) => (
                    <div key={sale.id} className="space-y-1 py-3 first:pt-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display text-sm font-bold text-ink-primary">
                          {sale.productTitle}
                        </p>
                        <span className="price-numeric shrink-0 font-display text-sm font-bold text-ink-primary">
                          {formatINR(sale.saleAmount)}
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary">
                        Qty <strong>×{sale.quantity}</strong> · SKU{" "}
                        <span className="font-mono">{sale.sku}</span>
                        {sale.invoiceRef ? ` · Ref: ${sale.invoiceRef}` : ""}
                        {sale.customerName ? ` · ${sale.customerName}` : ""}
                      </p>
                      <p className="text-[11px] text-ink-secondary">
                        {formatOrderDateTimeIST(sale.soldAt)}
                        {sale.soldByEmail ? ` · Staff: ${sale.soldByEmail}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Complete Inventory Movement Audit Ledger */}
          <Card>
            <CardHeader className="border-b border-line pb-3.5">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-brand-primary" />
                <span>
                  Stock Movement Ledger ({initialData.movements.length})
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {initialData.movements.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-secondary">
                  No inventory movements recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {initialData.movements.map((mov) => (
                    <div key={mov.id} className="space-y-1 py-3 first:pt-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display text-sm font-semibold text-ink-primary">
                          {mov.productName}
                        </p>
                        <Badge
                          variant={mov.delta > 0 ? "success" : "warning"}
                          className="price-numeric shrink-0"
                        >
                          {mov.delta > 0 ? `+${mov.delta}` : mov.delta}
                        </Badge>
                      </div>
                      <p className="text-xs text-ink-secondary">
                        {MOVEMENT_REASON_LABELS[mov.reason] ?? mov.reason}
                        {mov.stockBefore !== null && mov.stockAfter !== null
                          ? ` · Stock: ${mov.stockBefore} → ${mov.stockAfter}`
                          : ""}
                      </p>
                      {mov.note && (
                        <p className="text-xs text-ink-primary">{mov.note}</p>
                      )}
                      <p className="text-[11px] text-ink-secondary">
                        {formatOrderDateTimeIST(mov.createdAt)}
                        {mov.actorEmail ? ` · ${mov.actorEmail}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
