"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Edit3, Plus, Trash2 } from "lucide-react";
import {
  deleteSubcategoryAction,
  upsertSubcategoryAction,
} from "@/app/(admin)/admin/subcategories/actions";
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

export interface AdminSubcategoryRow {
  id: string;
  category_id: string;
  categoryName: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  productCount: number;
}

export function SubcategoriesManager({
  categories,
  subcategories,
}: {
  categories: { id: string; name: string }[];
  subcategories: AdminSubcategoryRow[];
}) {
  const [editing, setEditing] = React.useState<AdminSubcategoryRow | null>(
    null
  );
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
      const result = await upsertSubcategoryAction(formData);
      if (!result.ok) {
        setFeedback({ type: "error", text: result.error ?? "Save failed." });
        return;
      }
      setFeedback({
        type: "success",
        text: result.message ?? "Subcategory saved.",
      });
      setEditing(null);
      formRef.current?.reset();
    });
  };

  const handleDelete = (row: AdminSubcategoryRow) => {
    if (!window.confirm(`Delete subcategory "${row.name}"?`)) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await deleteSubcategoryAction(row.id);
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
            Subcategories
          </h1>
          <p className="text-sm text-ink-secondary">
            Organize products inside parent categories (e.g. Split AC, Window
            AC, Front Load, Top Load).
          </p>
        </div>
        <Badge variant="subtle">{subcategories.length} total</Badge>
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
              {editing ? `Edit "${editing.name}"` : "Add New Subcategory"}
            </CardTitle>
            <CardDescription>
              Assign each subcategory to an active parent category.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {categories.length === 0 ? (
              <p className="text-sm text-ink-secondary">
                Create at least one Category first before adding subcategories.
              </p>
            ) : (
              <form
                ref={formRef}
                key={editing?.id ?? "new-sub"}
                onSubmit={handleSubmit}
                className="space-y-4"
              >
                {editing && (
                  <input type="hidden" name="id" value={editing.id} />
                )}

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Parent Category *
                  </label>
                  <select
                    name="categoryId"
                    required
                    defaultValue={editing?.category_id ?? categories[0]?.id}
                    className="flex min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink-primary">
                    Subcategory Name *
                  </label>
                  <Input
                    name="name"
                    required
                    defaultValue={editing?.name ?? ""}
                    placeholder="e.g. Double Door"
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
                      defaultValue={editing?.sort_order ?? subcategories.length}
                    />
                  </div>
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

                <div className="flex flex-wrap gap-2 pt-2">
                  <Button type="submit" variant="accent" disabled={isPending}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {editing ? "Update Subcategory" : "Create Subcategory"}
                    </span>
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
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>All Subcategories</CardTitle>
            <CardDescription>
              Displayed inside Header category mega-menus and catalog filters.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {subcategories.length === 0 ? (
              <p className="rounded-token-md border border-dashed border-line p-6 text-center text-sm text-ink-secondary">
                No subcategories yet.
              </p>
            ) : (
              subcategories.map((sub) => (
                <div
                  key={sub.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-token-md border border-line bg-canvas p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-bold text-ink-primary">
                        {sub.name}
                      </p>
                      <Badge variant="primary">{sub.categoryName}</Badge>
                      <Badge variant={sub.is_active ? "success" : "subtle"}>
                        {sub.is_active ? "Active" : "Hidden"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      /{sub.slug} • Order {sub.sort_order} • {sub.productCount}{" "}
                      products
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => setEditing(sub)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleDelete(sub)}
                      aria-label={`Delete ${sub.name}`}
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
