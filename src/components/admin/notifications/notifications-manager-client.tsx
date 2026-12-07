"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  FlaskConical,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { AdminNotificationsPageData } from "@/lib/notifications/admin-server";
import type {
  NotificationEventRuleRecord,
  NotificationTemplateRecord,
} from "@/lib/notifications/types";
import {
  markAdminAlertReadAction,
  markAllAdminAlertsReadAction,
  removeNotificationOptOutAction,
  retryNotificationLogAction,
  saveNotificationSettingsAction,
  saveNotificationTemplateAction,
  toggleNotificationEventRuleAction,
} from "@/app/(admin)/admin/notifications/actions";
import { formatOrderDateTimeIST } from "@/lib/orders/constants";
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
import { cn } from "@/lib/utils";

type TabId = "alerts" | "logs" | "rules" | "templates";

function getLogStatusBadge(status: string) {
  switch (status) {
    case "simulated":
      return { label: "Simulated (Sandbox)", variant: "primary" as const };
    case "delivered":
    case "read":
      return {
        label: status === "read" ? "Read" : "Delivered",
        variant: "success" as const,
      };
    case "sent":
      return { label: "Sent", variant: "success" as const };
    case "failed":
      return { label: "Failed", variant: "danger" as const };
    case "skipped_opt_out":
      return { label: "Skipped (Opt-Out)", variant: "warning" as const };
    case "skipped_disabled":
      return { label: "Skipped (Disabled)", variant: "subtle" as const };
    default:
      return { label: status, variant: "subtle" as const };
  }
}

export function NotificationsManagerClient({
  data,
  canManage,
  initialTab = "alerts",
  initialStatusFilter = "all",
}: {
  data: AdminNotificationsPageData;
  canManage: boolean;
  initialTab?: TabId;
  initialStatusFilter?: string;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<TabId>(initialTab);
  const [toast, setToast] = React.useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Alerts filters
  const [alertFilter, setAlertFilter] = React.useState<"all" | "unread">("all");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Logs filters
  const [logStatusFilter, setLogStatusFilter] =
    React.useState<string>(initialStatusFilter);
  const [logChannelFilter, setLogChannelFilter] = React.useState<string>("all");

  // Settings form state
  const [whatsappMode, setWhatsappMode] = React.useState(
    data.settings.whatsappMode
  );
  const [emailMode, setEmailMode] = React.useState(data.settings.emailMode);
  const [adminAlertWhatsapp, setAdminAlertWhatsapp] = React.useState(
    data.settings.adminAlertWhatsapp ?? ""
  );
  const [adminAlertEmail, setAdminAlertEmail] = React.useState(
    data.settings.adminAlertEmail ?? ""
  );
  const [maxRetryAttempts, setMaxRetryAttempts] = React.useState(
    String(data.settings.maxRetryAttempts)
  );
  const [simulateFailureNext, setSimulateFailureNext] = React.useState(
    data.settings.simulateFailureNext
  );
  const [savingSettings, setSavingSettings] = React.useState(false);

  // Sync settings state when router.refresh() updates props
  React.useEffect(() => {
    setWhatsappMode(data.settings.whatsappMode);
    setEmailMode(data.settings.emailMode);
    setAdminAlertWhatsapp(data.settings.adminAlertWhatsapp ?? "");
    setAdminAlertEmail(data.settings.adminAlertEmail ?? "");
    setMaxRetryAttempts(String(data.settings.maxRetryAttempts));
    setSimulateFailureNext(data.settings.simulateFailureNext);
  }, [data.settings]);

  // Template editor selection
  const [selectedTemplateKey, setSelectedTemplateKey] = React.useState<string>(
    data.templates[0]?.eventKey ?? "customer.order_placed"
  );
  const activeTemplate = React.useMemo<NotificationTemplateRecord | null>(
    () =>
      data.templates.find((t) => t.eventKey === selectedTemplateKey) ??
      data.templates[0] ??
      null,
    [data.templates, selectedTemplateKey]
  );
  const [savingTemplate, setSavingTemplate] = React.useState(false);

  const showResult = (res: { ok: boolean; message: string }) => {
    setToast(res);
    if (res.ok) {
      router.refresh();
    }
  };

  const handleMarkAlertRead = async (alertId: string) => {
    setBusyId(alertId);
    try {
      showResult(await markAdminAlertReadAction(alertId));
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setBusyId("mark-all");
    try {
      showResult(await markAllAdminAlertsReadAction());
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryLog = async (logId: string) => {
    setBusyId(logId);
    try {
      showResult(await retryNotificationLogAction(logId));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRule = async (
    rule: NotificationEventRuleRecord,
    field: "whatsappEnabled" | "emailEnabled" | "inAppEnabled"
  ) => {
    if (!canManage) return;
    setBusyId(`${rule.eventKey}:${field}`);
    try {
      showResult(
        await toggleNotificationEventRuleAction({
          eventKey: rule.eventKey,
          whatsappEnabled:
            field === "whatsappEnabled"
              ? !rule.whatsappEnabled
              : rule.whatsappEnabled,
          emailEnabled:
            field === "emailEnabled" ? !rule.emailEnabled : rule.emailEnabled,
          inAppEnabled:
            field === "inAppEnabled" ? !rule.inAppEnabled : rule.inAppEnabled,
        })
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSavingSettings(true);
    try {
      const fd = new FormData();
      fd.set("whatsappMode", whatsappMode);
      fd.set("emailMode", emailMode);
      fd.set(
        "whatsappProvider",
        whatsappMode === "live" ? "meta_cloud" : "sandbox"
      );
      fd.set("emailProvider", emailMode === "live" ? "resend" : "sandbox");
      fd.set("adminAlertWhatsapp", adminAlertWhatsapp);
      fd.set("adminAlertEmail", adminAlertEmail);
      fd.set("maxRetryAttempts", maxRetryAttempts);
      fd.set("simulateFailureNext", simulateFailureNext ? "true" : "false");
      showResult(await saveNotificationSettingsAction(fd));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canManage) return;
    setSavingTemplate(true);
    try {
      const fd = new FormData(e.currentTarget);
      showResult(await saveNotificationTemplateAction(fd));
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleRemoveOptOut = async (optOutId: string) => {
    if (!canManage) return;
    setBusyId(optOutId);
    try {
      showResult(await removeNotificationOptOutAction(optOutId));
    } finally {
      setBusyId(null);
    }
  };

  const filteredAlerts = React.useMemo(
    () =>
      alertFilter === "unread"
        ? data.alerts.filter((a) => !a.isRead)
        : data.alerts,
    [data.alerts, alertFilter]
  );

  const filteredLogs = React.useMemo(() => {
    return data.logs.filter((l) => {
      if (logChannelFilter !== "all" && l.channel !== logChannelFilter) {
        return false;
      }
      if (logStatusFilter === "all") return true;
      if (logStatusFilter === "sent_ok") {
        return (
          l.status === "simulated" ||
          l.status === "sent" ||
          l.status === "delivered" ||
          l.status === "read"
        );
      }
      return l.status === logStatusFilter;
    });
  }, [data.logs, logChannelFilter, logStatusFilter]);

  const customerRules = data.rules.filter((r) => r.audience === "customer");
  const adminRules = data.rules.filter((r) => r.audience === "admin");

  const simulatedOrSentCount = data.logs.filter(
    (l) =>
      l.status === "simulated" ||
      l.status === "sent" ||
      l.status === "delivered" ||
      l.status === "read"
  ).length;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header & Mode Strip */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-ink-primary">
              Notifications &amp; Alerts
            </h1>
            <Badge
              variant={
                data.settings.whatsappMode === "live" ? "success" : "primary"
              }
            >
              <FlaskConical className="mr-1 h-3 w-3" aria-hidden="true" />
              WhatsApp:{" "}
              {data.settings.whatsappMode === "live"
                ? "Live (Meta)"
                : "Sandbox (₹0)"}
            </Badge>
            <Badge
              variant={
                data.settings.emailMode === "live" ? "success" : "subtle"
              }
            >
              Email:{" "}
              {data.settings.emailMode === "live"
                ? "Live (Resend)"
                : "Sandbox (₹0)"}
            </Badge>
          </div>
          <p className="text-sm text-ink-secondary">
            Manage customer WhatsApp &amp; Email order updates, operational
            store alerts, delivery logs, safe retries, and customer opt-outs.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => router.refresh()}
          className="self-start sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Refresh Logs</span>
        </Button>
      </div>

      {/* Sandbox Safety Banner */}
      {data.settings.whatsappMode === "sandbox" &&
        data.settings.emailMode === "sandbox" && (
          <div className="flex items-start gap-2.5 rounded-token-lg border border-brand-primary/25 bg-brand-primary/[0.05] px-4 py-3 text-xs sm:text-sm text-ink-primary">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Sandbox Mode Active (₹0 external cost — zero real messages sent)
              </p>
              <p className="text-xs text-ink-secondary">
                All order events, opt-out checks, failure simulation, retries,
                and admin alerts run end-to-end and log cleanly below. Connect
                Meta WhatsApp Cloud API or Resend only when you approve going
                live.
              </p>
            </div>
          </div>
        )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role={toast.ok ? "status" : "alert"}
          className={cn(
            "flex items-start justify-between gap-3 rounded-token-md border px-4 py-3 text-sm",
            toast.ok
              ? "border-status-success/30 bg-status-success-bg text-status-success"
              : "border-status-danger/30 bg-status-danger-bg text-status-danger"
          )}
        >
          <div className="flex items-start gap-2">
            {toast.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3.5">
          <p className="text-xs font-medium text-ink-secondary">
            Unread Admin Alerts
          </p>
          <p className="price-numeric mt-1 font-display text-2xl font-bold text-ink-primary">
            {data.unreadAlertCount}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-xs font-medium text-ink-secondary">
            Sent / Simulated (Recent)
          </p>
          <p className="price-numeric mt-1 font-display text-2xl font-bold text-ink-primary">
            {simulatedOrSentCount}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-xs font-medium text-ink-secondary">
            Failed Messages
          </p>
          <p
            className={cn(
              "price-numeric mt-1 font-display text-2xl font-bold",
              data.failedLogCount > 0 ? "text-status-danger" : "text-ink-primary"
            )}
          >
            {data.failedLogCount}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-xs font-medium text-ink-secondary">
            Customer Opt-Outs
          </p>
          <p className="price-numeric mt-1 font-display text-2xl font-bold text-ink-primary">
            {data.optOuts.length}
          </p>
        </Card>
      </div>

      {/* Responsive 4-Tab Bar */}
      <div
        role="tablist"
        aria-label="Notification management sections"
        className="flex flex-wrap gap-2 border-b border-line pb-3"
      >
        {(
          [
            {
              id: "alerts",
              label: "Alerts Inbox",
              icon: Bell,
              count: data.unreadAlertCount,
            },
            {
              id: "logs",
              label: "Message Logs",
              icon: MessageSquare,
              count: data.failedLogCount,
              danger: data.failedLogCount > 0,
            },
            {
              id: "rules",
              label: "Events & Settings",
              icon: Settings2,
            },
            {
              id: "templates",
              label: "Templates & Opt-Outs",
              icon: FileText,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex min-h-[40px] items-center gap-2 rounded-token-md border px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm",
                active
                  ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                  : "border-line bg-surface text-ink-primary hover:bg-subtle"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {"count" in tab && tab.count > 0 && (
                <span
                  className={cn(
                    "inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                    active
                      ? "bg-white/20 text-white"
                      : "danger" in tab && tab.danger
                        ? "bg-status-danger text-white"
                        : "bg-brand-accent text-brand-accent-fg"
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: ADMIN ALERTS INBOX                                           */}
      {/* =================================================================== */}
      {activeTab === "alerts" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base sm:text-lg">
                Operational Alerts Inbox
              </CardTitle>
              <CardDescription>
                New orders, cancellations, failed deliveries, low-stock /
                out-of-stock SKUs, and failed customer notifications.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-token-md border border-line bg-canvas p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAlertFilter("all")}
                  className={cn(
                    "rounded-token-sm px-2.5 py-1 font-semibold",
                    alertFilter === "all"
                      ? "bg-brand-primary text-brand-primary-fg"
                      : "text-ink-secondary"
                  )}
                >
                  All ({data.alerts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAlertFilter("unread")}
                  className={cn(
                    "rounded-token-sm px-2.5 py-1 font-semibold",
                    alertFilter === "unread"
                      ? "bg-brand-primary text-brand-primary-fg"
                      : "text-ink-secondary"
                  )}
                >
                  Unread ({data.unreadAlertCount})
                </button>
              </div>
              {data.unreadAlertCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busyId === "mark-all"}
                  onClick={handleMarkAllRead}
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mark All Read</span>
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-4">
            {filteredAlerts.length === 0 ? (
              <div className="py-10 text-center text-sm text-ink-secondary">
                {alertFilter === "unread"
                  ? "No unread operational alerts right now."
                  : "No operational alerts yet. New orders, stock drops, or delivery failures will appear here automatically."}
              </div>
            ) : (
              <div className="divide-y divide-line">
                {filteredAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={cn(
                      "flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between",
                      !alert.isRead && "bg-brand-primary/[0.02] -mx-2 px-2 rounded-token-md"
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {alert.severity === "critical" ? (
                          <Badge variant="danger">Critical</Badge>
                        ) : alert.severity === "warning" ? (
                          <Badge variant="warning">Warning</Badge>
                        ) : (
                          <Badge variant="primary">Info</Badge>
                        )}
                        <span className="font-display text-sm font-bold text-ink-primary">
                          {alert.title}
                        </span>
                        {!alert.isRead && (
                          <span className="inline-block h-2 w-2 rounded-full bg-brand-accent" />
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
                        {alert.message}
                      </p>
                      <p className="text-[11px] text-ink-secondary">
                        {alert.alertType} ·{" "}
                        {formatOrderDateTimeIST(alert.createdAt)}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {alert.actionHref && (
                        <Button asChild size="sm" variant="outline">
                          <Link href={alert.actionHref}>
                            <span>Open</span>
                            <ExternalLink
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                        </Button>
                      )}
                      {!alert.isRead && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busyId === alert.id}
                          onClick={() => handleMarkAlertRead(alert.id)}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mark Read</span>
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* =================================================================== */}
      {/* TAB 2: MESSAGE LOGS & SAFE RETRY                                    */}
      {/* =================================================================== */}
      {activeTab === "logs" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base sm:text-lg">
                Notification Delivery Logs
              </CardTitle>
              <CardDescription>
                PII-masked history of WhatsApp &amp; Email updates. Retrying a
                failed message updates the same row in-place to prevent
                duplicate sends.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by channel"
                value={logChannelFilter}
                onChange={(e) => setLogChannelFilter(e.target.value)}
                className="h-9 rounded-token-md border border-line bg-canvas px-2.5 text-xs font-medium text-ink-primary"
              >
                <option value="all">All Channels</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
              </select>
              <select
                aria-label="Filter by status"
                value={logStatusFilter}
                onChange={(e) => setLogStatusFilter(e.target.value)}
                className="h-9 rounded-token-md border border-line bg-canvas px-2.5 text-xs font-medium text-ink-primary"
              >
                <option value="all">All Statuses</option>
                <option value="failed">Failed Only</option>
                <option value="simulated">Simulated (Sandbox)</option>
                <option value="sent_ok">Sent / Delivered</option>
                <option value="skipped_opt_out">Skipped (Opt-Out)</option>
              </select>
            </div>
          </CardHeader>

          <CardContent className="pt-4">
            {filteredLogs.length === 0 ? (
              <div className="py-10 text-center text-sm text-ink-secondary">
                No notification logs match the selected filter yet.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredLogs.map((log) => {
                  const statusBadge = getLogStatusBadge(log.status);
                  const canRetry =
                    canManage &&
                    log.status === "failed" &&
                    log.attemptCount < data.settings.maxRetryAttempts;

                  return (
                    <div
                      key={log.id}
                      className="flex flex-col gap-3 rounded-token-md border border-line bg-canvas p-3.5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={statusBadge.variant}>
                            {statusBadge.label}
                          </Badge>
                          <Badge variant="subtle" className="uppercase">
                            {log.channel === "whatsapp" ? (
                              <MessageSquare className="mr-1 h-3 w-3" />
                            ) : (
                              <Mail className="mr-1 h-3 w-3" />
                            )}
                            {log.channel} · {log.provider}
                          </Badge>
                          {log.orderNumber && (
                            <Link
                              href={
                                log.orderId
                                  ? `/admin/orders/${log.orderId}`
                                  : "/admin/orders"
                              }
                              className="text-xs font-bold text-brand-primary hover:underline"
                            >
                              {log.orderNumber}
                            </Link>
                          )}
                        </div>

                        <p className="break-words text-sm font-semibold text-ink-primary">
                          {log.renderedSummary}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
                          <span>Event: {log.eventKey}</span>
                          <span>Recipient: {log.recipientMasked}</span>
                          <span>
                            Attempts: {log.attemptCount}/
                            {data.settings.maxRetryAttempts}
                          </span>
                          <span>{formatOrderDateTimeIST(log.createdAt)}</span>
                        </div>

                        {log.providerMessageId && (
                          <p className="truncate font-mono text-[11px] text-ink-secondary">
                            Msg ID: {log.providerMessageId}
                          </p>
                        )}

                        {log.errorMessage && (
                          <p className="rounded-token-sm bg-status-danger-bg px-2.5 py-1.5 text-xs font-medium text-status-danger">
                            {log.errorMessage}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {canRetry && (
                          <Button
                            type="button"
                            size="sm"
                            variant="accent"
                            disabled={busyId === log.id}
                            onClick={() => handleRetryLog(log.id)}
                          >
                            {busyId === log.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RotateCcw
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            <span>Retry Failed</span>
                          </Button>
                        )}
                        {log.status === "failed" &&
                          log.attemptCount >=
                            data.settings.maxRetryAttempts && (
                            <Badge variant="danger">Max Retries Reached</Badge>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* =================================================================== */}
      {/* TAB 3: EVENT RULES & SANDBOX / PROVIDER SETTINGS                    */}
      {/* =================================================================== */}
      {activeTab === "rules" && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Event Rules */}
          <div className="space-y-5 lg:col-span-7">
            <Card>
              <CardHeader className="border-b border-line pb-4">
                <CardTitle className="text-base sm:text-lg">
                  Customer Order Notifications (8 Events)
                </CardTitle>
                <CardDescription>
                  Enable or disable WhatsApp (primary) and Email (secondary) per
                  order milestone.
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-line pt-3">
                {customerRules.map((rule) => (
                  <div
                    key={rule.eventKey}
                    className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-primary">
                        {rule.label}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {rule.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={rule.whatsappEnabled ? "primary" : "outline"}
                        disabled={
                          !canManage ||
                          busyId === `${rule.eventKey}:whatsappEnabled`
                        }
                        onClick={() =>
                          handleToggleRule(rule, "whatsappEnabled")
                        }
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>
                          WA: {rule.whatsappEnabled ? "ON" : "OFF"}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={rule.emailEnabled ? "primary" : "outline"}
                        disabled={
                          !canManage ||
                          busyId === `${rule.eventKey}:emailEnabled`
                        }
                        onClick={() => handleToggleRule(rule, "emailEnabled")}
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>
                          Email: {rule.emailEnabled ? "ON" : "OFF"}
                        </span>
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-line pb-4">
                <CardTitle className="text-base sm:text-lg">
                  Admin Operational Alerts (7 Events)
                </CardTitle>
                <CardDescription>
                  In-app Control Room alerts for store operations &amp; stock
                  health.
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-line pt-3">
                {adminRules.map((rule) => (
                  <div
                    key={rule.eventKey}
                    className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-primary">
                        {rule.label}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {rule.description}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={rule.inAppEnabled ? "primary" : "outline"}
                      disabled={
                        !canManage ||
                        busyId === `${rule.eventKey}:inAppEnabled`
                      }
                      onClick={() => handleToggleRule(rule, "inAppEnabled")}
                      className="self-start sm:self-auto"
                    >
                      <Bell className="h-3.5 w-3.5" />
                      <span>In-App: {rule.inAppEnabled ? "ON" : "OFF"}</span>
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Right: Provider Settings & Sandbox Testing */}
          <div className="space-y-5 lg:col-span-5">
            <Card>
              <CardHeader className="border-b border-line pb-4">
                <CardTitle className="text-base sm:text-lg">
                  Provider Mode &amp; Sandbox Testing
                </CardTitle>
                <CardDescription>
                  Credentials live strictly in server environment variables and
                  are never exposed to browsers.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {/* Readiness Indicators */}
                <div className="space-y-2 rounded-token-md border border-line bg-subtle/40 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink-primary">
                      Meta WhatsApp Cloud API Env
                    </span>
                    <Badge
                      variant={
                        data.envStatus.metaConfigured ? "success" : "subtle"
                      }
                    >
                      {data.envStatus.metaConfigured
                        ? "Configured"
                        : "Not Connected"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink-primary">
                      Resend Email API Env
                    </span>
                    <Badge
                      variant={
                        data.envStatus.resendConfigured ? "success" : "subtle"
                      }
                    >
                      {data.envStatus.resendConfigured
                        ? "Configured"
                        : "Not Connected"}
                    </Badge>
                  </div>
                  <div className="border-t border-line pt-2 text-[11px] text-ink-secondary">
                    <p className="font-semibold text-ink-primary">
                      Signed Webhook Endpoints:
                    </p>
                    <p className="break-all font-mono">
                      {data.envStatus.siteUrl}
                      /api/notifications/webhook/meta_cloud
                    </p>
                    <p className="break-all font-mono">
                      {data.envStatus.siteUrl}
                      /api/notifications/webhook/resend
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="notif-wa-mode"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        WhatsApp Mode
                      </label>
                      <select
                        id="notif-wa-mode"
                        value={whatsappMode}
                        disabled={!canManage}
                        onChange={(e) =>
                          setWhatsappMode(
                            e.target.value === "live" ? "live" : "sandbox"
                          )
                        }
                        className="h-10 w-full rounded-token-md border border-line bg-canvas px-3 text-sm text-ink-primary"
                      >
                        <option value="sandbox">Sandbox (₹0 Simulated)</option>
                        <option
                          value="live"
                          disabled={!data.envStatus.metaConfigured}
                        >
                          Live — Meta Cloud API{" "}
                          {!data.envStatus.metaConfigured
                            ? "(Configure Env First)"
                            : ""}
                        </option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="notif-em-mode"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Email Mode
                      </label>
                      <select
                        id="notif-em-mode"
                        value={emailMode}
                        disabled={!canManage}
                        onChange={(e) =>
                          setEmailMode(
                            e.target.value === "live" ? "live" : "sandbox"
                          )
                        }
                        className="h-10 w-full rounded-token-md border border-line bg-canvas px-3 text-sm text-ink-primary"
                      >
                        <option value="sandbox">Sandbox (₹0 Simulated)</option>
                        <option
                          value="live"
                          disabled={!data.envStatus.resendConfigured}
                        >
                          Live — Resend{" "}
                          {!data.envStatus.resendConfigured
                            ? "(Configure Env First)"
                            : ""}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="notif-max-retries"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Max Safe Retry Attempts
                    </label>
                    <Input
                      id="notif-max-retries"
                      type="number"
                      min={1}
                      max={10}
                      disabled={!canManage}
                      value={maxRetryAttempts}
                      onChange={(e) => setMaxRetryAttempts(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="notif-admin-wa"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Owner Alert WhatsApp (Optional — for future live alerts)
                    </label>
                    <Input
                      id="notif-admin-wa"
                      type="tel"
                      disabled={!canManage}
                      value={adminAlertWhatsapp}
                      onChange={(e) => setAdminAlertWhatsapp(e.target.value)}
                      placeholder="10-digit Indian mobile"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="notif-admin-email"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Owner Alert Email (Optional)
                    </label>
                    <Input
                      id="notif-admin-email"
                      type="email"
                      disabled={!canManage}
                      value={adminAlertEmail}
                      onChange={(e) => setAdminAlertEmail(e.target.value)}
                      placeholder="owner@gonalagencies.in"
                    />
                  </div>

                  {/* Sandbox Failure Simulation Switch */}
                  <div className="rounded-token-md border border-status-warning/40 bg-status-warning-bg/60 p-3">
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-primary">
                      <input
                        id="notif-simulate-failure"
                        type="checkbox"
                        disabled={!canManage}
                        checked={simulateFailureNext}
                        onChange={(e) =>
                          setSimulateFailureNext(e.target.checked)
                        }
                        className="mt-0.5 h-4 w-4 accent-brand-primary"
                      />
                      <span>
                        <strong className="font-semibold">
                          Simulate provider failure on next WhatsApp send (one-shot)
                        </strong>
                        <span className="block text-[11px] text-ink-secondary">
                          Use this to test failed-message logging, Admin Failed
                          Alerts, and in-place Safe Retry. Automatically resets
                          after 1 send.
                        </span>
                      </span>
                    </label>
                  </div>

                  {canManage ? (
                    <Button
                      type="submit"
                      variant="accent"
                      disabled={savingSettings}
                      className="w-full"
                    >
                      {savingSettings ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Saving Settings…</span>
                        </>
                      ) : (
                        <span>Save Notification Settings</span>
                      )}
                    </Button>
                  ) : (
                    <p className="text-xs text-ink-secondary">
                      Only Store Owners and Managers can modify notification
                      settings.
                    </p>
                  )}
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: TEMPLATES & OPT-OUTS                                         */}
      {/* =================================================================== */}
      {activeTab === "templates" && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Templates Editor */}
          <div className="space-y-4 lg:col-span-8">
            <Card>
              <CardHeader className="border-b border-line pb-4">
                <CardTitle className="text-base sm:text-lg">
                  Message Templates (WhatsApp &amp; Email)
                </CardTitle>
                <CardDescription>
                  Placeholders:{" "}
                  <code className="text-[11px]">
                    {"{{customer_name}}, {{order_number}}, {{items_summary}}, {{total_amount}}, {{status_label}}, {{delivery_info}}, {{tracking_url}}"}
                  </code>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <div className="flex flex-wrap gap-1.5">
                  {data.templates.map((tpl) => (
                    <button
                      key={tpl.eventKey}
                      type="button"
                      onClick={() => setSelectedTemplateKey(tpl.eventKey)}
                      className={cn(
                        "rounded-token-sm border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                        selectedTemplateKey === tpl.eventKey
                          ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
                          : "border-line bg-canvas text-ink-primary hover:bg-subtle"
                      )}
                    >
                      {tpl.eventKey.replace("customer.", "").replaceAll("_", " ")}
                    </button>
                  ))}
                </div>

                {activeTemplate && (
                  <form
                    key={activeTemplate.eventKey}
                    onSubmit={handleSaveTemplate}
                    className="space-y-4 border-t border-line pt-4"
                  >
                    <input
                      type="hidden"
                      name="eventKey"
                      value={activeTemplate.eventKey}
                    />

                    {/* Meta WhatsApp Approval Guard Notice */}
                    <div className="flex items-start gap-2 rounded-token-md border border-line bg-subtle/50 p-3 text-xs text-ink-secondary">
                      <Lock
                        className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-semibold text-ink-primary">
                          Meta WhatsApp Template Approval Lock:{" "}
                          <Badge
                            variant={
                              activeTemplate.waApprovalStatus === "approved"
                                ? "success"
                                : "warning"
                            }
                            className="ml-1 uppercase"
                          >
                            {activeTemplate.waApprovalStatus}
                          </Badge>
                        </p>
                        <p className="mt-0.5">
                          Editing WhatsApp template text never bypasses Meta
                          approval. Live Meta Cloud API sends only when a
                          template is approved in Meta Business Manager.
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1 sm:col-span-2">
                        <label
                          htmlFor="tpl-wa-name"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Meta WhatsApp Template Name
                        </label>
                        <Input
                          id="tpl-wa-name"
                          name="waTemplateName"
                          disabled={!canManage}
                          defaultValue={activeTemplate.waTemplateName}
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="tpl-wa-lang"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Language Code
                        </label>
                        <Input
                          id="tpl-wa-lang"
                          name="waLanguageCode"
                          disabled={!canManage}
                          defaultValue={activeTemplate.waLanguageCode}
                          required
                        />
                      </div>
                    </div>

                    <input
                      type="hidden"
                      name="waApprovalStatus"
                      value={activeTemplate.waApprovalStatus}
                    />

                    <div className="space-y-1">
                      <label
                        htmlFor="tpl-wa-preview"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        WhatsApp Utility Template Preview Body
                      </label>
                      <textarea
                        id="tpl-wa-preview"
                        name="waPreviewBody"
                        rows={3}
                        disabled={!canManage}
                        defaultValue={activeTemplate.waPreviewBody}
                        className="w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-xs sm:text-sm text-ink-primary"
                      />
                    </div>

                    <div className="space-y-3 border-t border-line pt-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                        Email Template (Secondary Channel)
                      </p>
                      <div className="space-y-1">
                        <label
                          htmlFor="tpl-em-subject"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Email Subject
                        </label>
                        <Input
                          id="tpl-em-subject"
                          name="emailSubject"
                          disabled={!canManage}
                          defaultValue={activeTemplate.emailSubject}
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="tpl-em-heading"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Email Heading
                        </label>
                        <Input
                          id="tpl-em-heading"
                          name="emailHeading"
                          disabled={!canManage}
                          defaultValue={activeTemplate.emailHeading}
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="tpl-em-body"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Email Intro Copy
                        </label>
                        <textarea
                          id="tpl-em-body"
                          name="emailBodyIntro"
                          rows={3}
                          disabled={!canManage}
                          defaultValue={activeTemplate.emailBodyIntro}
                          className="w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-xs sm:text-sm text-ink-primary"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="tpl-em-footer"
                          className="block text-xs font-semibold text-ink-primary"
                        >
                          Email Footer Note
                        </label>
                        <Input
                          id="tpl-em-footer"
                          name="emailFooterNote"
                          disabled={!canManage}
                          defaultValue={activeTemplate.emailFooterNote}
                        />
                      </div>
                    </div>

                    {canManage && (
                      <Button
                        type="submit"
                        variant="accent"
                        disabled={savingTemplate}
                      >
                        {savingTemplate ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Saving Template…</span>
                          </>
                        ) : (
                          <span>Save Template</span>
                        )}
                      </Button>
                    )}
                  </form>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Opt-Out Registry */}
          <div className="lg:col-span-4">
            <Card>
              <CardHeader className="border-b border-line pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldAlert
                    className="h-4 w-4 text-status-warning"
                    aria-hidden="true"
                  />
                  <span>Customer Opt-Outs</span>
                </CardTitle>
                <CardDescription>
                  Contacts who turned off notifications in Account or replied
                  STOP on WhatsApp. Never messaged while listed here.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {data.optOuts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-ink-secondary">
                    No global opt-outs recorded.
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {data.optOuts.map((o) => (
                      <div
                        key={o.id}
                        className="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Badge variant="warning" className="uppercase">
                              {o.channel}
                            </Badge>
                            <span className="font-semibold text-ink-primary">
                              {o.contactMasked}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-ink-secondary">
                            Source: {o.source.replaceAll("_", " ")}
                          </p>
                        </div>
                        {canManage && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busyId === o.id}
                            onClick={() => handleRemoveOptOut(o.id)}
                            aria-label="Remove opt-out"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-status-danger" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
