"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  LayoutGrid,
  List,
  Loader2,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  Smartphone,
  Sun,
  Undo2,
} from "lucide-react";
import {
  discardThemeDraftAction,
  publishThemeAction,
  restoreDefaultThemeAction,
  saveThemeDraftAction,
} from "@/app/(admin)/admin/theme-studio/actions";
import { ThemePreviewFrame } from "./theme-preview-frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { auditThemePalette, isValidHexColor } from "@/lib/theme/contrast";
import { serializeStorefrontThemeCss } from "@/lib/theme/css-vars";
import { THEME_PRESETS } from "@/lib/theme/presets";
import type {
  ResolvedColorMode,
  StoreThemeConfig,
  ThemePalette,
} from "@/lib/theme/types";
import { cn } from "@/lib/utils";

const EDITABLE_COLOR_FIELDS: readonly {
  key: keyof ThemePalette;
  label: string;
  hint: string;
}[] = [
  {
    key: "primary",
    label: "Primary Brand",
    hint: "Trust anchor, links, icons, primary buttons",
  },
  {
    key: "secondary",
    label: "Secondary Brand",
    hint: "Supporting buttons and structural highlights",
  },
  {
    key: "accent",
    label: "Accent CTA",
    hint: "Add to Cart buttons, hero CTAs, cart badge",
  },
  {
    key: "canvas",
    label: "Page Canvas",
    hint: "Outer page background behind cards",
  },
  {
    key: "surface",
    label: "Card Surface",
    hint: "Header, product cards, panels",
  },
  {
    key: "productStage",
    label: "Product Photo Stage",
    hint: "Keep light neutral so white appliance cutouts stay clean",
  },
  {
    key: "textPrimary",
    label: "Primary Text",
    hint: "Headlines, product titles, prices",
  },
  {
    key: "textSecondary",
    label: "Secondary Text",
    hint: "Specs, captions, helper labels",
  },
  {
    key: "borderSubtle",
    label: "Borders & Dividers",
    hint: "Card outlines and input strokes",
  },
];

function tokensEqual(
  a: StoreThemeConfig["draft"],
  b: StoreThemeConfig["published"]
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function ThemeStudioClient({
  initialConfig,
}: {
  initialConfig: StoreThemeConfig;
}) {
  const [config, setConfig] = React.useState<StoreThemeConfig>(initialConfig);
  const [savedDraftSnapshot, setSavedDraftSnapshot] = React.useState<string>(
    JSON.stringify(initialConfig.draft)
  );
  const [editingMode, setEditingMode] =
    React.useState<ResolvedColorMode>("light");
  const [viewport, setViewport] = React.useState<"desktop" | "mobile">(
    "desktop"
  );
  const [cardLayout, setCardLayout] = React.useState<"grid" | "list">("grid");
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const hasUnpublishedChanges = !tokensEqual(config.draft, config.published);
  const hasUnsavedLocalEdits =
    JSON.stringify(config.draft) !== savedDraftSnapshot;

  const activePalette = config.draft[editingMode];
  const auditResults = React.useMemo(
    () => auditThemePalette(activePalette),
    [activePalette]
  );

  const failedChecks = auditResults.filter((item) =>
    item.minTarget === "AA"
      ? !item.result.passesAA
      : !item.result.passesAALarge
  );

  const handleSelectPreset = (presetId: string) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;

    setErrorMessage(null);
    setConfig((prev) => ({
      ...prev,
      activePresetId: preset.id,
      draft: structuredClone(preset.tokens),
      updatedAt: new Date().toISOString(),
    }));
    setStatusMessage(
      `Loaded "${preset.name}" into editor. Click Save Draft or Publish Live to persist to PostgreSQL.`
    );
  };

  const handleColorChange = (key: keyof ThemePalette, value: string) => {
    setErrorMessage(null);
    setConfig((prev) => ({
      ...prev,
      activePresetId: null,
      draft: {
        ...prev.draft,
        [editingMode]: {
          ...prev.draft[editingMode],
          [key]: value,
        },
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSaveDraft = () => {
    setErrorMessage(null);
    setStatusMessage(null);

    startTransition(async () => {
      const result = await saveThemeDraftAction({
        activePresetId: config.activePresetId,
        draft: config.draft,
      });

      if (!result.ok || !result.config) {
        setErrorMessage(result.error ?? "Failed to save draft.");
        return;
      }

      setConfig(result.config);
      setSavedDraftSnapshot(JSON.stringify(result.config.draft));
      setStatusMessage("Draft saved to Supabase PostgreSQL.");
    });
  };

  const handlePublish = () => {
    setErrorMessage(null);
    setStatusMessage(null);

    startTransition(async () => {
      const result = await publishThemeAction({
        activePresetId: config.activePresetId,
        draft: config.draft,
      });

      if (!result.ok || !result.config) {
        setErrorMessage(result.error ?? "Failed to publish theme.");
        return;
      }

      const styleEl = document.getElementById("gonal-storefront-theme");
      if (styleEl) {
        styleEl.textContent = serializeStorefrontThemeCss(
          result.config.published
        );
      }

      setConfig(result.config);
      setSavedDraftSnapshot(JSON.stringify(result.config.draft));
      setStatusMessage(
        `Theme v${result.config.version} published globally for all visitors and storefront cache revalidated.`
      );
    });
  };

  const handleDiscard = () => {
    setErrorMessage(null);
    setStatusMessage(null);

    startTransition(async () => {
      const result = await discardThemeDraftAction();
      if (!result.ok || !result.config) {
        setErrorMessage(result.error ?? "Failed to discard draft.");
        return;
      }

      setConfig(result.config);
      setSavedDraftSnapshot(JSON.stringify(result.config.draft));
      setStatusMessage("Draft reverted to currently published storefront theme.");
    });
  };

  const handleRestoreDefault = () => {
    setErrorMessage(null);
    setStatusMessage(null);

    startTransition(async () => {
      const result = await restoreDefaultThemeAction();
      if (!result.ok || !result.config) {
        setErrorMessage(result.error ?? "Failed to restore default preset.");
        return;
      }

      setConfig(result.config);
      setSavedDraftSnapshot(JSON.stringify(result.config.draft));
      setStatusMessage(
        'Default "Gonal Indigo & Copper" loaded into draft. Click Publish Live to apply to all visitors.'
      );
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* Top Action Bar */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-bold text-ink-primary sm:text-2xl">
                Dynamic Theme Studio
              </h1>
              {hasUnpublishedChanges ? (
                <Badge variant="warning">Unpublished Draft</Badge>
              ) : (
                <Badge variant="success">Published v{config.version}</Badge>
              )}
              {hasUnsavedLocalEdits && (
                <Badge variant="info">Unsaved Edits</Badge>
              )}
            </div>
            <p className="text-sm text-ink-secondary">
              Customize Light and Dark storefront themes independently. Published
              themes persist in PostgreSQL and apply globally to all customers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={handleRestoreDefault}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Restore Default</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isPending || !hasUnpublishedChanges}
              onClick={handleDiscard}
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              <span>Discard</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isPending || !hasUnsavedLocalEdits}
              onClick={handleSaveDraft}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Save Draft</span>
            </Button>
            <Button
              variant="accent"
              size="sm"
              disabled={isPending || !hasUnpublishedChanges}
              onClick={handlePublish}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CloudUpload className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Publish Live</span>
            </Button>
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-token-md border border-line bg-subtle px-3.5 py-2.5 text-sm text-ink-primary"
          >
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-status-success"
              aria-hidden="true"
            />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg px-3.5 py-2.5 text-sm text-status-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}
      </Card>

      {/* Split-Pane Studio: Left Controls Rail | Right Live Preview */}
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Controls Rail */}
        <div className="space-y-6 xl:col-span-5">
          {/* 1. Curated Presets */}
          <Card>
            <CardHeader>
              <CardTitle>1. Curated Colour Presets</CardTitle>
              <CardDescription>
                Start from a professionally balanced Light + Dark showroom preset.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {THEME_PRESETS.map((preset) => {
                const isSelected = config.activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-token-md border p-3 text-left transition-colors",
                      isSelected
                        ? "border-brand-accent bg-subtle"
                        : "border-line bg-surface hover:bg-subtle/60"
                    )}
                  >
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold text-ink-primary">
                        {preset.name}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-ink-secondary">
                        {preset.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {[
                        preset.tokens.light.primary,
                        preset.tokens.light.secondary,
                        preset.tokens.light.accent,
                      ].map((swatch, idx) => (
                        <span
                          key={`${preset.id}-${idx}`}
                          style={{ backgroundColor: swatch }}
                          className="h-5 w-5 rounded-full border border-black/15"
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* 2. Independent Light & Dark Token Editor */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>2. Customize Mode Colours</CardTitle>
                  <CardDescription>
                    Edit Light and Dark palettes independently.
                  </CardDescription>
                </div>

                <div
                  role="tablist"
                  aria-label="Select theme mode to edit"
                  className="inline-flex rounded-token-md border border-line bg-subtle p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={editingMode === "light"}
                    onClick={() => setEditingMode("light")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-token-sm px-3 py-1.5 text-xs font-semibold transition-colors",
                      editingMode === "light"
                        ? "bg-surface text-ink-primary shadow-xs"
                        : "text-ink-secondary hover:text-ink-primary"
                    )}
                  >
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={editingMode === "dark"}
                    onClick={() => setEditingMode("dark")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-token-sm px-3 py-1.5 text-xs font-semibold transition-colors",
                      editingMode === "dark"
                        ? "bg-surface text-ink-primary shadow-xs"
                        : "text-ink-secondary hover:text-ink-primary"
                    )}
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Dark</span>
                  </button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="grid gap-3 sm:grid-cols-2">
              {EDITABLE_COLOR_FIELDS.map((field) => {
                const value = activePalette[field.key];
                const valid = isValidHexColor(value);

                return (
                  <div
                    key={field.key}
                    className="space-y-1.5 rounded-token-md border border-line bg-canvas p-3"
                  >
                    <label
                      htmlFor={`color-${editingMode}-${field.key}`}
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      {field.label}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id={`color-${editingMode}-${field.key}`}
                        type="color"
                        value={valid ? value : "#1E3A8A"}
                        onChange={(e) =>
                          handleColorChange(
                            field.key,
                            e.target.value.toUpperCase()
                          )
                        }
                        className="h-9 w-11 shrink-0 cursor-pointer rounded-token-sm border border-line bg-surface p-0.5"
                      />
                      <input
                        type="text"
                        aria-label={`${field.label} hex value`}
                        value={value}
                        onChange={(e) =>
                          handleColorChange(field.key, e.target.value)
                        }
                        className="h-9 w-full rounded-token-sm border border-line bg-surface px-2.5 font-mono text-xs uppercase text-ink-primary"
                        maxLength={7}
                      />
                    </div>
                    <p className="text-[11px] leading-snug text-ink-secondary">
                      {field.hint}
                    </p>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* 3. Live WCAG Contrast Auditor */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>3. Readability &amp; Contrast Guardrail</CardTitle>
                {failedChecks.length === 0 ? (
                  <Badge variant="success">All Checks Pass</Badge>
                ) : (
                  <Badge variant="danger">
                    {failedChecks.length} Contrast Warning
                    {failedChecks.length > 1 ? "s" : ""}
                  </Badge>
                )}
              </div>
              <CardDescription>
                Live WCAG 2.1 verification for{" "}
                <strong className="text-ink-primary">
                  {editingMode === "dark" ? "Dark" : "Light"} Mode
                </strong>
                . Ensures clear legibility on budget phones in sunlight.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {auditResults.map((item) => {
                const passed =
                  item.minTarget === "AA"
                    ? item.result.passesAA
                    : item.result.passesAALarge;

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-token-sm border border-line bg-canvas px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-black/15 text-[10px] font-bold"
                        style={{
                          backgroundColor: item.background,
                          color: item.foreground,
                        }}
                        aria-hidden="true"
                      >
                        Aa
                      </span>
                      <span className="truncate font-medium text-ink-primary">
                        {item.label}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="price-numeric font-mono text-ink-secondary">
                        {item.result.ratio.toFixed(1)}:1
                      </span>
                      <Badge variant={passed ? "success" : "danger"}>
                        {passed ? item.result.label : "Low"}
                      </Badge>
                    </div>
                  </div>
                );
              })}

              {failedChecks.length > 0 && (
                <div className="flex items-start gap-2 rounded-token-md bg-status-warning-bg p-3 text-xs text-status-warning">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    One or more colour pairs have low contrast. Adjust text or
                    brand shade before publishing for rural/outdoor mobile
                    readability.
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Live Storefront Preview Pane */}
        <div className="xl:col-span-7">
          <Card className="sticky top-20">
            <CardHeader className="border-b border-line pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Live Storefront Preview</CardTitle>
                  <CardDescription>
                    Updates instantly as you edit tokens — zero impact on live
                    shoppers until published.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-token-md border border-line bg-subtle p-1">
                    <button
                      type="button"
                      onClick={() => setViewport("desktop")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-token-sm px-2.5 py-1 text-xs font-semibold",
                        viewport === "desktop"
                          ? "bg-surface text-ink-primary shadow-xs"
                          : "text-ink-secondary"
                      )}
                    >
                      <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Desktop</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewport("mobile")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-token-sm px-2.5 py-1 text-xs font-semibold",
                        viewport === "mobile"
                          ? "bg-surface text-ink-primary shadow-xs"
                          : "text-ink-secondary"
                      )}
                    >
                      <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mobile</span>
                    </button>
                  </div>

                  <div className="inline-flex rounded-token-md border border-line bg-subtle p-1">
                    <button
                      type="button"
                      onClick={() => setCardLayout("grid")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-token-sm px-2.5 py-1 text-xs font-semibold",
                        cardLayout === "grid"
                          ? "bg-surface text-ink-primary shadow-xs"
                          : "text-ink-secondary"
                      )}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Grid</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardLayout("list")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-token-sm px-2.5 py-1 text-xs font-semibold",
                        cardLayout === "list"
                          ? "bg-surface text-ink-primary shadow-xs"
                          : "text-ink-secondary"
                      )}
                    >
                      <List className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>List</span>
                    </button>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-5">
              <ThemePreviewFrame
                tokens={config.draft}
                previewMode={editingMode}
                viewport={viewport}
                cardLayout={cardLayout}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
