"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  ImagePlus,
  LayoutTemplate,
  Loader2,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Search,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { AdminHomepageBuilderData } from "@/lib/homepage/server";
import {
  BUILTIN_BANNER_LIBRARY,
  HOMEPAGE_STARTER_TEMPLATES,
  SECTION_LAYOUT_OPTIONS,
  type HomepageSectionConfig,
  type HomepageSectionLayout,
  type HomepageSectionRecord,
  type HomepageSectionType,
  type HomepageSourceMode,
  type HomepageSurfaceTone,
} from "@/lib/homepage/types";
import {
  publishHomepageSectionsAction,
  saveStoreBrandingAction,
  uploadBrandingLogoAction,
  uploadHomepageBannerAction,
} from "@/app/(admin)/admin/homepage/actions";
import { HomepageSectionsRenderer } from "@/components/storefront/homepage/homepage-sections-renderer";
import { StorefrontStateProvider } from "@/components/storefront/storefront-state-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatINR } from "@/lib/utils";

function makeSectionKey(title: string): string {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36) || "section";
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}

const SECTION_TYPE_LABELS: Record<HomepageSectionType, string> = {
  hero: "Hero Banner",
  category_showcase: "Categories",
  product_collection: "Product Collection",
  editorial_banner: "Promo Banner",
  brand_showcase: "Brands Wall",
  trust_pillars: "Trust Pillars",
};

const SOURCE_MODE_OPTIONS: readonly {
  value: HomepageSourceMode;
  label: string;
  hint: string;
}[] = [
  {
    value: "manual_products",
    label: "Curated Products (Any Category)",
    hint: "Handpick products from multiple categories (e.g. AC + Fans + Coolers).",
  },
  {
    value: "categories",
    label: "Entire Categories",
    hint: "Automatically show published products from selected categories.",
  },
  {
    value: "subcategories",
    label: "Specific Subcategories",
    hint: "Pull products from chosen subcategories.",
  },
  {
    value: "flag_bestsellers",
    label: "Smart: Bestsellers",
    hint: "Products marked Bestseller in Admin.",
  },
  {
    value: "flag_new_arrivals",
    label: "Smart: New Arrivals",
    hint: "Products marked New Arrival in Admin.",
  },
  {
    value: "flag_featured",
    label: "Smart: Featured",
    hint: "Products marked Featured in Admin.",
  },
  {
    value: "flag_clearance",
    label: "Smart: Clearance / Offers",
    hint: "Products marked Clearance in Admin.",
  },
  {
    value: "all_latest",
    label: "Smart: Latest Published",
    hint: "Most recently published appliances.",
  },
];

export function HomepageBuilderClient({
  initialData,
}: {
  initialData: AdminHomepageBuilderData;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<"builder" | "branding">(
    "builder"
  );
  const [viewMode, setViewMode] = React.useState<"edit" | "preview">("edit");
  const [previewDevice, setPreviewDevice] = React.useState<"desktop" | "mobile">(
    "desktop"
  );

  // Working sections state (previewable BEFORE publishing to live storefront!)
  const [sections, setSections] = React.useState<HomepageSectionRecord[]>(
    initialData.sections
  );
  const [selectedId, setSelectedId] = React.useState<string>(
    initialData.sections[0]?.id ?? ""
  );
  const [showTemplatePicker, setShowTemplatePicker] = React.useState(false);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const [productSearch, setProductSearch] = React.useState("");

  const [isDirty, setIsDirty] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);
  const [uploadingBanner, setUploadingBanner] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Store branding state
  const [branding, setBranding] = React.useState(initialData.branding);
  const [savingBranding, setSavingBranding] = React.useState(false);
  const [uploadingLogo, setUploadingLogo] = React.useState<
    "light" | "dark" | null
  >(null);

  const selectedSection =
    sections.find((s) => s.id === selectedId) ?? sections[0] ?? null;

  const updateSections = React.useCallback(
    (updater: (prev: HomepageSectionRecord[]) => HomepageSectionRecord[]) => {
      setSections((prev) =>
        updater(prev).map((s, idx) => ({ ...s, sortOrder: idx + 1 }))
      );
      setIsDirty(true);
      setFeedback(null);
    },
    []
  );

  const updateSelectedSection = React.useCallback(
    (patch: Partial<HomepageSectionRecord>) => {
      if (!selectedSection) return;
      updateSections((prev) =>
        prev.map((s) => (s.id === selectedSection.id ? { ...s, ...patch } : s))
      );
    },
    [selectedSection, updateSections]
  );

  const updateSelectedConfig = React.useCallback(
    (patch: Partial<HomepageSectionConfig>) => {
      if (!selectedSection) return;
      updateSections((prev) =>
        prev.map((s) =>
          s.id === selectedSection.id
            ? { ...s, config: { ...s.config, ...patch } }
            : s
        )
      );
    },
    [selectedSection, updateSections]
  );

  const handleAddFromTemplate = (
    template: (typeof HOMEPAGE_STARTER_TEMPLATES)[number]
  ) => {
    const newId = `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextSection: HomepageSectionRecord = {
      id: newId,
      sectionKey: makeSectionKey(template.title),
      title: template.title,
      sortOrder: sections.length + 1,
      isVisible: true,
      config: {
        ...template.config,
        productIds: [...template.config.productIds],
        categoryIds: [...template.config.categoryIds],
        subcategoryIds: [...template.config.subcategoryIds],
      },
    };
    updateSections((prev) => [...prev, nextSection]);
    setSelectedId(newId);
    setShowTemplatePicker(false);
    setViewMode("edit");
  };

  const handleDuplicateSection = (target: HomepageSectionRecord) => {
    const newId = `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const copy: HomepageSectionRecord = {
      ...target,
      id: newId,
      sectionKey: makeSectionKey(`${target.title}-copy`),
      title: `${target.title} (Copy)`,
      config: {
        ...target.config,
        productIds: [...target.config.productIds],
        categoryIds: [...target.config.categoryIds],
        subcategoryIds: [...target.config.subcategoryIds],
      },
    };
    updateSections((prev) => {
      const idx = prev.findIndex((s) => s.id === target.id);
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setSelectedId(newId);
  };

  const handleDeleteSection = (targetId: string) => {
    if (sections.length <= 1) {
      setFeedback({
        type: "error",
        text: "Keep at least one section on the homepage.",
      });
      return;
    }
    updateSections((prev) => prev.filter((s) => s.id !== targetId));
    if (selectedId === targetId) {
      const remaining = sections.filter((s) => s.id !== targetId);
      setSelectedId(remaining[0]?.id ?? "");
    }
  };

  const handleMoveSection = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sections.length) return;
    updateSections((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  };

  const handleDropOnSection = (dropIndex: number) => {
    if (dragIndex === null || dragIndex === dropIndex) {
      setDragIndex(null);
      return;
    }
    updateSections((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(dragIndex, 1);
      copy.splice(dropIndex, 0, moved);
      return copy;
    });
    setDragIndex(null);
  };

  const handleBannerFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selectedSection) return;
    setUploadingBanner(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await uploadHomepageBannerAction(fd);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      updateSelectedConfig({ bannerImageUrl: res.url });
      setFeedback({
        type: "success",
        text: "Banner uploaded to storage. Click Publish Homepage to push live.",
      });
    } finally {
      setUploadingBanner(false);
    }
  };

  const handlePublish = async () => {
    if (publishing) return;
    setPublishing(true);
    setFeedback(null);
    try {
      const payload = JSON.stringify({
        sections: sections.map((s, idx) => ({
          id: s.id,
          sectionKey: s.sectionKey,
          title: s.title,
          sortOrder: idx + 1,
          isVisible: s.isVisible,
          config: s.config,
        })),
      });

      const res = await publishHomepageSectionsAction(payload);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      setIsDirty(false);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setPublishing(false);
    }
  };

  const handleResetDraft = () => {
    setSections(initialData.sections);
    setSelectedId(initialData.sections[0]?.id ?? "");
    setIsDirty(false);
    setFeedback(null);
  };

  const handleLogoUpload = async (
    variant: "light" | "dark",
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingLogo(variant);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await uploadBrandingLogoAction(fd);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setBranding((prev) => ({
        ...prev,
        ...(variant === "light"
          ? { logoLightUrl: res.url }
          : { logoDarkUrl: res.url }),
      }));
      setFeedback({
        type: "success",
        text: `${variant === "light" ? "Light" : "Dark"} logo uploaded. Click Save Store Branding to publish.`,
      });
    } finally {
      setUploadingLogo(null);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingBranding) return;
    setSavingBranding(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("storeName", branding.storeName);
      fd.append("storeDescription", branding.storeDescription ?? "");
      fd.append("logoLightUrl", branding.logoLightUrl ?? "");
      fd.append("logoDarkUrl", branding.logoDarkUrl ?? "");
      fd.append("contactPhone", branding.contactPhone ?? "");
      fd.append("contactWhatsApp", branding.contactWhatsApp ?? "");
      fd.append("contactEmail", branding.contactEmail ?? "");
      fd.append("storeAddress", branding.storeAddress ?? "");
      fd.append("storeHours", branding.storeHours ?? "");

      const res = await saveStoreBrandingAction(fd);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } finally {
      setSavingBranding(false);
    }
  };

  const filteredPickerProducts = React.useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return initialData.products;
    return initialData.products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.brandName.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
    );
  }, [initialData.products, productSearch]);

  const allSubcategories = React.useMemo(
    () =>
      initialData.categories.flatMap((cat) =>
        cat.subcategories.map((sub) => ({
          ...sub,
          categoryName: cat.name,
        }))
      ),
    [initialData.categories]
  );

  const compatibleLayouts = React.useMemo(() => {
    if (!selectedSection) return SECTION_LAYOUT_OPTIONS;
    const matched = SECTION_LAYOUT_OPTIONS.filter((opt) =>
      opt.compatibleTypes.includes(selectedSection.config.sectionType)
    );
    return matched.length > 0 ? matched : SECTION_LAYOUT_OPTIONS;
  }, [selectedSection]);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Header & Top Actions */}
      <div className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-ink-primary">
              Branding &amp; Homepage Builder
            </h1>
            {isDirty && (
              <Badge variant="warning">Unpublished Changes</Badge>
            )}
          </div>
          <p className="text-sm text-ink-secondary">
            Build curated cross-category collections, upload banners, reorder
            sections, preview desktop &amp; mobile, and publish live to Gonal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-token-md border border-line bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab("builder")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-token-sm px-3 py-1.5 text-xs font-semibold transition-colors",
                activeTab === "builder"
                  ? "bg-brand-primary text-brand-primary-fg"
                  : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Homepage Sections</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("branding")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-token-sm px-3 py-1.5 text-xs font-semibold transition-colors",
                activeTab === "branding"
                  ? "bg-brand-primary text-brand-primary-fg"
                  : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Store Branding</span>
            </button>
          </div>

          {activeTab === "builder" && (
            <>
              <Button
                type="button"
                size="sm"
                variant={viewMode === "preview" ? "primary" : "outline"}
                onClick={() =>
                  setViewMode((prev) => (prev === "edit" ? "preview" : "edit"))
                }
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>
                  {viewMode === "preview" ? "Back to Editor" : "Preview Changes"}
                </span>
              </Button>

              {isDirty && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleResetDraft}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Discard</span>
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant="accent"
                disabled={publishing}
                onClick={handlePublish}
              >
                {publishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Publishing…</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>Publish Homepage</span>
                  </>
                )}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center justify-between gap-3 rounded-token-md border px-4 py-3 text-sm",
            feedback.type === "error"
              ? "border-status-danger/30 bg-status-danger-bg text-status-danger"
              : "border-status-success/30 bg-status-success-bg text-status-success"
          )}
        >
          <span className="flex items-center gap-2 font-medium">
            {feedback.type === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <Link
            href="/"
            target="_blank"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-bold underline"
          >
            <span>Open Live Site</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* =====================================================================
          TAB 1: HOMEPAGE BUILDER & LIVE PREVIEW
         ===================================================================== */}
      {activeTab === "builder" ? (
        viewMode === "preview" ? (
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-subtle px-4 py-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-brand-accent" />
                <span className="text-sm font-bold text-ink-primary">
                  Interactive Pre-Publish Preview ({sections.filter((s) => s.isVisible).length} visible sections)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-token-md border border-line bg-surface p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("desktop")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-token-sm px-2.5 py-1 text-xs font-semibold",
                      previewDevice === "desktop"
                        ? "bg-brand-primary text-brand-primary-fg"
                        : "text-ink-secondary"
                    )}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("mobile")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-token-sm px-2.5 py-1 text-xs font-semibold",
                      previewDevice === "mobile"
                        ? "bg-brand-primary text-brand-primary-fg"
                        : "text-ink-secondary"
                    )}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>Mobile (390px)</span>
                  </button>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="accent"
                  disabled={publishing}
                  onClick={handlePublish}
                >
                  {publishing ? "Publishing…" : "Publish Live"}
                </Button>
              </div>
            </div>

            <div className="flex justify-center bg-subtle/70 p-4">
              <div
                className={cn(
                  "storefront-theme overflow-x-clip rounded-xl border border-line bg-canvas text-ink-primary shadow-xl transition-all",
                  previewDevice === "mobile" ? "w-[390px] max-w-full" : "w-full"
                )}
              >
                <StorefrontStateProvider>
                  <HomepageSectionsRenderer
                    sections={sections}
                    brand={branding}
                    categories={initialData.categories}
                    brands={initialData.brands}
                    products={initialData.products}
                    previewMode={true}
                  />
                </StorefrontStateProvider>
              </div>
            </div>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            {/* LEFT 5 COLUMNS: Ordered Sections List + Starter Templates */}
            <div className="space-y-4 lg:col-span-5">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-line pb-3.5">
                  <CardTitle className="text-base">
                    Sections ({sections.length})
                  </CardTitle>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => setShowTemplatePicker((v) => !v)}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Add Section</span>
                  </Button>
                </CardHeader>

                <CardContent className="space-y-3 pt-4">
                  {/* Add Section Starter Templates */}
                  {showTemplatePicker && (
                    <div className="space-y-2.5 rounded-token-md border border-brand-primary/30 bg-subtle/60 p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold uppercase tracking-wider text-brand-primary">
                          Choose a Section Template
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowTemplatePicker(false)}
                          aria-label="Close templates"
                          className="text-ink-secondary hover:text-ink-primary"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                        {HOMEPAGE_STARTER_TEMPLATES.map((tpl) => (
                          <button
                            key={tpl.templateId}
                            type="button"
                            onClick={() => handleAddFromTemplate(tpl)}
                            className="flex items-center justify-between gap-2 rounded-token-sm border border-line bg-surface px-3 py-2 text-left transition-colors hover:border-brand-primary hover:bg-brand-primary/[0.04]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-ink-primary">
                                {tpl.label}
                              </p>
                              <p className="truncate text-[11px] text-ink-secondary">
                                {tpl.config.layout.replaceAll("_", " ")}
                              </p>
                            </div>
                            <Badge variant="subtle" className="shrink-0 text-[10px]">
                              {tpl.badge}
                            </Badge>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Draggable Ordered Section Rows */}
                  <div className="space-y-2">
                    {sections.map((section, index) => {
                      const active = selectedSection?.id === section.id;
                      return (
                        <div
                          key={section.id}
                          draggable
                          onDragStart={() => setDragIndex(index)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropOnSection(index)}
                          onClick={() => setSelectedId(section.id)}
                          className={cn(
                            "flex cursor-pointer items-center gap-2 rounded-token-md border p-2.5 transition-colors",
                            active
                              ? "border-brand-primary bg-brand-primary/[0.06]"
                              : "border-line bg-canvas hover:border-brand-primary/40",
                            !section.isVisible && "opacity-60"
                          )}
                        >
                          <span
                            className="cursor-grab text-ink-secondary"
                            title="Drag to reorder"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="price-numeric text-[11px] font-bold text-ink-secondary">
                                {index + 1}.
                              </span>
                              <p className="truncate text-sm font-bold text-ink-primary">
                                {section.title}
                              </p>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
                              <span>
                                {SECTION_TYPE_LABELS[section.config.sectionType]}
                              </span>
                              <span>·</span>
                              <span>
                                {section.config.layout.replaceAll("_", " ")}
                              </span>
                              {!section.isVisible && (
                                <Badge variant="subtle" className="text-[10px]">
                                  Hidden
                                </Badge>
                              )}
                            </div>
                          </div>

                          <div
                            className="flex shrink-0 items-center gap-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              aria-label={`Move ${section.title} up`}
                              disabled={index === 0}
                              onClick={() => handleMoveSection(index, -1)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-secondary hover:bg-subtle disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${section.title} down`}
                              disabled={index === sections.length - 1}
                              onClick={() => handleMoveSection(index, 1)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-secondary hover:bg-subtle disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={
                                section.isVisible
                                  ? `Hide ${section.title}`
                                  : `Show ${section.title}`
                              }
                              onClick={() =>
                                updateSections((prev) =>
                                  prev.map((s) =>
                                    s.id === section.id
                                      ? { ...s, isVisible: !s.isVisible }
                                      : s
                                  )
                                )
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-secondary hover:bg-subtle"
                            >
                              {section.isVisible ? (
                                <Eye className="h-3.5 w-3.5 text-status-success" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* RIGHT 7 COLUMNS: Selected Section Configuration Editor */}
            <div className="lg:col-span-7">
              {selectedSection ? (
                <Card>
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                    <div className="space-y-0.5">
                      <CardTitle className="text-base">
                        Edit Section: {selectedSection.title}
                      </CardTitle>
                      <p className="font-mono text-[11px] text-ink-secondary">
                        key: {selectedSection.sectionKey}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleDuplicateSection(selectedSection)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Duplicate</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDeleteSection(selectedSection.id)}
                        className="text-status-danger hover:bg-status-danger-bg"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-5 pt-5">
                    {/* Basic Title, Eyebrow, Subtitle */}
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <div className="space-y-1 sm:col-span-2">
                        <label
                          htmlFor="hp-title"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Section Title *
                        </label>
                        <Input
                          id="hp-title"
                          value={selectedSection.title}
                          onChange={(e) =>
                            updateSelectedSection({ title: e.target.value })
                          }
                          placeholder="e.g. Explore Cooling Range"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="hp-eyebrow"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Eyebrow Tag
                        </label>
                        <Input
                          id="hp-eyebrow"
                          value={selectedSection.config.eyebrow}
                          onChange={(e) =>
                            updateSelectedConfig({ eyebrow: e.target.value })
                          }
                          placeholder="e.g. Curated Collection"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="hp-tone"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Surface Style
                        </label>
                        <select
                          id="hp-tone"
                          value={selectedSection.config.surfaceTone}
                          onChange={(e) =>
                            updateSelectedConfig({
                              surfaceTone: e.target.value as HomepageSurfaceTone,
                            })
                          }
                          className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                        >
                          <option value="canvas">Clean Canvas</option>
                          <option value="surface">Elevated Surface</option>
                          <option value="accent_band">Brand Primary Band</option>
                          <option value="dark_editorial">Dark Editorial Slate</option>
                        </select>
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label
                          htmlFor="hp-subtitle"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Subtitle / Description
                        </label>
                        <textarea
                          id="hp-subtitle"
                          rows={2}
                          maxLength={320}
                          value={selectedSection.config.subtitle}
                          onChange={(e) =>
                            updateSelectedConfig({ subtitle: e.target.value })
                          }
                          placeholder="Short description shown under the section heading..."
                          className="w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-sm text-ink-primary focus:border-brand-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Section Type & Layout Selector */}
                    <div className="grid gap-3.5 border-t border-line pt-4 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="hp-type"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Section Type
                        </label>
                        <select
                          id="hp-type"
                          value={selectedSection.config.sectionType}
                          onChange={(e) => {
                            const nextType = e.target
                              .value as HomepageSectionType;
                            const firstLayout =
                              SECTION_LAYOUT_OPTIONS.find((l) =>
                                l.compatibleTypes.includes(nextType)
                              )?.value ?? "product_grid";
                            updateSelectedConfig({
                              sectionType: nextType,
                              layout: firstLayout,
                            });
                          }}
                          className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                        >
                          <option value="hero">Hero Banner</option>
                          <option value="category_showcase">Category Showcase</option>
                          <option value="product_collection">
                            Curated Product Collection
                          </option>
                          <option value="editorial_banner">
                            Promotional / Editorial Banner
                          </option>
                          <option value="brand_showcase">Brand Showcase Wall</option>
                          <option value="trust_pillars">Showroom Trust Pillars</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="hp-layout"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Visual Layout
                        </label>
                        <select
                          id="hp-layout"
                          value={selectedSection.config.layout}
                          onChange={(e) =>
                            updateSelectedConfig({
                              layout: e.target.value as HomepageSectionLayout,
                            })
                          }
                          className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                        >
                          {compatibleLayouts.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* CTAs */}
                    <div className="grid gap-3.5 border-t border-line pt-4 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="hp-cta-label"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Primary CTA Label
                        </label>
                        <Input
                          id="hp-cta-label"
                          value={selectedSection.config.ctaLabel}
                          onChange={(e) =>
                            updateSelectedConfig({ ctaLabel: e.target.value })
                          }
                          placeholder="e.g. Shop Cooling"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="hp-cta-href"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Primary CTA Link
                        </label>
                        <Input
                          id="hp-cta-href"
                          value={selectedSection.config.ctaHref}
                          onChange={(e) =>
                            updateSelectedConfig({ ctaHref: e.target.value })
                          }
                          placeholder="/products"
                        />
                      </div>
                    </div>

                    {/* Banner / Background Image Upload + Built-in Studio Library */}
                    {(selectedSection.config.sectionType === "hero" ||
                      selectedSection.config.sectionType === "editorial_banner" ||
                      selectedSection.config.layout === "asymmetric_collection" ||
                      selectedSection.config.layout === "spotlight_banner") && (
                      <div className="space-y-3 border-t border-line pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                            Section Banner / Background Image
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-token-sm border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-brand-primary hover:border-brand-primary">
                            {uploadingBanner ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {uploadingBanner ? "Uploading…" : "Upload Image"}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/avif"
                              onChange={handleBannerFileUpload}
                              className="sr-only"
                            />
                          </label>
                        </div>

                        {selectedSection.config.bannerImageUrl && (
                          <div className="relative aspect-[16/7] w-full overflow-hidden rounded-token-md border border-line bg-product-stage">
                            <Image
                              src={selectedSection.config.bannerImageUrl}
                              alt="Selected banner"
                              fill
                              sizes="(max-width: 1024px) 100vw, 560px"
                              className="object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedConfig({ bannerImageUrl: null })
                              }
                              className="absolute top-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/80 text-white hover:bg-slate-950"
                              aria-label="Remove banner image"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        )}

                        <Input
                          value={selectedSection.config.bannerImageUrl ?? ""}
                          onChange={(e) =>
                            updateSelectedConfig({
                              bannerImageUrl: e.target.value || null,
                            })
                          }
                          placeholder="Or paste image URL (/images/seasonal-cooling.jpg or https://...)"
                        />

                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-ink-secondary">
                            Quick Studio Library:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {BUILTIN_BANNER_LIBRARY.map((item) => (
                              <button
                                key={item.url}
                                type="button"
                                onClick={() =>
                                  updateSelectedConfig({
                                    bannerImageUrl: item.url,
                                  })
                                }
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                                  selectedSection.config.bannerImageUrl ===
                                    item.url
                                    ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                                    : "border-line bg-canvas text-ink-primary hover:border-brand-primary"
                                )}
                              >
                                <ImagePlus className="h-3 w-3" />
                                <span>{item.tag}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Curated Collection Source & Cross-Category Product / Category Pickers */}
                    {(selectedSection.config.sectionType ===
                      "product_collection" ||
                      selectedSection.config.sectionType ===
                        "category_showcase") && (
                      <div className="space-y-4 border-t border-line pt-4">
                        <div className="grid gap-3 sm:grid-cols-12">
                          {selectedSection.config.sectionType ===
                            "product_collection" && (
                            <div className="space-y-1 sm:col-span-8">
                              <label
                                htmlFor="hp-source"
                                className="block text-xs font-semibold text-ink-primary"
                              >
                                Collection Product Source
                              </label>
                              <select
                                id="hp-source"
                                value={selectedSection.config.sourceMode}
                                onChange={(e) =>
                                  updateSelectedConfig({
                                    sourceMode: e.target
                                      .value as HomepageSourceMode,
                                  })
                                }
                                className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                              >
                                {SOURCE_MODE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div
                            className={cn(
                              "space-y-1",
                              selectedSection.config.sectionType ===
                                "product_collection"
                                ? "sm:col-span-4"
                                : "sm:col-span-6"
                            )}
                          >
                            <label
                              htmlFor="hp-max-items"
                              className="block text-xs font-semibold text-ink-primary"
                            >
                              Max Items Shown
                            </label>
                            <Input
                              id="hp-max-items"
                              type="number"
                              min={1}
                              max={12}
                              value={selectedSection.config.maxItems}
                              onChange={(e) =>
                                updateSelectedConfig({
                                  maxItems: Math.max(
                                    1,
                                    Math.min(12, Number(e.target.value) || 4)
                                  ),
                                })
                              }
                            />
                          </div>
                        </div>

                        {/* Cross-Category Manual Product Multi-Picker */}
                        {selectedSection.config.sectionType ===
                          "product_collection" &&
                          selectedSection.config.sourceMode ===
                            "manual_products" && (
                            <div className="space-y-3 rounded-token-md border border-line bg-canvas p-3.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-ink-primary">
                                  Curated Products (
                                  {selectedSection.config.productIds.length}{" "}
                                  selected across any categories)
                                </p>
                                {selectedSection.config.productIds.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSelectedConfig({ productIds: [] })
                                    }
                                    className="text-xs font-semibold text-status-danger hover:underline"
                                  >
                                    Clear Selection
                                  </button>
                                )}
                              </div>

                              <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-secondary" />
                                <Input
                                  value={productSearch}
                                  onChange={(e) =>
                                    setProductSearch(e.target.value)
                                  }
                                  placeholder="Search products by name, brand, category, or SKU..."
                                  className="pl-9"
                                />
                              </div>

                              <div className="max-h-60 divide-y divide-line overflow-y-auto rounded-token-sm border border-line bg-surface">
                                {filteredPickerProducts.length === 0 ? (
                                  <p className="p-4 text-center text-xs text-ink-secondary">
                                    No published products matched your search.
                                  </p>
                                ) : (
                                  filteredPickerProducts.map((prod) => {
                                    const checked =
                                      selectedSection.config.productIds.includes(
                                        prod.id
                                      );
                                    return (
                                      <label
                                        key={prod.id}
                                        className={cn(
                                          "flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-xs transition-colors hover:bg-subtle",
                                          checked && "bg-brand-primary/[0.05]"
                                        )}
                                      >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => {
                                              const next = checked
                                                ? selectedSection.config.productIds.filter(
                                                    (id) => id !== prod.id
                                                  )
                                                : [
                                                    ...selectedSection.config
                                                      .productIds,
                                                    prod.id,
                                                  ];
                                              updateSelectedConfig({
                                                productIds: next,
                                              });
                                            }}
                                            className="h-4 w-4 accent-brand-primary"
                                          />
                                          <div className="min-w-0">
                                            <p className="truncate font-semibold text-ink-primary">
                                              {prod.title}
                                            </p>
                                            <p className="truncate text-[11px] text-ink-secondary">
                                              {prod.categoryName} ·{" "}
                                              {prod.brandName} · SKU {prod.sku}
                                            </p>
                                          </div>
                                        </div>
                                        <span className="price-numeric shrink-0 font-bold text-ink-primary">
                                          {prod.offerPrice !== null
                                            ? formatINR(prod.offerPrice)
                                            : "—"}
                                        </span>
                                      </label>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          )}

                        {/* Category Multi-Picker */}
                        {(selectedSection.config.sectionType ===
                          "category_showcase" ||
                          selectedSection.config.sourceMode ===
                            "categories") && (
                          <div className="space-y-2 rounded-token-md border border-line bg-canvas p-3.5">
                            <p className="text-xs font-bold text-ink-primary">
                              Select Categories (
                              {selectedSection.config.categoryIds.length === 0
                                ? "All Active Categories"
                                : `${selectedSection.config.categoryIds.length} selected`}
                              )
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {initialData.categories.map((cat) => {
                                const selected =
                                  selectedSection.config.categoryIds.includes(
                                    cat.id
                                  );
                                return (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => {
                                      const next = selected
                                        ? selectedSection.config.categoryIds.filter(
                                            (id) => id !== cat.id
                                          )
                                        : [
                                            ...selectedSection.config
                                              .categoryIds,
                                            cat.id,
                                          ];
                                      updateSelectedConfig({
                                        categoryIds: next,
                                      });
                                    }}
                                    className={cn(
                                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                                      selected
                                        ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                                        : "border-line bg-surface text-ink-primary hover:border-brand-primary"
                                    )}
                                  >
                                    {cat.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Subcategory Multi-Picker */}
                        {selectedSection.config.sectionType ===
                          "product_collection" &&
                          selectedSection.config.sourceMode ===
                            "subcategories" && (
                            <div className="space-y-2 rounded-token-md border border-line bg-canvas p-3.5">
                              <p className="text-xs font-bold text-ink-primary">
                                Select Subcategories
                              </p>
                              {allSubcategories.length === 0 ? (
                                <p className="text-xs text-ink-secondary">
                                  No active subcategories created yet. Add them
                                  under Admin → Subcategories.
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  {allSubcategories.map((sub) => {
                                    const selected =
                                      selectedSection.config.subcategoryIds.includes(
                                        sub.id
                                      );
                                    return (
                                      <button
                                        key={sub.id}
                                        type="button"
                                        onClick={() => {
                                          const next = selected
                                            ? selectedSection.config.subcategoryIds.filter(
                                                (id) => id !== sub.id
                                              )
                                            : [
                                                ...selectedSection.config
                                                  .subcategoryIds,
                                                sub.id,
                                              ];
                                          updateSelectedConfig({
                                            subcategoryIds: next,
                                          });
                                        }}
                                        className={cn(
                                          "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                                          selected
                                            ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                                            : "border-line bg-surface text-ink-primary hover:border-brand-primary"
                                        )}
                                      >
                                        {sub.categoryName} → {sub.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </div>
        )
      ) : (
        /* =====================================================================
           TAB 2: STORE BRANDING & SHOWROOM CONTACT INFO
           ===================================================================== */
        <Card>
          <CardHeader className="border-b border-line pb-4">
            <CardTitle className="text-lg">
              Store Identity &amp; Showroom Details
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleSaveBranding} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="brand-name"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Store Name *
                  </label>
                  <Input
                    id="brand-name"
                    required
                    value={branding.storeName}
                    onChange={(e) =>
                      setBranding((p) => ({ ...p, storeName: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="brand-hours"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Opening Hours
                  </label>
                  <Input
                    id="brand-hours"
                    value={branding.storeHours ?? ""}
                    onChange={(e) =>
                      setBranding((p) => ({ ...p, storeHours: e.target.value }))
                    }
                    placeholder="Mon – Sun, 10:00 AM – 8:30 PM"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor="brand-desc"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Store Description
                  </label>
                  <textarea
                    id="brand-desc"
                    rows={2}
                    value={branding.storeDescription ?? ""}
                    onChange={(e) =>
                      setBranding((p) => ({
                        ...p,
                        storeDescription: e.target.value,
                      }))
                    }
                    className="w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-sm text-ink-primary"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="brand-phone"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Showroom Phone
                  </label>
                  <Input
                    id="brand-phone"
                    value={branding.contactPhone ?? ""}
                    onChange={(e) =>
                      setBranding((p) => ({
                        ...p,
                        contactPhone: e.target.value,
                      }))
                    }
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="brand-wa"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    WhatsApp Number
                  </label>
                  <Input
                    id="brand-wa"
                    value={branding.contactWhatsApp ?? ""}
                    onChange={(e) =>
                      setBranding((p) => ({
                        ...p,
                        contactWhatsApp: e.target.value,
                      }))
                    }
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="brand-email"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Contact Email
                  </label>
                  <Input
                    id="brand-email"
                    type="email"
                    value={branding.contactEmail ?? ""}
                    onChange={(e) =>
                      setBranding((p) => ({
                        ...p,
                        contactEmail: e.target.value,
                      }))
                    }
                    placeholder="support@gonal.in"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="brand-address"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Showroom Address
                  </label>
                  <Input
                    id="brand-address"
                    value={branding.storeAddress ?? ""}
                    onChange={(e) =>
                      setBranding((p) => ({
                        ...p,
                        storeAddress: e.target.value,
                      }))
                    }
                    placeholder="Main Market Road, City"
                  />
                </div>
              </div>

              {/* Logo Uploads */}
              <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                {(["light", "dark"] as const).map((variant) => {
                  const url =
                    variant === "light"
                      ? branding.logoLightUrl
                      : branding.logoDarkUrl;
                  return (
                    <div key={variant} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-ink-primary">
                          {variant === "light" ? "Light Mode Logo" : "Dark Mode Logo"}
                        </span>
                        <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-brand-primary hover:underline">
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {uploadingLogo === variant ? "Uploading…" : "Upload"}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/avif"
                            onChange={(e) => handleLogoUpload(variant, e)}
                            className="sr-only"
                          />
                        </label>
                      </div>
                      <Input
                        value={url ?? ""}
                        onChange={(e) =>
                          setBranding((p) => ({
                            ...p,
                            ...(variant === "light"
                              ? { logoLightUrl: e.target.value || null }
                              : { logoDarkUrl: e.target.value || null }),
                          }))
                        }
                        placeholder="Optional logo URL"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end border-t border-line pt-4">
                <Button type="submit" variant="accent" disabled={savingBranding}>
                  {savingBranding ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span>Save Store Branding</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
