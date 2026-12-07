import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { metaCloudWhatsAppAdapter } from "./adapters/whatsapp";
import { resendEmailAdapter } from "./adapters/email";
import { emitAdminAlert } from "./service";
import {
  getPublicSiteUrl,
  type AdminAlertRecord,
  type NotificationEventRuleRecord,
  type NotificationLogRecord,
  type NotificationSettingsRecord,
  type NotificationTemplateRecord,
} from "./types";

export interface NotificationOptOutRecord {
  id: string;
  channel: "whatsapp" | "email";
  contactMasked: string;
  source: string;
  reason: string | null;
  createdAt: string;
}

export interface NotificationProviderEnvStatus {
  metaConfigured: boolean;
  metaWebhookConfigured: boolean;
  resendConfigured: boolean;
  resendWebhookConfigured: boolean;
  siteUrl: string;
}

export interface AdminNotificationsPageData {
  settings: NotificationSettingsRecord;
  rules: NotificationEventRuleRecord[];
  templates: NotificationTemplateRecord[];
  logs: NotificationLogRecord[];
  alerts: AdminAlertRecord[];
  optOuts: NotificationOptOutRecord[];
  unreadAlertCount: number;
  failedLogCount: number;
  envStatus: NotificationProviderEnvStatus;
}

/**
 * Fast unread alert count for the AdminShell sidebar badge.
 */
export async function getAdminUnreadAlertCount(): Promise<number> {
  if (!isSupabaseConfigured()) return 0;
  try {
    const service = createSupabaseServiceClient();
    const { count } = await service
      .from("admin_alerts")
      .select("id", { count: "exact", head: true })
      .eq("is_read", false);
    return count ?? 0;
  } catch {
    return 0;
  }
}

/**
 * Checks for `placed` orders older than 24 hours and emits a daily-deduplicated
 * `admin.orders_awaiting_action` operational alert.
 */
export async function checkOrdersAwaitingActionAlert(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const service = createSupabaseServiceClient();
    const cutoffIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await service
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("order_status", "placed")
      .lt("created_at", cutoffIso);

    if ((count ?? 0) > 0) {
      const todayKey = new Date().toISOString().slice(0, 10);
      await emitAdminAlert({
        alertType: "admin.orders_awaiting_action",
        idempotencyKey: `adm:awaiting_action:${todayKey}`,
        severity: "warning",
        title: `${count} Order${count === 1 ? "" : "s"} Awaiting Confirmation (>24h)`,
        message: `You have ${count} newly placed order${count === 1 ? "" : "s"} older than 24 hours still waiting for confirmation or dispatch scheduling.`,
        entityType: "orders",
        actionHref: "/admin/orders?status=placed",
      });
    }
  } catch {
    // Non-blocking check
  }
}

export async function getAdminNotificationsData(): Promise<AdminNotificationsPageData> {
  const envStatus: NotificationProviderEnvStatus = {
    metaConfigured: metaCloudWhatsAppAdapter.isConfigured(),
    metaWebhookConfigured: Boolean(
      process.env.META_WA_APP_SECRET?.trim() &&
        process.env.META_WA_VERIFY_TOKEN?.trim()
    ),
    resendConfigured: resendEmailAdapter.isConfigured(),
    resendWebhookConfigured: Boolean(process.env.RESEND_WEBHOOK_SECRET?.trim()),
    siteUrl: getPublicSiteUrl(),
  };

  if (!isSupabaseConfigured()) {
    return {
      settings: {
        whatsappMode: "sandbox",
        emailMode: "sandbox",
        whatsappProvider: "sandbox",
        emailProvider: "sandbox",
        adminAlertWhatsapp: null,
        adminAlertEmail: null,
        maxRetryAttempts: 3,
        simulateFailureNext: false,
      },
      rules: [],
      templates: [],
      logs: [],
      alerts: [],
      optOuts: [],
      unreadAlertCount: 0,
      failedLogCount: 0,
      envStatus,
    };
  }

  const service = createSupabaseServiceClient();
  const [
    settingsRes,
    rulesRes,
    templatesRes,
    logsRes,
    alertsRes,
    optOutsRes,
  ] = await Promise.all([
    service
      .from("notification_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle(),
    service
      .from("notification_event_rules")
      .select("*")
      .order("audience", { ascending: true })
      .order("event_key", { ascending: true }),
    service
      .from("notification_templates")
      .select("*")
      .order("event_key", { ascending: true }),
    service
      .from("notification_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(80),
    service
      .from("admin_alerts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    service
      .from("notification_opt_outs")
      .select("id, channel, contact_masked, source, reason, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const s = settingsRes.data;
  const settings: NotificationSettingsRecord = {
    whatsappMode: s?.whatsapp_mode === "live" ? "live" : "sandbox",
    emailMode: s?.email_mode === "live" ? "live" : "sandbox",
    whatsappProvider:
      s?.whatsapp_provider === "meta_cloud" ? "meta_cloud" : "sandbox",
    emailProvider: s?.email_provider === "resend" ? "resend" : "sandbox",
    adminAlertWhatsapp: s?.admin_alert_whatsapp ?? null,
    adminAlertEmail: s?.admin_alert_email ?? null,
    maxRetryAttempts: Number(s?.max_retry_attempts ?? 3),
    simulateFailureNext: Boolean(s?.simulate_failure_next ?? false),
    updatedAt: s?.updated_at ?? undefined,
  };

  const rules: NotificationEventRuleRecord[] = (rulesRes.data ?? []).map((r) => ({
    eventKey: r.event_key,
    audience: r.audience === "admin" ? "admin" : "customer",
    label: r.label,
    description: r.description ?? "",
    whatsappEnabled: Boolean(r.whatsapp_enabled),
    emailEnabled: Boolean(r.email_enabled),
    inAppEnabled: Boolean(r.in_app_enabled),
    sortOrder: Number(r.sort_order ?? 0),
  }));

  const templates: NotificationTemplateRecord[] = (templatesRes.data ?? []).map(
    (t) => ({
      eventKey: t.event_key,
      emailSubject: t.email_subject,
      emailHeading: t.email_heading,
      emailBodyIntro: t.email_body_intro,
      emailFooterNote: t.email_footer_note ?? "",
      waTemplateName: t.wa_template_name,
      waLanguageCode: t.wa_language_code ?? "en",
      waApprovalStatus: t.wa_approval_status ?? "draft",
      waPreviewBody: t.wa_preview_body ?? "",
    })
  );

  const logs: NotificationLogRecord[] = (logsRes.data ?? []).map((l) => ({
    id: l.id,
    idempotencyKey: l.idempotency_key,
    eventKey: l.event_key,
    audience: l.audience === "admin" ? "admin" : "customer",
    channel: l.channel,
    provider: l.provider,
    orderId: l.order_id ?? null,
    orderNumber: l.order_number ?? null,
    productId: l.product_id ?? null,
    recipientMasked: l.recipient_masked,
    templateKey: l.template_key ?? null,
    renderedSummary: l.rendered_summary ?? null,
    status: l.status,
    providerMessageId: l.provider_message_id ?? null,
    providerStatus: l.provider_status ?? null,
    errorMessage: l.error_message ?? null,
    attemptCount: Number(l.attempt_count ?? 0),
    lastAttemptAt: l.last_attempt_at ?? l.created_at,
    deliveredAt: l.delivered_at ?? null,
    createdAt: l.created_at,
  }));

  const alerts: AdminAlertRecord[] = (alertsRes.data ?? []).map((a) => ({
    id: a.id,
    idempotencyKey: a.idempotency_key ?? null,
    alertType: a.alert_type,
    severity:
      a.severity === "critical" || a.severity === "warning"
        ? a.severity
        : "info",
    title: a.title,
    message: a.message,
    entityType: a.entity_type ?? null,
    entityId: a.entity_id ?? null,
    actionHref: a.action_href ?? null,
    isRead: Boolean(a.is_read),
    readAt: a.read_at ?? null,
    createdAt: a.created_at,
  }));

  const optOuts: NotificationOptOutRecord[] = (optOutsRes.data ?? []).map(
    (o) => ({
      id: o.id,
      channel: o.channel === "email" ? "email" : "whatsapp",
      contactMasked: o.contact_masked,
      source: o.source,
      reason: o.reason ?? null,
      createdAt: o.created_at,
    })
  );

  const unreadAlertCount = alerts.filter((a) => !a.isRead).length;
  const failedLogCount = logs.filter((l) => l.status === "failed").length;

  return {
    settings,
    rules,
    templates,
    logs,
    alerts,
    optOuts,
    unreadAlertCount,
    failedLogCount,
    envStatus,
  };
}
