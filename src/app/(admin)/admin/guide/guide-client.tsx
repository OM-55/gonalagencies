"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, ExternalLink, Printer, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { GuideSection } from "@/lib/ops/owner-guide-content";

export function OwnerGuideClient({
  sections,
}: {
  sections: readonly GuideSection[];
}) {
  const [query, setQuery] = React.useState("");

  const normalized = query.trim().toLowerCase();
  const filtered = React.useMemo(() => {
    if (!normalized) return sections;
    return sections.filter((section) => {
      const haystack = [
        section.title,
        section.summary,
        section.audience,
        ...section.steps,
        ...(section.tips ?? []),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalized);
    });
  }, [sections, normalized]);

  return (
    <div className="min-w-0 max-w-full space-y-6 overflow-x-clip">
      <section className="rounded-token-lg border border-border-subtle bg-surface p-4 sm:p-5 print:border-0 print:p-0">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-token-md bg-brand-primary/10 text-brand-primary print:hidden">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-lg font-bold text-ink-primary sm:text-xl">
                Gonal Store Owner & Staff Operations Guide
              </h1>
              <p className="mt-1 break-words text-xs text-ink-secondary sm:text-sm">
                Step-by-step plain-English playbook for running Gonal&apos;s
                online store alongside the Sakoli showroom. Matches{" "}
                <code className="break-all font-mono text-xs">
                  docs/OWNER_OPERATIONS_GUIDE.md
                </code>
                .
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="shrink-0 gap-2 print:hidden"
          >
            <Printer className="h-4 w-4" />
            Print Guide
          </Button>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center print:hidden">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-secondary" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guide (e.g. invoice, Porter, stock, backup, rollback, warranty)..."
              className="pl-9"
              aria-label="Search operations guide"
            />
          </div>
          <span className="text-xs text-ink-secondary">
            Showing {filtered.length} of {sections.length} topics
          </span>
        </div>

        {/* Quick Jump Index */}
        {!normalized && (
          <div className="mt-4 flex flex-wrap gap-1.5 print:hidden">
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#guide-${section.id}`}
                className="rounded-token-sm border border-border-subtle bg-subtle/60 px-2.5 py-1 text-xs font-medium text-ink-primary transition-colors hover:bg-subtle"
              >
                {section.number}. {section.title}
              </a>
            ))}
          </div>
        )}
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-token-lg border border-dashed border-border-subtle bg-surface p-8 text-center text-sm text-ink-secondary">
          No guide topics matched &ldquo;{query}&rdquo;. Clear the search box to
          view all 11 chapters.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((section) => (
            <article
              key={section.id}
              id={`guide-${section.id}`}
              className="scroll-mt-20 rounded-token-lg border border-border-subtle bg-surface p-4 sm:p-5 print:break-inside-avoid"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-primary text-xs font-bold text-brand-primary-fg">
                      {section.number}
                    </span>
                    <h2 className="break-words text-base font-bold text-ink-primary sm:text-lg">
                      {section.title}
                    </h2>
                    <Badge variant="subtle">{section.audience}</Badge>
                  </div>
                  <p className="mt-1.5 break-words text-xs text-ink-secondary sm:text-sm">
                    {section.summary}
                  </p>
                </div>

                {section.adminPath && (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="shrink-0 self-start gap-1.5 print:hidden"
                  >
                    <Link href={section.adminPath}>
                      Open Screen
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                )}
              </div>

              <ol className="mt-4 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-ink-primary sm:text-sm">
                {section.steps.map((step, idx) => (
                  <li key={idx} className="break-words [overflow-wrap:anywhere]">
                    {step}
                  </li>
                ))}
              </ol>

              {section.tips && section.tips.length > 0 && (
                <div className="mt-4 rounded-token-md border border-border-subtle bg-subtle/50 px-3.5 py-2.5 text-xs text-ink-secondary">
                  <p className="font-semibold text-ink-primary">Helpful notes</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {section.tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
