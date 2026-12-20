"use client";

import * as React from "react";
import Image from "next/image";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Edit3,
  Loader2,
  Plus,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import {
  deleteProductAction,
  duplicateProductAction,
  updateProductStatusAction,
  uploadProductImageAction,
  upsertProductAction,
} from "@/app/(admin)/admin/products/actions";
import { Badge } from "@/components/ui/badge";
import { SeoSnippetFields } from "@/components/admin/seo-snippet-fields";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatINR } from "@/lib/utils";

export interface AdminProductImage {
  url: string;
  altText: string;
  isPrimary: boolean;
}

export interface AdminProductSpec {
  specGroup: string;
  specKey: string;
  specValue: string;
  isHighlight: boolean;
}

export interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  brand_id: string | null;
  brand_name_snapshot: string;
  model_number: string | null;
  sku: string;
  category_id: string;
  categoryName: string;
  subcategory_id: string | null;
  selling_price: number;
  mrp: number;
  cost_price: number | null;
  stock_qty: number;
  low_stock_threshold: number;
  short_description: string | null;
  description: string | null;
  warranty_summary: string | null;
  delivery_info: string | null;
  installation_info: string | null;
  delivery_scope: "all_serviceable" | "local_only" | "pickup_only";
  custom_delivery_fee: number | null;
  pickup_eligible: boolean;
  hsn_code?: string | null;
  gst_rate?: number | null;
  is_returnable?: boolean;
  return_window_days?: number | null;
  warranty_duration_months?: number | null;
  warranty_type?: "none" | "manufacturer" | "seller" | "manufacturer_and_seller";
  warranty_provider?: string | null;
  installation_mode?:
    | "not_required"
    | "brand_authorized"
    | "showroom_technician"
    | "optional";
  installation_fee?: number | null;
  seo_title?: string | null;
  seo_description?: string | null;
  og_image_url?: string | null;
  status: "draft" | "published" | "archived";
  is_featured: boolean;
  is_bestseller: boolean;
  is_new_arrival: boolean;
  is_clearance: boolean;
  images: AdminProductImage[];
  specs: AdminProductSpec[];
}

export interface AdminInventoryMovementRow {
  id: string;
  productName: string;
  delta: number;
  reason: string;
  createdAt: string;
}

export function ProductsManager({
  products,
  categories,
  subcategories,
  brands,
  movements = [],
}: {
  products: AdminProductRow[];
  categories: { id: string; name: string }[];
  subcategories: { id: string; category_id: string; name: string }[];
  brands: { id: string; name: string }[];
  movements?: AdminInventoryMovementRow[];
}) {
  const [editing, setEditing] = React.useState<AdminProductRow | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = React.useState<string>(
    categories[0]?.id ?? ""
  );
  const [images, setImages] = React.useState<AdminProductImage[]>([]);
  const [specs, setSpecs] = React.useState<AdminProductSpec[]>([
    { specGroup: "General", specKey: "", specValue: "", isHighlight: true },
  ]);
  const [uploading, setUploading] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const filteredSubcategories = React.useMemo(
    () => subcategories.filter((s) => s.category_id === selectedCategoryId),
    [subcategories, selectedCategoryId]
  );

  const startEdit = (product: AdminProductRow) => {
    setEditing(product);
    setSelectedCategoryId(product.category_id);
    setImages(product.images);
    setSpecs(
      product.specs.length > 0
        ? product.specs
        : [{ specGroup: "General", specKey: "", specValue: "", isHighlight: true }]
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetForm = () => {
    setEditing(null);
    setSelectedCategoryId(categories[0]?.id ?? "");
    setImages([]);
    setSpecs([
      { specGroup: "General", specKey: "", specValue: "", isHighlight: true },
    ]);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setFeedback(null);

    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await uploadProductImageAction(fd);
        if (!res.ok) {
          setFeedback({ type: "error", text: res.error });
          break;
        }
        setImages((prev) => [
          ...prev,
          { url: res.url, altText: "", isPrimary: prev.length === 0 },
        ]);
      }
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    const cleanSpecs = specs.filter(
      (s) => s.specKey.trim().length > 0 && s.specValue.trim().length > 0
    );
    formData.set("imagesJson", JSON.stringify(images));
    formData.set("specsJson", JSON.stringify(cleanSpecs));

    // Convert checkboxes explicitly
    for (const flag of [
      "isFeatured",
      "isBestseller",
      "isNewArrival",
      "isClearance",
      "pickupEligible",
      "isReturnable",
    ]) {
      formData.set(flag, formData.get(flag) === "on" ? "true" : "false");
    }

    setFeedback(null);
    startTransition(async () => {
      const result = await upsertProductAction(formData);
      if (!result.ok) {
        setFeedback({ type: "error", text: result.error ?? "Save failed." });
        return;
      }
      setFeedback({
        type: "success",
        text: result.message ?? "Product saved.",
      });
      resetForm();
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink-primary">
            Products &amp; Catalogue
          </h1>
          <p className="text-sm text-ink-secondary">
            Add, edit, duplicate, upload photos, set technical specifications,
            and publish real Gonal inventory.
          </p>
        </div>
        <Badge variant="subtle">{products.length} total</Badge>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-center gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg px-4 py-3 text-sm text-status-danger"
              : "flex items-center gap-2 rounded-token-md border border-line bg-surface px-4 py-3 text-sm text-ink-primary"
          }
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-status-success" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Product Editor Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>
                {editing ? `Edit "${editing.name}"` : "Add New Product"}
              </CardTitle>
              <CardDescription>
                Draft products stay hidden from shoppers until set to Published.
              </CardDescription>
            </div>
            {editing && (
              <Button size="sm" variant="outline" onClick={resetForm}>
                New Product Instead
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent>
          {categories.length === 0 ? (
            <p className="text-sm text-ink-secondary">
              Create at least one Category in{" "}
              <strong className="text-ink-primary">Admin → Categories</strong>{" "}
              first before adding products.
            </p>
          ) : (
            <form
              key={editing?.id ?? "new-product"}
              onSubmit={handleSubmit}
              className="space-y-6"
            >
              {editing && <input type="hidden" name="id" value={editing.id} />}

              {/* Identity & Taxonomy */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-sm font-semibold text-ink-primary">
                    Product Name *
                  </label>
                  <Input
                    name="name"
                    required
                    defaultValue={editing?.name ?? ""}
                    placeholder="Full appliance title including capacity & key feature"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    SKU *
                  </label>
                  <Input
                    name="sku"
                    required
                    defaultValue={editing?.sku ?? ""}
                    placeholder="Unique store SKU"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Model Number
                  </label>
                  <Input
                    name="modelNumber"
                    defaultValue={editing?.model_number ?? ""}
                    placeholder="Manufacturer model number"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Brand
                  </label>
                  <select
                    name="brandId"
                    defaultValue={editing?.brand_id ?? ""}
                    className="flex min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                  >
                    <option value="">Select Brand (optional)</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    URL Slug
                  </label>
                  <Input
                    name="slug"
                    defaultValue={editing?.slug ?? ""}
                    placeholder="auto-generated from name"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Category *
                  </label>
                  <select
                    name="categoryId"
                    required
                    value={selectedCategoryId}
                    onChange={(e) => setSelectedCategoryId(e.target.value)}
                    className="flex min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Subcategory
                  </label>
                  <select
                    name="subcategoryId"
                    defaultValue={editing?.subcategory_id ?? ""}
                    className="flex min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                  >
                    <option value="">None</option>
                    {filteredSubcategories.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Publish Status *
                  </label>
                  <select
                    name="status"
                    defaultValue={editing?.status ?? "draft"}
                    className="flex min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                  >
                    <option value="draft">Draft (Hidden)</option>
                    <option value="published">Published (Live)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              {/* Pricing & Inventory */}
              <div className="grid gap-4 rounded-token-md border border-line bg-canvas p-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Selling Price (₹) *
                  </label>
                  <Input
                    name="sellingPrice"
                    type="number"
                    min={0}
                    step="1"
                    required
                    defaultValue={editing?.selling_price ?? ""}
                    placeholder="0"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    MRP (₹) *
                  </label>
                  <Input
                    name="mrp"
                    type="number"
                    min={0}
                    step="1"
                    required
                    defaultValue={editing?.mrp ?? ""}
                    placeholder="Must be >= Selling Price"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Stock Quantity *
                  </label>
                  <Input
                    name="stockQty"
                    type="number"
                    min={0}
                    step="1"
                    required
                    defaultValue={editing?.stock_qty ?? 0}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-3">
                  <label className="text-sm font-semibold text-ink-primary">
                    Purchase / Cost Price (₹) — Optional (Internal BI Only)
                  </label>
                  <Input
                    name="costPrice"
                    type="number"
                    min={0}
                    step="0.01"
                    defaultValue={
                      editing?.cost_price !== null &&
                      editing?.cost_price !== undefined
                        ? String(editing.cost_price)
                        : ""
                    }
                    placeholder="Leave blank if not tracked — never shown to customers"
                  />
                  <p className="text-xs text-ink-secondary">
                    Used strictly inside Owner/Manager Analytics for Cost-Based
                    Inventory Valuation and Estimated Gross Margin.
                  </p>
                </div>
              </div>

              {/* Descriptions, Warranty & Delivery */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Short Summary
                  </label>
                  <Input
                    name="shortDescription"
                    defaultValue={editing?.short_description ?? ""}
                    placeholder="1-line highlight shown on cards and Quick View"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Warranty Details
                  </label>
                  <Input
                    name="warrantySummary"
                    defaultValue={editing?.warranty_summary ?? ""}
                    placeholder="e.g. 1 Year Comprehensive, 10 Years Compressor"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Delivery Information
                  </label>
                  <Input
                    name="deliveryInfo"
                    defaultValue={editing?.delivery_info ?? ""}
                    placeholder="Verified local delivery timeline or pickup info"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Installation Information
                  </label>
                  <Input
                    name="installationInfo"
                    defaultValue={editing?.installation_info ?? ""}
                    placeholder="Brand installation & demo details"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-sm font-semibold text-ink-primary">
                    Full Product Description
                  </label>
                  <textarea
                    name="description"
                    rows={3}
                    defaultValue={editing?.description ?? ""}
                    className="w-full rounded-token-md border border-line bg-surface p-3 text-sm text-ink-primary"
                    placeholder="Detailed product overview for customers"
                  />
                </div>
              </div>

              {/* Delivery Pricing, Restrictions & Low-Stock Threshold */}
              <div className="space-y-3 rounded-token-md border border-line bg-canvas p-4">
                <div>
                  <p className="text-sm font-semibold text-ink-primary">
                    Delivery Pricing &amp; Stock Alert Rules
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Leave Product-Specific Delivery Charge blank to use the
                    Area&apos;s standard Porter rate. Entering a value replaces
                    the area rate for this product (never stacked).
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      Delivery Scope
                    </label>
                    <select
                      name="deliveryScope"
                      defaultValue={editing?.delivery_scope ?? "all_serviceable"}
                      className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                    >
                      <option value="all_serviceable">
                        All Configured Delivery Areas
                      </option>
                      <option value="local_only">
                        Local Areas Only (e.g. Sakoli)
                      </option>
                      <option value="pickup_only">
                        Sakoli Showroom Pickup Only
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      Product-Specific Delivery Charge (₹, optional)
                    </label>
                    <Input
                      name="customDeliveryFee"
                      type="number"
                      min={0}
                      step="1"
                      defaultValue={
                        editing?.custom_delivery_fee !== null &&
                        editing?.custom_delivery_fee !== undefined
                          ? String(editing.custom_delivery_fee)
                          : ""
                      }
                      placeholder="Blank = Area rate"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      Low-Stock Alert Threshold
                    </label>
                    <Input
                      name="lowStockThreshold"
                      type="number"
                      min={0}
                      max={999}
                      step="1"
                      defaultValue={editing?.low_stock_threshold ?? 3}
                    />
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-primary">
                  <input
                    type="checkbox"
                    name="pickupEligible"
                    defaultChecked={editing ? editing.pickup_eligible : true}
                    className="h-4 w-4 accent-brand-primary"
                  />
                  <span>Eligible for Free Sakoli Showroom Pickup</span>
                </label>
              </div>

              {/* Optional Tax / Billing Details (HSN & GST %) */}
              <div className="space-y-3 rounded-token-md border border-line bg-canvas p-4">
                <div>
                  <p className="text-sm font-semibold text-ink-primary">
                    Billing &amp; GST Tax Classification (Optional)
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Used only if Regular GST invoicing is enabled in Admin →
                    Billing Settings. Leave blank under Unregistered Retail Bill
                    mode.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      HSN Code (optional)
                    </label>
                    <Input
                      name="hsnCode"
                      defaultValue={editing?.hsn_code ?? ""}
                      placeholder="e.g. 84145120, 8415, 8418, 8528"
                      maxLength={20}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      GST Rate % (optional — 0, 5, 12, 18, 28 or custom)
                    </label>
                    <Input
                      name="gstRate"
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      defaultValue={
                        editing?.gst_rate !== null &&
                        editing?.gst_rate !== undefined
                          ? editing.gst_rate
                          : ""
                      }
                      placeholder="Leave blank to use Billing Settings fallback"
                    />
                  </div>
                </div>
              </div>

              {/* After-Sales: Return, Warranty & Installation Configuration */}
              <div className="space-y-3 rounded-token-md border border-line bg-canvas p-4">
                <div>
                  <p className="text-sm font-semibold text-ink-primary">
                    Return Window, Warranty &amp; Installation Rules
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Do not invent manufacturer warranty durations — enter only
                    verified brand/showroom terms. Leave Return Window blank to
                    use the store default (7 days).
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      Warranty Type
                    </label>
                    <select
                      name="warrantyType"
                      defaultValue={editing?.warranty_type ?? "manufacturer"}
                      className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                    >
                      <option value="manufacturer">Manufacturer Warranty</option>
                      <option value="seller">Seller (Showroom) Warranty</option>
                      <option value="manufacturer_and_seller">
                        Manufacturer + Seller Warranty
                      </option>
                      <option value="none">No Warranty</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      Warranty Duration (Months, optional)
                    </label>
                    <Input
                      name="warrantyDurationMonths"
                      type="number"
                      min={0}
                      max={240}
                      defaultValue={
                        editing?.warranty_duration_months !== null &&
                        editing?.warranty_duration_months !== undefined
                          ? editing.warranty_duration_months
                          : ""
                      }
                      placeholder="e.g. 12, 24"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      Warranty Provider (optional)
                    </label>
                    <Input
                      name="warrantyProvider"
                      defaultValue={editing?.warranty_provider ?? ""}
                      placeholder="e.g. Samsung India / Gonal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      Installation Availability
                    </label>
                    <select
                      name="installationMode"
                      defaultValue={editing?.installation_mode ?? "not_required"}
                      className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                    >
                      <option value="not_required">
                        Not Required (Plug &amp; Play)
                      </option>
                      <option value="brand_authorized">
                        Brand-Authorized Technician
                      </option>
                      <option value="showroom_technician">
                        Gonal Showroom Technician
                      </option>
                      <option value="optional">
                        Optional Installation Help
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      Installation Fee (₹ — 0 or blank = Free)
                    </label>
                    <Input
                      name="installationFee"
                      type="number"
                      min={0}
                      max={50000}
                      defaultValue={
                        editing?.installation_fee !== null &&
                        editing?.installation_fee !== undefined
                          ? editing.installation_fee
                          : ""
                      }
                      placeholder="0 for free installation"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-primary">
                      Return Window Override (Days, optional)
                    </label>
                    <Input
                      name="returnWindowDays"
                      type="number"
                      min={0}
                      max={365}
                      defaultValue={
                        editing?.return_window_days !== null &&
                        editing?.return_window_days !== undefined
                          ? editing.return_window_days
                          : ""
                      }
                      placeholder="Default: 7 days"
                    />
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-primary">
                  <input
                    type="checkbox"
                    name="isReturnable"
                    defaultChecked={editing ? editing.is_returnable !== false : true}
                    className="h-4 w-4 accent-brand-primary"
                  />
                  <span>
                    Eligible for Return / Replacement within configured window
                  </span>
                </label>
              </div>

              {/* Merchandising Labels */}
              <div className="flex flex-wrap gap-5 rounded-token-md border border-line bg-canvas p-4 text-sm">
                {[
                  { name: "isFeatured", label: "Featured Showcase", checked: editing?.is_featured },
                  { name: "isBestseller", label: "Bestseller", checked: editing?.is_bestseller },
                  { name: "isNewArrival", label: "New Arrival", checked: editing?.is_new_arrival },
                  { name: "isClearance", label: "Clearance", checked: editing?.is_clearance },
                ].map((flag) => (
                  <label
                    key={flag.name}
                    className="inline-flex cursor-pointer items-center gap-2 font-medium text-ink-primary"
                  >
                    <input
                      type="checkbox"
                      name={flag.name}
                      defaultChecked={Boolean(flag.checked)}
                      className="h-4 w-4 accent-brand-accent"
                    />
                    <span>{flag.label}</span>
                  </label>
                ))}
              </div>

              {/* Multi-Image Uploader */}
              <div className="space-y-3 rounded-token-md border border-line bg-canvas p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink-primary">
                      Product Images ({images.length})
                    </p>
                    <p className="text-xs text-ink-secondary">
                      Upload multiple photos (JPG/PNG/WebP/AVIF, max 5MB each).
                      Mark one as primary.
                    </p>
                  </div>
                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-token-md border border-line bg-surface px-3.5 text-xs font-semibold text-ink-primary hover:bg-subtle">
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>{uploading ? "Uploading..." : "Upload Photos"}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={handleFileUpload}
                      disabled={uploading}
                      className="sr-only"
                    />
                  </label>
                </div>

                {images.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {images.map((img, idx) => (
                      <div
                        key={`${img.url}-${idx}`}
                        className="space-y-2 rounded-token-md border border-line bg-surface p-2"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden rounded-token-sm bg-product-stage">
                          <Image
                            src={img.url}
                            alt={img.altText || "Product image"}
                            fill
                            sizes="180px"
                            className="object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setImages((prev) =>
                                prev.map((item, i) => ({
                                  ...item,
                                  isPrimary: i === idx,
                                }))
                              )
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-ink-primary"
                          >
                            <Star
                              className={
                                img.isPrimary
                                  ? "h-3.5 w-3.5 fill-amber-500 text-amber-500"
                                  : "h-3.5 w-3.5 text-ink-secondary"
                              }
                            />
                            <span>{img.isPrimary ? "Primary" : "Set Main"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setImages((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            aria-label="Remove image"
                            className="text-xs text-status-danger hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                        <Input
                          value={img.altText}
                          onChange={(e) =>
                            setImages((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, altText: e.target.value }
                                  : item
                              )
                            )
                          }
                          placeholder="Image alt text (SEO)"
                          aria-label={`Image ${idx + 1} alt text`}
                          className="h-8 text-[11px]"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Technical Specifications Builder */}
              <div className="space-y-3 rounded-token-md border border-line bg-canvas p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink-primary">
                      Technical Specifications
                    </p>
                    <p className="text-xs text-ink-secondary">
                      Used on Product Detail Pages and side-by-side Appliance
                      Comparison.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setSpecs((prev) => [
                        ...prev,
                        {
                          specGroup: "General",
                          specKey: "",
                          specValue: "",
                          isHighlight: false,
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Spec Row</span>
                  </Button>
                </div>

                <div className="space-y-2">
                  {specs.map((spec, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2 sm:grid-cols-12"
                    >
                      <Input
                        value={spec.specGroup}
                        onChange={(e) =>
                          setSpecs((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, specGroup: e.target.value }
                                : row
                            )
                          )
                        }
                        placeholder="Group (e.g. Cooling)"
                        className="sm:col-span-3"
                      />
                      <Input
                        value={spec.specKey}
                        onChange={(e) =>
                          setSpecs((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, specKey: e.target.value }
                                : row
                            )
                          )
                        }
                        placeholder="Spec (e.g. Capacity)"
                        className="sm:col-span-3"
                      />
                      <Input
                        value={spec.specValue}
                        onChange={(e) =>
                          setSpecs((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, specValue: e.target.value }
                                : row
                            )
                          )
                        }
                        placeholder="Value (e.g. 260 Litres)"
                        className="sm:col-span-4"
                      />
                      <div className="flex items-center justify-between gap-2 sm:col-span-2">
                        <label className="inline-flex items-center gap-1 text-xs text-ink-secondary">
                          <input
                            type="checkbox"
                            checked={spec.isHighlight}
                            onChange={(e) =>
                              setSpecs((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? { ...row, isHighlight: e.target.checked }
                                    : row
                                )
                              )
                            }
                          />
                          <span>Card</span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setSpecs((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove spec row"
                          className="text-xs text-status-danger hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <SeoSnippetFields
                key={`prod-seo-${editing?.id ?? "new"}`}
                pathPrefix="products"
                slugPreview={editing?.slug ?? "product-url-slug"}
                defaultTitle={editing?.name ?? "Product Name"}
                defaultDescription={
                  editing?.short_description ??
                  "Auto-generated product description with INR price and Sakoli showroom availability."
                }
                initialSeoTitle={editing?.seo_title}
                initialSeoDescription={editing?.seo_description}
                initialOgImageUrl={editing?.og_image_url}
              />

              <div className="flex flex-wrap gap-3">
                <Button
                  type="submit"
                  variant="accent"
                  size="lg"
                  disabled={isPending || uploading}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{editing ? "Update Product" : "Save Product"}</span>
                </Button>
                {editing && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={resetForm}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Product Inventory List */}
      <Card>
        <CardHeader>
          <CardTitle>Catalogue Inventory</CardTitle>
          <CardDescription>
            Publish, edit, duplicate, or archive products without writing code.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {products.length === 0 ? (
            <p className="rounded-token-md border border-dashed border-line p-8 text-center text-sm text-ink-secondary">
              No products added yet. Use the form above to add your first real
              appliance SKU.
            </p>
          ) : (
            products.map((product) => (
              <div
                key={product.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-token-md border border-line bg-canvas p-4"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-token-sm bg-product-stage">
                    {product.images[0]?.url ? (
                      <Image
                        src={product.images[0].url}
                        alt={product.name}
                        fill
                        sizes="56px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-400">
                        No photo
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-display text-sm font-bold text-ink-primary">
                        {product.name}
                      </p>
                      <Badge
                        variant={
                          product.status === "published"
                            ? "success"
                            : product.status === "draft"
                              ? "warning"
                              : "subtle"
                        }
                      >
                        {product.status}
                      </Badge>
                    </div>
                    <p className="price-numeric mt-0.5 text-xs text-ink-secondary">
                      SKU: {product.sku} • {product.categoryName} •{" "}
                      <strong className="text-ink-primary">
                        {formatINR(product.selling_price)}
                      </strong>{" "}
                      (MRP {formatINR(product.mrp)}) • Stock:{" "}
                      {product.stock_qty}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => startEdit(product)}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await duplicateProductAction(product.id);
                        setFeedback({
                          type: res.ok ? "success" : "error",
                          text: res.ok
                            ? res.message ?? "Duplicated."
                            : res.error ?? "Failed.",
                        });
                      })
                    }
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Duplicate</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const nextStatus =
                          product.status === "published"
                            ? "draft"
                            : "published";
                        const res = await updateProductStatusAction(
                          product.id,
                          nextStatus
                        );
                        setFeedback({
                          type: res.ok ? "success" : "error",
                          text: res.ok
                            ? res.message ?? "Updated."
                            : res.error ?? "Failed.",
                        });
                      })
                    }
                  >
                    <span>
                      {product.status === "published" ? "Unpublish" : "Publish"}
                    </span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const nextStatus =
                          product.status === "archived" ? "draft" : "archived";
                        const res = await updateProductStatusAction(
                          product.id,
                          nextStatus
                        );
                        setFeedback({
                          type: res.ok ? "success" : "error",
                          text: res.ok
                            ? res.message ?? "Updated."
                            : res.error ?? "Failed.",
                        });
                      })
                    }
                  >
                    <span>
                      {product.status === "archived" ? "Restore Draft" : "Archive"}
                    </span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => {
                      if (!window.confirm(`Delete "${product.name}"?`)) return;
                      startTransition(async () => {
                        const res = await deleteProductAction(product.id);
                        setFeedback({
                          type: res.ok ? "success" : "error",
                          text: res.ok
                            ? res.message ?? "Deleted."
                            : res.error ?? "Failed.",
                        });
                      });
                    }}
                    className="text-status-danger hover:bg-status-danger-bg"
                    aria-label={`Delete ${product.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Recent Inventory Movement History */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Inventory Movements</CardTitle>
          <CardDescription>
            Audit history of stock additions and adjustments logged to PostgreSQL.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {movements.length === 0 ? (
            <p className="rounded-token-md border border-dashed border-line p-5 text-center text-sm text-ink-secondary">
              No stock movements recorded yet.
            </p>
          ) : (
            movements.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-token-md border border-line bg-canvas px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Badge variant={m.delta >= 0 ? "success" : "warning"}>
                    {m.delta >= 0 ? `+${m.delta}` : m.delta}
                  </Badge>
                  <span className="font-semibold text-ink-primary">
                    {m.productName}
                  </span>
                  <span className="text-ink-secondary">({m.reason})</span>
                </div>
                <span className="price-numeric text-ink-secondary">
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(m.createdAt))}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
