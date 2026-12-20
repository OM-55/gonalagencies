"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { SystemHealthReport } from "@/lib/ops/health";
import {
  pruneResolvedSystemErrorsAction,
  toggleSystemErrorResolvedAction,
} from "./actions";

function formatIst(iso: string | null): string {
  if (!iso) return "Never";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function SystemHealthClient({
  initialReport,
  isOwner,
}: {
  initialReport: SystemHealthReport;
  isOwner: boolean;
}) {
  const [report, setReport] = React.useState<SystemHealthReport>(initialReport);
  const [checking, setChecking] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [pruning, setPruning] = React.useState(false);
  const [showResolved, setShowResolved] = React.useState(false);

  async function runLiveCheck() {
    setChecking(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/health?detail=1", {
        cache: "no-store",
      });
      const data = (await res.json()) as SystemHealthReport & { error?: string };
      if (!res.ok && !data.checkedAt) {
        setFeedback({
          type: "err",
          text: data.error ?? "Health check request failed.",
        });
        return;
      }
      setReport(data);
      setFeedback({
        type: "ok",
        text: `Health check completed (${data.status.toUpperCase()} — DB ${data.database.latencyMs}ms, Storage ${data.storage.latencyMs}ms).`,
      });
    } catch {
      setFeedback({
        type: "err",
        text: "Network error while contacting /api/health.",
      });
    } finally {
      setChecking(false);
    }
  }

  async function handleToggleResolved(errorId: string, resolved: boolean) {
    setBusyId(errorId);
    setFeedback(null);
    const res = await toggleSystemErrorResolvedAction(errorId, resolved);
    setBusyId(null);
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error ?? "Update failed." });
      return;
    }
    setReport((prev) => ({
      ...prev,
      operations: {
        ...prev.operations,
        unresolvedErrors: Math.max(
          0,
          prev.operations.unresolvedErrors + (resolved ? -1 : 1)
        ),
      },
      recentErrors: prev.recentErrors.map((item) =>
        item.id === errorId
          ? { ...item, resolvedAt: resolved ? new Date().toISOString() : null }
          : item
      ),
    }));
    setFeedback({ type: "ok", text: res.message ?? "Updated." });
  }

  async function handlePrune() {
    setPruning(true);
    setFeedback(null);
    const res = await pruneResolvedSystemErrorsAction();
    setPruning(false);
    if (!res.ok) {
      setFeedback({ type: "err", text: res.error ?? "Prune failed." });
      return;
    }
    setFeedback({ type: "ok", text: res.message ?? "Pruned old resolved logs." });
    await runLiveCheck();
  }

  const filteredErrors = report.recentErrors.filter((err) =>
    showResolved ? true : !err.resolvedAt
  );

  return (
    <div className="space-y-6">
      {/* Top Status Banner */}
      <section className="rounded-token-lg border border-border-subtle bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-token-md ${
                report.status === "healthy"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-red-500/15 text-red-700 dark:text-red-300"
              }`}
            >
              {report.status === "healthy" ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <ShieldAlert className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-ink-primary sm:text-xl">
                  System Health & Backups
                </h1>
                <Badge
                  variant={
                    report.status === "healthy" ? "success" : "danger"
                  }
                >
                  {report.status === "healthy" ? "Healthy" : "Degraded"}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-ink-secondary sm:text-sm">
                Last successful check: {formatIst(report.checkedAt)} · Sandbox
                notifications:{" "}
                <strong>
                  {report.environment.sandboxNotificationsActive
                    ? "Active (₹0)"
                    : "Live"}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={runLiveCheck}
              disabled={checking}
              className="gap-2"
            >
              <RefreshCw
                className={`h-4 w-4 ${checking ? "animate-spin" : ""}`}
              />
              {checking ? "Checking..." : "Run Health Check"}
            </Button>
            <Button asChild variant="secondary" size="sm" className="gap-2">
              <Link href="/admin/guide">
                <BookOpen className="h-4 w-4" />
                Owner Guide
              </Link>
            </Button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-4 rounded-token-md border px-3 py-2 text-xs sm:text-sm ${
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                : "border-red-500/30 bg-red-500/10 text-red-800 dark:text-red-200"
            }`}
          >
            {feedback.text}
          </div>
        )}
      </section>

      {/* Core Connectivity & Operational Counters */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-token-lg border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">
              Database (Supabase)
            </span>
            <Database className="h-4 w-4 text-ink-secondary" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-ink-primary">
              {report.database.ok ? "Connected" : "Offline"}
            </span>
            <span className="text-xs text-ink-secondary">
              {report.database.latencyMs} ms
            </span>
          </div>
          {report.database.error && (
            <p className="mt-1 text-xs text-red-600">{report.database.error}</p>
          )}
        </div>

        <div className="rounded-token-lg border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">
              Storage Buckets
            </span>
            <HardDrive className="h-4 w-4 text-ink-secondary" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-ink-primary">
              {report.storage.buckets.filter((b) => b.ok).length}/
              {report.storage.buckets.length} Ready
            </span>
            <span className="text-xs text-ink-secondary">
              {report.storage.latencyMs} ms
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-secondary">
            Private attachments:{" "}
            {report.storage.buckets.find(
              (b) => b.name === "support-attachments"
            )?.isPublic === false
              ? "Locked (Private)"
              : "Check bucket"}
          </p>
        </div>

        <div className="rounded-token-lg border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">
              Unresolved Errors
            </span>
            <Activity className="h-4 w-4 text-ink-secondary" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-ink-primary">
              {report.operations.unresolvedErrors}
            </span>
            <span className="text-xs text-ink-secondary">
              ({report.operations.errorsLast24h} in 24h)
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-secondary">
            PII-scrubbed server errors
          </p>
        </div>

        <div className="rounded-token-lg border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">
              Failed Background Ops
            </span>
            <AlertTriangle className="h-4 w-4 text-ink-secondary" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-ink-primary">
              {report.operations.failedNotifications7d +
                report.operations.failedInvoices}
            </span>
            <span className="text-xs text-ink-secondary">
              ({report.operations.failedNotifications7d} notif ·{" "}
              {report.operations.failedInvoices} inv)
            </span>
          </div>
          <div className="mt-1 flex flex-wrap gap-2 text-xs">
            <Link
              href="/admin/notifications"
              className="text-brand-primary underline-offset-2 hover:underline"
            >
              Notifications
            </Link>
            <Link
              href="/admin/billing"
              className="text-brand-primary underline-offset-2 hover:underline"
            >
              Billing
            </Link>
            <Link
              href="/admin/inventory"
              className="text-brand-primary underline-offset-2 hover:underline"
            >
              Stock ({report.operations.outOfStockProducts} OOS)
            </Link>
          </div>
        </div>
      </section>

      {/* Storage Bucket Breakdown */}
      <section className="rounded-token-lg border border-border-subtle bg-surface p-4 sm:p-5">
        <h2 className="text-base font-semibold text-ink-primary">
          Storage Bucket Verification
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {report.storage.buckets.map((bucket) => (
            <div
              key={bucket.name}
              className="flex items-center justify-between gap-2 rounded-token-md border border-border-subtle bg-subtle/50 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-mono font-medium text-ink-primary">
                  {bucket.name}
                </p>
                <p className="text-ink-secondary">
                  {bucket.isPublic === null
                    ? "Unknown"
                    : bucket.isPublic
                      ? "Public Read"
                      : "Private (Signed URLs)"}
                </p>
              </div>
              {bucket.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Backup & Recovery Panel (Honest Free-Plan Disclosure) */}
      <section className="rounded-token-lg border border-border-subtle bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink-primary">
                Backups & Recovery (Zero-Cost Workflow)
              </h2>
              <Badge variant="subtle">Manual + CLI Scripts</Badge>
            </div>
            <p className="text-xs text-ink-secondary sm:text-sm">
              <strong>Supabase Free Plan Note:</strong> Automated daily database
              backups and Point-in-Time Recovery (PITR) are{" "}
              <strong>not included</strong> on Supabase Free (automated daily DB
              backups require Supabase Pro). Supabase DB backups also never
              include Storage files.
            </p>
            <p className="text-xs text-ink-secondary">
              Last JSON business snapshot:{" "}
              <strong>{formatIst(report.backup.lastJsonSnapshotAt)}</strong>
              {report.backup.lastJsonSnapshotBy
                ? ` by ${report.backup.lastJsonSnapshotBy}`
                : ""}
            </p>
          </div>

          {isOwner ? (
            <Button asChild size="sm" className="shrink-0 gap-2">
              <a href="/api/admin/backup/export" download>
                <Download className="h-4 w-4" />
                Download JSON Snapshot
              </a>
            </Button>
          ) : (
            <Badge variant="subtle" className="self-start">
              Owner Only Export
            </Badge>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-token-md border border-border-subtle bg-subtle/40 p-3 text-xs">
            <p className="font-semibold text-ink-primary">
              1. Quick Weekly JSON Snapshot
            </p>
            <p className="mt-1 text-ink-secondary">
              Downloads 34 public business tables with a SHA-256 checksum. Useful
              for quick records/accounting copies —{" "}
              <strong>not a full bare-metal DB backup</strong>.
            </p>
          </div>
          <div className="rounded-token-md border border-border-subtle bg-subtle/40 p-3 text-xs">
            <p className="font-semibold text-ink-primary">
              2. Full PostgreSQL Dump (pg_dump)
            </p>
            <p className="mt-1 text-ink-secondary">
              Run <code className="font-mono">scripts/backup-db.ps1</code> from
              the store PC to archive the complete schema, RLS policies,
              functions, and data with a SHA-256 checksum.
            </p>
          </div>
          <div className="rounded-token-md border border-border-subtle bg-subtle/40 p-3 text-xs">
            <p className="font-semibold text-ink-primary">
              3. Storage Files & Integrity Check
            </p>
            <p className="mt-1 text-ink-secondary">
              Run <code className="font-mono">scripts/backup-storage.mjs</code>{" "}
              to mirror product photos & attachments, then verify with{" "}
              <code className="font-mono">
                scripts/verify-backup-integrity.mjs
              </code>
              .
            </p>
          </div>
        </div>
      </section>

      {/* Recent Server Errors Table */}
      <section className="rounded-token-lg border border-border-subtle bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink-primary">
              Recent Server Error Logs
            </h2>
            <p className="text-xs text-ink-secondary">
              Captures failed checkouts, invoice failures, upload errors, and
              notification issues with customer PII automatically masked.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowResolved((v) => !v)}
            >
              {showResolved ? "Hide Resolved" : "Show Resolved"}
            </Button>
            {isOwner && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handlePrune}
                disabled={pruning}
                className="gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {pruning ? "Pruning..." : "Prune >30d Resolved"}
              </Button>
            )}
          </div>
        </div>

        {filteredErrors.length === 0 ? (
          <div className="mt-4 rounded-token-md border border-dashed border-border-subtle p-6 text-center text-sm text-ink-secondary">
            {showResolved
              ? "No server errors recorded."
              : "Zero unresolved server errors. Everything looks clean."}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredErrors.map((item) => (
              <div
                key={item.id}
                className="rounded-token-md border border-border-subtle bg-subtle/30 p-3 text-xs sm:text-sm"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        item.severity === "critical"
                          ? "danger"
                          : item.severity === "warn"
                            ? "warning"
                            : "subtle"
                      }
                    >
                      {item.severity}
                    </Badge>
                    <span className="font-mono text-xs font-semibold text-ink-primary">
                      {item.source}
                    </span>
                    {item.route && (
                      <span className="truncate font-mono text-xs text-ink-secondary">
                        {item.route}
                      </span>
                    )}
                    <span className="text-xs text-ink-secondary">
                      {formatIst(item.createdAt)}
                    </span>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() =>
                      handleToggleResolved(item.id, !item.resolvedAt)
                    }
                  >
                    {item.resolvedAt ? "Reopen" : "Mark Resolved"}
                  </Button>
                </div>
                <p className="mt-2 break-words text-xs text-ink-primary sm:text-sm">
                  {item.message}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
