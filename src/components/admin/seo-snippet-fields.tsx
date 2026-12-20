"use client";

import * as React from "react";
import { Globe, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/**
 * Plain-English SEO editor + live Google Search Result Snippet Preview
 * for Admin Products and Categories. Leaving fields blank automatically
 * falls back to smart defaults generated from the product/category details.
 */
export function SeoSnippetFields({
  pathPrefix,
  slugPreview,
  defaultTitle,
  defaultDescription,
  initialSeoTitle,
  initialSeoDescription,
  initialOgImageUrl,
}: {
  pathPrefix: "products" | "categories";
  slugPreview: string;
  defaultTitle: string;
  defaultDescription: string;
  initialSeoTitle?: string | null;
  initialSeoDescription?: string | null;
  initialOgImageUrl?: string | null;
}) {
  const [seoTitle, setSeoTitle] = React.useState(initialSeoTitle ?? "");
  const [seoDescription, setSeoDescription] = React.useState(
    initialSeoDescription ?? ""
  );
  const [ogImageUrl, setOgImageUrl] = React.useState(initialOgImageUrl ?? "");

  const effectiveTitle = (seoTitle.trim() || defaultTitle || "Gonal Appliance").slice(
    0,
    70
  );
  const effectiveDesc = (
    seoDescription.trim() ||
    defaultDescription ||
    "Genuine home appliances from Gonal Showroom, Sakoli (near Bhandara, Maharashtra) with brand warranty and local delivery."
  ).slice(0, 165);
  const displaySlug = slugPreview.trim() || "url-slug";

  return (
    <div className="space-y-4 rounded-token-md border border-line bg-canvas p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <Search className="h-4 w-4 text-brand-primary" aria-hidden="true" />
            <span>Search Engine &amp; Social Sharing (SEO) — Optional</span>
          </p>
          <p className="text-xs text-ink-secondary">
            Leave blank for automatic smart defaults. Renaming a URL slug
            automatically creates a permanent 301 redirect so existing links
            never break.
          </p>
        </div>
      </div>

      {/* Live Google Search Result Preview */}
      <div className="space-y-1 rounded-token-md border border-line bg-surface p-3.5">
        <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
          <Globe className="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
          <span className="truncate">
            gonalagencies.vercel.app &rsaquo; {pathPrefix} &rsaquo; {displaySlug}
          </span>
        </p>
        <p className="line-clamp-1 text-base font-semibold text-blue-700 dark:text-blue-400">
          {effectiveTitle} | Gonal
        </p>
        <p className="line-clamp-2 text-xs leading-relaxed text-ink-secondary">
          {effectiveDesc}
        </p>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor={`seo-title-${pathPrefix}`}
              className="font-semibold text-ink-primary"
            >
              SEO Title
            </label>
            <span className="text-[11px] text-ink-secondary">
              {seoTitle.length}/70
            </span>
          </div>
          <Input
            id={`seo-title-${pathPrefix}`}
            name="seoTitle"
            maxLength={120}
            value={seoTitle}
            onChange={(e) => setSeoTitle(e.target.value)}
            placeholder={defaultTitle || "Auto-generated from name"}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`og-image-${pathPrefix}`}
            className="block text-xs font-semibold text-ink-primary"
          >
            Social Sharing Image URL (Optional)
          </label>
          <Input
            id={`og-image-${pathPrefix}`}
            name="ogImageUrl"
            maxLength={500}
            value={ogImageUrl}
            onChange={(e) => setOgImageUrl(e.target.value)}
            placeholder="Defaults to primary photo"
          />
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <label
            htmlFor={`seo-desc-${pathPrefix}`}
            className="font-semibold text-ink-primary"
          >
            Meta Description
          </label>
          <span className="text-[11px] text-ink-secondary">
            {seoDescription.length}/160
          </span>
        </div>
        <textarea
          id={`seo-desc-${pathPrefix}`}
          name="seoDescription"
          rows={2}
          maxLength={240}
          value={seoDescription}
          onChange={(e) => setSeoDescription(e.target.value)}
          placeholder={
            defaultDescription || "Auto-generated summary with INR price & Sakoli availability"
          }
          className="w-full rounded-token-md border border-line bg-surface p-2.5 text-xs sm:text-sm text-ink-primary"
        />
      </div>
    </div>
  );
}
