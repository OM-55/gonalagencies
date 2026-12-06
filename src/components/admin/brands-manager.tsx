"use client";

import * as React from "react";
import Image from "next/image";
import { AlertCircle, CheckCircle2, Edit3, Plus, Trash2 } from "lucide-react";
import {
  deleteBrandAction,
  upsertBrandAction,
} from "@/app/(admin)/admin/brands/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export interface AdminBrandRow {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  monogram: string;
  category_focus: string | null;
  sort_order: number;
  is_active: boolean;
  productCount: number;
}

export function BrandsManager({ brands }: { brands: AdminBrandRow[] }) {
  const [editing, setEditing] = React.useState<AdminBrandRow | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const formRef = React.useRef<HTMLFormElement | null>(null);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setFeedback(null);

    startTransition(async () => {
      const result = await upsertBrandAction(formData);
      if (!result.ok) {
        setFeedback({ type: "error", text: result.error ?? "Save failed." });
        return;
      }
      setFeedback({
        type: "success",
        text: result.message ?? "Brand saved.",
      });
      setEditing(null);
      formRef.current?.reset();
    });
  };

  const handleDelete = (row: AdminBrandRow) => {
    if (!window.confirm(`Delete brand "${row.name}"?`)) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await deleteBrandAction(row.id);
      setFeedback({
        type: result.ok ? "success" : "error",
        text: result.ok
          ? result.message ?? "Deleted."
          : result.error ?? "Delete failed.",
      });
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink-primary">
            Brands
          </h1>
          <p className="text-sm text-ink-secondary">
            Manage appliance brands carried at your showroom. Only brands you
            add appear in the Storefront brand showcase.
          </p>
        </div>
        <Badge variant="subtle">{brands.length} total</Badge>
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

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>
              {editing ? `Edit "${editing.name}"` : "Add New Brand"}
            </CardTitle>
            <CardDescription>
              Upload a clean PNG/WebP brand logo or use a short 2–3 letter
              monogram.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              ref={formRef}
              key={editing?.id ?? "new-brand"}
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              {editing && <input type="hidden" name="id" value={editing.id} />}

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink-primary">
                  Brand Name *
                </label>
                <Input
                  name="name"
                  required
                  defaultValue={editing?.name ?? ""}
                  placeholder="Enter brand name carried in-store"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Monogram
                  </label>
                  <Input
                    name="monogram"
                    maxLength={4}
                    defaultValue={editing?.monogram ?? ""}
                    placeholder="e.g. BR"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Sort Order
                  </label>
                  <Input
                    name="sortOrder"
                    type="number"
                    min={0}
                    defaultValue={editing?.sort_order ?? brands.length}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Status
                  </label>
                  <select
                    name="isActive"
                    defaultValue={String(editing?.is_active ?? true)}
                    className="flex min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                  >
                    <option value="true">Active</option>
                    <option value="false">Hidden</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink-primary">
                  Appliance Focus
                </label>
                <Input
                  name="categoryFocus"
                  defaultValue={editing?.category_focus ?? ""}
                  placeholder="e.g. Refrigerators, Washing Machines & ACs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink-primary">
                  Logo URL (optional)
                </label>
                <Input
                  name="logoUrl"
                  defaultValue={editing?.logo_url ?? ""}
                  placeholder="https://..."
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink-primary">
                  Upload Brand Logo (JPG/PNG/WebP/AVIF, max 5MB)
                </label>
                <input
                  name="logoFile"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="block w-full rounded-token-md border border-line bg-canvas p-2 text-xs text-ink-secondary"
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button type="submit" variant="accent" disabled={isPending}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{editing ? "Update Brand" : "Create Brand"}</span>
                </Button>
                {editing && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditing(null)}
                  >
                    Cancel Edit
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Carried Brands</CardTitle>
            <CardDescription>
              Displayed on the storefront Shop by Brand section and product
              filters.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {brands.length === 0 ? (
              <p className="rounded-token-md border border-dashed border-line p-6 text-center text-sm text-ink-secondary">
                No brands added yet. Add the electronics brands stocked at your
                showroom on the left.
              </p>
            ) : (
              brands.map((brand) => (
                <div
                  key={brand.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-token-md border border-line bg-canvas p-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {brand.logo_url ? (
                      <div className="relative h-11 w-16 shrink-0 overflow-hidden rounded-token-sm bg-surface p-1">
                        <Image
                          src={brand.logo_url}
                          alt={brand.name}
                          fill
                          sizes="64px"
                          className="object-contain p-1"
                        />
                      </div>
                    ) : (
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-token-sm bg-subtle font-display text-sm font-bold text-ink-primary">
                        {brand.monogram}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-display text-sm font-bold text-ink-primary">
                          {brand.name}
                        </p>
                        <Badge variant={brand.is_active ? "success" : "subtle"}>
                          {brand.is_active ? "Active" : "Hidden"}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-ink-secondary">
                        {brand.category_focus || "Home Appliances"} •{" "}
                        {brand.productCount} products
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => setEditing(brand)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleDelete(brand)}
                      aria-label={`Delete ${brand.name}`}
                      className="text-status-danger hover:bg-status-danger-bg"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
