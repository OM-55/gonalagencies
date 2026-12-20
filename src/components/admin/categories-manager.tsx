"use client";

import * as React from "react";
import Image from "next/image";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Trash2,
} from "lucide-react";
import {
  deleteCategoryAction,
  toggleCategoryActiveAction,
  upsertCategoryAction,
} from "@/app/(admin)/admin/categories/actions";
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

export interface AdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  image_url: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  og_image_url?: string | null;
  icon_key: string;
  sort_order: number;
  is_active: boolean;
  productCount: number;
  subcategoryCount: number;
}

const ICON_OPTIONS = [
  { value: "refrigerator", label: "Refrigerator" },
  { value: "washing-machine", label: "Washing Machine" },
  { value: "air-conditioner", label: "Air Conditioner" },
  { value: "television", label: "Television" },
  { value: "ceiling-fan", label: "Ceiling Fan" },
  { value: "table-fan", label: "Table Fan" },
  { value: "air-cooler", label: "Air Cooler" },
  { value: "appliance", label: "General Appliance" },
] as const;

export function CategoriesManager({
  categories,
}: {
  categories: AdminCategoryRow[];
}) {
  const [editing, setEditing] = React.useState<AdminCategoryRow | null>(null);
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
      const result = await upsertCategoryAction(formData);
      if (!result.ok) {
        setFeedback({ type: "error", text: result.error ?? "Save failed." });
        return;
      }
      setFeedback({
        type: "success",
        text: result.message ?? "Category saved.",
      });
      setEditing(null);
      formRef.current?.reset();
    });
  };

  const handleToggle = (row: AdminCategoryRow) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await toggleCategoryActiveAction(row.id, !row.is_active);
      setFeedback({
        type: result.ok ? "success" : "error",
        text: result.ok
          ? result.message ?? "Updated."
          : result.error ?? "Update failed.",
      });
    });
  };

  const handleDelete = (row: AdminCategoryRow) => {
    if (!window.confirm(`Delete category "${row.name}"?`)) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await deleteCategoryAction(row.id);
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
            Categories
          </h1>
          <p className="text-sm text-ink-secondary">
            Manage top-level appliance departments shown in Storefront navigation
            and homepage tiles.
          </p>
        </div>
        <Badge variant="subtle">{categories.length} total</Badge>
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
        {/* Form Card */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>
              {editing ? `Edit "${editing.name}"` : "Add New Category"}
            </CardTitle>
            <CardDescription>
              Categories with products cannot be deleted until products are
              reassigned or archived.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              ref={formRef}
              key={editing?.id ?? "new-category"}
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              {editing && <input type="hidden" name="id" value={editing.id} />}

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink-primary">
                  Category Name *
                </label>
                <Input
                  name="name"
                  required
                  defaultValue={editing?.name ?? ""}
                  placeholder="e.g. Refrigerators"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    URL Slug
                  </label>
                  <Input
                    name="slug"
                    defaultValue={editing?.slug ?? ""}
                    placeholder="auto-generated"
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
                    defaultValue={editing?.sort_order ?? categories.length}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink-primary">
                  Short Tagline
                </label>
                <Input
                  name="tagline"
                  defaultValue={editing?.tagline ?? ""}
                  placeholder="Single door, double door & convertible cooling"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink-primary">
                  Description
                </label>
                <textarea
                  name="description"
                  rows={2}
                  defaultValue={editing?.description ?? ""}
                  placeholder="Optional detailed category description"
                  className="w-full rounded-token-md border border-line bg-surface p-2.5 text-sm text-ink-primary"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Fallback Icon
                  </label>
                  <select
                    name="iconKey"
                    defaultValue={editing?.icon_key ?? "appliance"}
                    className="flex min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                  >
                    {ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Visibility
                  </label>
                  <select
                    name="isActive"
                    defaultValue={String(editing?.is_active ?? true)}
                    className="flex min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                  >
                    <option value="true">Active (Visible)</option>
                    <option value="false">Hidden</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink-primary">
                  Category Image URL (or upload below)
                </label>
                <Input
                  name="imageUrl"
                  defaultValue={editing?.image_url ?? ""}
                  placeholder="/images/cat-refrigerator.jpg or https://..."
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink-primary">
                  Upload Category Photo (JPG/PNG/WebP/AVIF, max 5MB)
                </label>
                <input
                  name="imageFile"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="block w-full rounded-token-md border border-line bg-canvas p-2 text-xs text-ink-secondary"
                />
              </div>

              <SeoSnippetFields
                key={`cat-seo-${editing?.id ?? "new"}`}
                pathPrefix="categories"
                slugPreview={editing?.slug ?? "category-slug"}
                defaultTitle={
                  editing?.name
                    ? `${editing.name} — Gonal Showroom, Sakoli`
                    : "Category Name — Gonal Showroom, Sakoli"
                }
                defaultDescription={
                  editing?.tagline ??
                  "Shop genuine home appliances at Gonal Showroom, Sakoli (near Bhandara, Maharashtra) with brand warranty and local delivery."
                }
                initialSeoTitle={editing?.seo_title}
                initialSeoDescription={editing?.seo_description}
                initialOgImageUrl={editing?.og_image_url}
              />

              <div className="flex flex-wrap gap-2 pt-2">
                <Button type="submit" variant="accent" disabled={isPending}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{editing ? "Update Category" : "Create Category"}</span>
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

        {/* List Card */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>All Categories</CardTitle>
            <CardDescription>
              Ordered by sort order. Disabled categories stay hidden from
              shoppers without deleting products.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {categories.length === 0 ? (
              <p className="rounded-token-md border border-dashed border-line p-6 text-center text-sm text-ink-secondary">
                No categories in PostgreSQL yet. Create your first department on
                the left (e.g. Refrigerators, Washing Machines, Air
                Conditioners).
              </p>
            ) : (
              categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-token-md border border-line bg-canvas p-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {cat.image_url ? (
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-token-sm bg-product-stage">
                        <Image
                          src={cat.image_url}
                          alt={cat.name}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-token-sm bg-subtle text-xs font-bold text-ink-secondary">
                        #{cat.sort_order}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-display text-sm font-bold text-ink-primary">
                          {cat.name}
                        </p>
                        <Badge variant={cat.is_active ? "success" : "subtle"}>
                          {cat.is_active ? "Active" : "Hidden"}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-ink-secondary">
                        /{cat.slug} • Order {cat.sort_order} •{" "}
                        {cat.subcategoryCount} subcats • {cat.productCount}{" "}
                        products
                      </p>
                      {cat.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-ink-secondary">
                          {cat.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => setEditing(cat)}
                      aria-label={`Edit ${cat.name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleToggle(cat)}
                      aria-label={
                        cat.is_active
                          ? `Hide ${cat.name}`
                          : `Enable ${cat.name}`
                      }
                    >
                      {cat.is_active ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleDelete(cat)}
                      aria-label={`Delete ${cat.name}`}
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
