import "server-only";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { DEFAULT_STORE_BRAND_CONFIG } from "@/lib/config/store";
import { ORDER_STATUS_META, type OrderStatus } from "@/lib/orders/constants";
import { formatINR } from "@/lib/utils";
import { logSystemError } from "@/lib/ops/error-logger";
import { getEmailAdapter } from "./adapters/email";
import { getWhatsAppAdapter } from "./adapters/whatsapp";
import { buildOrderTransactionalEmail } from "./email-renderer";
import {
  getPublicSiteUrl,
  hashNotificationContact,
  maskEmailAddress,
  maskIndianPhone,
  normalizeIndianPhoneToE164,
  renderTemplatePlaceholders,
  type AdminAlertEventKey,
  type CustomerNotificationEventKey,
  type NotificationChannel,
  type NotificationSettingsRecord,
  type NotificationTemplateRecord,
} from "./types";

interface ServiceOrderSnapshot {
  id: string;
  order_number: string;
  user_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  subtotal: number | string;
  delivery_fee: number | string;
  total_amount: number | string;
  order_status: OrderStatus;
  fulfillment_type: "delivery" | "store_pickup" | null;
  delivery_zone_name: string | null;
  shipping_address_snapshot: Record<string, unknown> | null;
  whatsapp_opt_in: boolean | null;
  email_opt_in: boolean | null;
  order_items: {
    product_title_snapshot: string;
    quantity: number;
    line_total: number | string;
  }[];
  order_deliveries?:
    | {
        delivery_status?: string | null;
        assigned_to_name?: string | null;
        tracking_reference?: string | null;
        scheduled_date?: string | null;
        scheduled_slot?: string | null;
      }
    | {
        delivery_status?: string | null;
        assigned_to_name?: string | null;
        tracking_reference?: string | null;
        scheduled_date?: string | null;
        scheduled_slot?: string | null;
      }[]
    | null;
}

async function loadStoreBrandingForNotification(): Promise<{
  storeName: string;
  storeAddress: string;
  contactPhone: string | null;
}> {
  try {
    const service = createSupabaseServiceClient();
    const { data } = await service
      .from("store_settings")
      .select("store_name, contact_phone, showroom_address")
      .eq("id", 1)
      .maybeSingle();

    return {
      storeName: data?.store_name || DEFAULT_STORE_BRAND_CONFIG.storeName,
      storeAddress:
        data?.showroom_address ||
        DEFAULT_STORE_BRAND_CONFIG.storeAddress ||
        "Gonal Showroom, Sakoli (near Bhandara), Maharashtra",
      contactPhone:
        data?.contact_phone ?? DEFAULT_STORE_BRAND_CONFIG.contactPhone ?? null,
    };
  } catch {
    return {
      storeName: DEFAULT_STORE_BRAND_CONFIG.storeName,
      storeAddress:
        DEFAULT_STORE_BRAND_CONFIG.storeAddress ||
        "Gonal Showroom, Sakoli (near Bhandara), Maharashtra",
      contactPhone: DEFAULT_STORE_BRAND_CONFIG.contactPhone ?? null,
    };
  }
}

async function loadNotificationSettings(): Promise<NotificationSettingsRecord> {
  const service = createSupabaseServiceClient();
  const { data } = await service
    .from("notification_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  return {
    whatsappMode: data?.whatsapp_mode === "live" ? "live" : "sandbox",
    emailMode: data?.email_mode === "live" ? "live" : "sandbox",
    whatsappProvider:
      data?.whatsapp_provider === "meta_cloud" ? "meta_cloud" : "sandbox",
    emailProvider: data?.email_provider === "resend" ? "resend" : "sandbox",
    adminAlertWhatsapp: data?.admin_alert_whatsapp ?? null,
    adminAlertEmail: data?.admin_alert_email ?? null,
    maxRetryAttempts: Number(data?.max_retry_attempts ?? 3),
    simulateFailureNext: Boolean(data?.simulate_failure_next ?? false),
    updatedAt: data?.updated_at ?? undefined,
  };
}

/**
 * Atomically consumes the one-shot `simulate_failure_next` testing switch if ON.
 */
async function consumeSimulateFailureFlag(): Promise<boolean> {
  const service = createSupabaseServiceClient();
  const { data } = await service
    .from("notification_settings")
    .update({ simulate_failure_next: false })
    .eq("id", 1)
    .eq("simulate_failure_next", true)
    .select("id")
    .maybeSingle();
  return Boolean(data?.id);
}

async function isContactOptedOut(
  channel: NotificationChannel,
  contactHash: string
): Promise<boolean> {
  const service = createSupabaseServiceClient();
  const { data } = await service
    .from("notification_opt_outs")
    .select("id")
    .eq("channel", channel)
    .eq("contact_hash", contactHash)
    .maybeSingle();
  return Boolean(data?.id);
}

/**
 * Creates a deduplicated in-app Admin Operational Alert (respecting event rules).
 */
export async function emitAdminAlert(params: {
  alertType: AdminAlertEventKey;
  idempotencyKey: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  actionHref?: string;
}): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const service = createSupabaseServiceClient();
    const { data: rule } = await service
      .from("notification_event_rules")
      .select("in_app_enabled")
      .eq("event_key", params.alertType)
      .maybeSingle();

    if (rule && !rule.in_app_enabled) {
      return;
    }

    await service.from("admin_alerts").upsert(
      {
        idempotency_key: params.idempotencyKey,
        alert_type: params.alertType,
        severity: params.severity,
        title: params.title,
        message: params.message,
        entity_type: params.entityType ?? null,
        entity_id: params.entityId ?? null,
        action_href: params.actionHref ?? null,
      },
      { onConflict: "idempotency_key", ignoreDuplicates: true }
    );
  } catch {
    // Never crash order/inventory mutations on alert write error
  }
}

function buildOrderVariables(
  order: ServiceOrderSnapshot,
  statusNote?: string | null
) {
  const isPickup = order.fulfillment_type === "store_pickup";
  const delRel = Array.isArray(order.order_deliveries)
    ? order.order_deliveries[0]
    : order.order_deliveries;

  const siteUrl = getPublicSiteUrl();
  const trackingUrl =
    order.user_id === null
      ? `${siteUrl}/track-order?order=${encodeURIComponent(order.order_number)}`
      : `${siteUrl}/account/orders/${encodeURIComponent(order.order_number)}`;

  const itemsSummary =
    order.order_items
      .slice(0, 2)
      .map((i) => `${i.product_title_snapshot} (×${i.quantity})`)
      .join(", ") +
    (order.order_items.length > 2
      ? ` +${order.order_items.length - 2} more`
      : "");

  const deliveryParts: string[] = [];
  if (isPickup) {
    deliveryParts.push("Free Showroom Pickup — Gonal Showroom, Sakoli");
  } else {
    if (order.delivery_zone_name) {
      deliveryParts.push(`Delivery Area: ${order.delivery_zone_name}`);
    }
    if (delRel?.assigned_to_name) {
      deliveryParts.push(`Assigned: ${delRel.assigned_to_name}`);
    }
    if (delRel?.tracking_reference) {
      deliveryParts.push(`Ref: ${delRel.tracking_reference}`);
    }
    if (delRel?.scheduled_date) {
      deliveryParts.push(
        `Scheduled: ${delRel.scheduled_date}${delRel.scheduled_slot ? ` (${delRel.scheduled_slot})` : ""}`
      );
    }
  }
  const deliveryInfo =
    deliveryParts.join(" · ") ||
    (isPickup
      ? "Collect at Gonal Showroom, Sakoli"
      : "Home delivery coordinated by Gonal Showroom, Sakoli");

  const statusLabel =
    ORDER_STATUS_META[order.order_status]?.label ?? order.order_status;

  return {
    customer_name: order.customer_name,
    order_number: order.order_number,
    items_summary: itemsSummary || "Home Appliance",
    total_amount: formatINR(Number(order.total_amount)),
    status_label: statusLabel,
    delivery_info: deliveryInfo,
    status_note: statusNote?.trim() ? `Reason: ${statusNote.trim()}.` : "",
    tracking_url: trackingUrl,
    fulfillment_label: isPickup
      ? "Free Showroom Pickup (Sakoli)"
      : `Home Delivery${order.delivery_zone_name ? ` (${order.delivery_zone_name})` : ""}`,
  };
}

/**
 * Core idempotent customer notification dispatcher for all 8 order/pickup events.
 * Safe to invoke inside `after()` or synchronously; duplicates are blocked via
 * unique `notification_logs.idempotency_key`.
 */
export async function dispatchCustomerOrderNotification(params: {
  orderId: string;
  eventKey: CustomerNotificationEventKey;
  statusNote?: string | null;
}): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const service = createSupabaseServiceClient();

    const [settings, ruleRes, templateRes, orderRes, branding] =
      await Promise.all([
        loadNotificationSettings(),
        service
          .from("notification_event_rules")
          .select("whatsapp_enabled, email_enabled")
          .eq("event_key", params.eventKey)
          .maybeSingle(),
        service
          .from("notification_templates")
          .select("*")
          .eq("event_key", params.eventKey)
          .maybeSingle(),
        service
          .from("orders")
          .select(
            `id, order_number, user_id, customer_name, customer_phone, customer_email,
             subtotal, delivery_fee, total_amount, order_status, fulfillment_type,
             delivery_zone_name, shipping_address_snapshot, whatsapp_opt_in, email_opt_in,
             order_items(product_title_snapshot, quantity, line_total),
             order_deliveries(delivery_status, assigned_to_name, tracking_reference, scheduled_date, scheduled_slot)`
          )
          .eq("id", params.orderId)
          .maybeSingle(),
        loadStoreBrandingForNotification(),
      ]);

    const order = orderRes.data as ServiceOrderSnapshot | null;
    if (!order || !templateRes.data) return;

    const rule = ruleRes.data ?? {
      whatsapp_enabled: true,
      email_enabled: true,
    };

    const template: NotificationTemplateRecord = {
      eventKey: params.eventKey,
      emailSubject: templateRes.data.email_subject,
      emailHeading: templateRes.data.email_heading,
      emailBodyIntro: templateRes.data.email_body_intro,
      emailFooterNote: templateRes.data.email_footer_note,
      waTemplateName: templateRes.data.wa_template_name,
      waLanguageCode: templateRes.data.wa_language_code,
      waApprovalStatus: templateRes.data.wa_approval_status,
      waPreviewBody: templateRes.data.wa_preview_body,
    };

    const vars = buildOrderVariables(order, params.statusNote);

    // -----------------------------------------------------------------------
    // Channel 1: WhatsApp (Primary)
    // -----------------------------------------------------------------------
    if (rule.whatsapp_enabled) {
      const waE164 = normalizeIndianPhoneToE164(order.customer_phone);
      if (waE164) {
        const idempotencyKey = `ord:${order.id}:${params.eventKey}:whatsapp`;
        const { data: existingLog } = await service
          .from("notification_logs")
          .select("id, status")
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();

        if (!existingLog) {
          const contactHash = hashNotificationContact("whatsapp", waE164);
          const recipientMasked = maskIndianPhone(waE164);
          const globallyOptedOut = await isContactOptedOut(
            "whatsapp",
            contactHash
          );
          const orderOptedIn = order.whatsapp_opt_in !== false;

          const activeProvider =
            settings.whatsappMode === "live"
              ? settings.whatsappProvider
              : "sandbox";

          const waVars = [
            vars.customer_name,
            vars.order_number,
            vars.items_summary,
            vars.total_amount,
            vars.status_label,
            vars.tracking_url,
          ];

          const waRenderedSummary = `${template.waTemplateName} · ${vars.order_number} (${vars.status_label})`;

          if (!orderOptedIn || globallyOptedOut) {
            await service.from("notification_logs").insert({
              idempotency_key: idempotencyKey,
              event_key: params.eventKey,
              audience: "customer",
              channel: "whatsapp",
              provider: activeProvider,
              order_id: order.id,
              order_number: order.order_number,
              recipient_masked: recipientMasked,
              recipient_hash: contactHash,
              template_key: template.waTemplateName,
              rendered_summary: waRenderedSummary,
              context_snapshot: { statusNote: params.statusNote ?? null },
              status: "skipped_opt_out",
              provider_status: globallyOptedOut
                ? "global_opt_out"
                : "order_opt_out",
              attempt_count: 0,
            });
          } else {
            const simulateFailure = await consumeSimulateFailureFlag();
            const adapter = getWhatsAppAdapter(activeProvider);
            const result = await adapter.sendTemplate({
              toE164: waE164,
              templateName: template.waTemplateName,
              languageCode: template.waLanguageCode,
              approvalStatus: template.waApprovalStatus,
              bodyVariables: waVars,
              renderedPreview: waRenderedSummary,
              simulateFailure,
            });

            const status = result.ok
              ? result.simulated
                ? "simulated"
                : "sent"
              : "failed";

            const { data: insertedLog } = await service
              .from("notification_logs")
              .insert({
                idempotency_key: idempotencyKey,
                event_key: params.eventKey,
                audience: "customer",
                channel: "whatsapp",
                provider: adapter.id,
                order_id: order.id,
                order_number: order.order_number,
                recipient_masked: recipientMasked,
                recipient_hash: contactHash,
                template_key: template.waTemplateName,
                rendered_summary: waRenderedSummary,
                context_snapshot: { statusNote: params.statusNote ?? null },
                status,
                provider_message_id: result.providerMessageId ?? null,
                provider_status: result.providerStatus ?? null,
                error_message: result.error ?? null,
                attempt_count: 1,
                last_attempt_at: new Date().toISOString(),
              })
              .select("id")
              .maybeSingle();

            if (!result.ok && insertedLog?.id) {
              await logSystemError({
                severity: "warn",
                source: "notifications",
                route: "notifications.whatsapp",
                message: result.error ?? "WhatsApp notification failed.",
                context: { orderNumber: order.order_number, logId: insertedLog.id },
              });
              await emitAdminAlert({
                alertType: "admin.notification_failed",
                idempotencyKey: `adm:notif_fail:${insertedLog.id}`,
                severity: "warning",
                title: `WhatsApp notification failed (${order.order_number})`,
                message:
                  result.error ??
                  "Customer WhatsApp update failed. Retry safely in Notifications.",
                entityType: "notification_log",
                entityId: insertedLog.id,
                actionHref: "/admin/notifications?tab=logs&status=failed",
              });
            }
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // Channel 2: Email (Secondary — sent when customer/guest supplied email)
    // -----------------------------------------------------------------------
    if (rule.email_enabled && order.customer_email?.trim()) {
      const cleanEmail = order.customer_email.trim().toLowerCase();
      const idempotencyKey = `ord:${order.id}:${params.eventKey}:email`;
      const { data: existingLog } = await service
        .from("notification_logs")
        .select("id, status")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();

      if (!existingLog) {
        const contactHash = hashNotificationContact("email", cleanEmail);
        const recipientMasked = maskEmailAddress(cleanEmail);
        const globallyOptedOut = await isContactOptedOut("email", contactHash);
        const orderOptedIn = order.email_opt_in !== false;

        const activeProvider =
          settings.emailMode === "live" ? settings.emailProvider : "sandbox";

        const renderedSubject = renderTemplatePlaceholders(
          template.emailSubject,
          vars
        );
        const renderedHeading = renderTemplatePlaceholders(
          template.emailHeading,
          vars
        );
        const renderedIntro = renderTemplatePlaceholders(
          template.emailBodyIntro,
          vars
        );

        if (!orderOptedIn || globallyOptedOut) {
          await service.from("notification_logs").insert({
            idempotency_key: idempotencyKey,
            event_key: params.eventKey,
            audience: "customer",
            channel: "email",
            provider: activeProvider,
            order_id: order.id,
            order_number: order.order_number,
            recipient_masked: recipientMasked,
            recipient_hash: contactHash,
            template_key: params.eventKey,
            rendered_summary: renderedSubject,
            context_snapshot: { statusNote: params.statusNote ?? null },
            status: "skipped_opt_out",
            provider_status: globallyOptedOut
              ? "global_opt_out"
              : "order_opt_out",
            attempt_count: 0,
          });
        } else {
          const emailPayload = buildOrderTransactionalEmail({
            storeName: branding.storeName,
            storeAddress:
              branding.storeAddress ??
              "Gonal Showroom, Sakoli (near Bhandara), Maharashtra",
            storePhone: branding.contactPhone,
            subject: renderedSubject,
            heading: renderedHeading,
            bodyIntro: renderedIntro,
            footerNote: template.emailFooterNote,
            orderNumber: order.order_number,
            statusLabel: vars.status_label,
            fulfillmentLabel: vars.fulfillment_label,
            deliverySummary: vars.delivery_info,
            subtotal: Number(order.subtotal),
            deliveryFee: Number(order.delivery_fee),
            totalAmount: Number(order.total_amount),
            items: order.order_items.map((i) => ({
              title: i.product_title_snapshot,
              quantity: i.quantity,
              lineTotal: Number(i.line_total),
            })),
            trackingUrl: vars.tracking_url,
          });

          const adapter = getEmailAdapter(activeProvider);
          const result = await adapter.sendEmail({
            to: cleanEmail,
            subject: emailPayload.subject,
            html: emailPayload.html,
            text: emailPayload.text,
          });

          const status = result.ok
            ? result.simulated
              ? "simulated"
              : "sent"
            : "failed";

          const { data: insertedLog } = await service
            .from("notification_logs")
            .insert({
              idempotency_key: idempotencyKey,
              event_key: params.eventKey,
              audience: "customer",
              channel: "email",
              provider: adapter.id,
              order_id: order.id,
              order_number: order.order_number,
              recipient_masked: recipientMasked,
              recipient_hash: contactHash,
              template_key: params.eventKey,
              rendered_summary: renderedSubject,
              context_snapshot: { statusNote: params.statusNote ?? null },
              status,
              provider_message_id: result.providerMessageId ?? null,
              provider_status: result.providerStatus ?? null,
              error_message: result.error ?? null,
              attempt_count: 1,
              last_attempt_at: new Date().toISOString(),
            })
            .select("id")
            .maybeSingle();

          if (!result.ok && insertedLog?.id) {
            await emitAdminAlert({
              alertType: "admin.notification_failed",
              idempotencyKey: `adm:notif_fail:${insertedLog.id}`,
              severity: "warning",
              title: `Email notification failed (${order.order_number})`,
              message:
                result.error ??
                "Customer email update failed. Retry safely in Notifications.",
              entityType: "notification_log",
              entityId: insertedLog.id,
              actionHref: "/admin/notifications?tab=logs&status=failed",
            });
          }
        }
      }
    }
  } catch {
    // Non-blocking safety: notification failure must never break order/admin flows
  }
}

/**
 * Safely retries a FAILED notification log row IN PLACE (never duplicates
 * already sent/delivered rows; re-checks opt-out status before resending).
 */
export async function retryFailedNotificationLog(
  logId: string
): Promise<{ ok: boolean; message: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase not configured." };
  }

  const service = createSupabaseServiceClient();
  const [settings, { data: logRow }] = await Promise.all([
    loadNotificationSettings(),
    service
      .from("notification_logs")
      .select("*")
      .eq("id", logId)
      .maybeSingle(),
  ]);

  if (!logRow) {
    return { ok: false, message: "Notification log record not found." };
  }

  if (logRow.status !== "failed") {
    return {
      ok: false,
      message: `Cannot retry a message with status "${logRow.status}". Duplicates are prevented.`,
    };
  }

  if (Number(logRow.attempt_count ?? 0) >= settings.maxRetryAttempts) {
    return {
      ok: false,
      message: `Maximum retry attempts (${settings.maxRetryAttempts}) reached for this notification.`,
    };
  }

  if (!logRow.order_id) {
    return {
      ok: false,
      message: "Original order reference is no longer available for retry.",
    };
  }

  const [{ data: orderData }, { data: templateRow }, branding] =
    await Promise.all([
      service
        .from("orders")
        .select(
          `id, order_number, user_id, customer_name, customer_phone, customer_email,
           subtotal, delivery_fee, total_amount, order_status, fulfillment_type,
           delivery_zone_name, shipping_address_snapshot, whatsapp_opt_in, email_opt_in,
           order_items(product_title_snapshot, quantity, line_total),
           order_deliveries(delivery_status, assigned_to_name, tracking_reference, scheduled_date, scheduled_slot)`
        )
        .eq("id", logRow.order_id)
        .maybeSingle(),
      service
        .from("notification_templates")
        .select("*")
        .eq("event_key", logRow.event_key)
        .maybeSingle(),
      loadStoreBrandingForNotification(),
    ]);

  const order = orderData as ServiceOrderSnapshot | null;
  if (!order || !templateRow) {
    return { ok: false, message: "Order or template no longer exists." };
  }

  const statusNote =
    typeof (logRow.context_snapshot as Record<string, unknown> | null)
      ?.statusNote === "string"
      ? String(
          (logRow.context_snapshot as Record<string, unknown>).statusNote
        )
      : null;
  const vars = buildOrderVariables(order, statusNote);
  const nextAttempts = Number(logRow.attempt_count ?? 0) + 1;

  if (logRow.channel === "whatsapp") {
    const waE164 = normalizeIndianPhoneToE164(order.customer_phone);
    if (!waE164) {
      return { ok: false, message: "Order phone number is invalid for WhatsApp." };
    }
    const contactHash = hashNotificationContact("whatsapp", waE164);
    if (
      order.whatsapp_opt_in === false ||
      (await isContactOptedOut("whatsapp", contactHash))
    ) {
      await service
        .from("notification_logs")
        .update({
          status: "skipped_opt_out",
          error_message: "Skipped on retry: customer opted out.",
          last_attempt_at: new Date().toISOString(),
        })
        .eq("id", logId);
      return {
        ok: true,
        message: "Customer opted out — marked skipped without sending.",
      };
    }

    const activeProvider =
      settings.whatsappMode === "live" ? settings.whatsappProvider : "sandbox";
    const adapter = getWhatsAppAdapter(activeProvider);
    const result = await adapter.sendTemplate({
      toE164: waE164,
      templateName: templateRow.wa_template_name,
      languageCode: templateRow.wa_language_code,
      approvalStatus: templateRow.wa_approval_status,
      bodyVariables: [
        vars.customer_name,
        vars.order_number,
        vars.items_summary,
        vars.total_amount,
        vars.status_label,
        vars.tracking_url,
      ],
      renderedPreview: `${templateRow.wa_template_name} · ${vars.order_number}`,
    });

    await service
      .from("notification_logs")
      .update({
        provider: adapter.id,
        status: result.ok
          ? result.simulated
            ? "simulated"
            : "sent"
          : "failed",
        provider_message_id: result.providerMessageId ?? null,
        provider_status: result.providerStatus ?? null,
        error_message: result.error ?? null,
        attempt_count: nextAttempts,
        last_attempt_at: new Date().toISOString(),
      })
      .eq("id", logId);

    return result.ok
      ? {
          ok: true,
          message: result.simulated
            ? `Retry succeeded in Sandbox Mode (Attempt #${nextAttempts}).`
            : `WhatsApp message resent successfully (Attempt #${nextAttempts}).`,
        }
      : { ok: false, message: result.error ?? "Retry failed." };
  }

  // Email retry
  const cleanEmail = order.customer_email?.trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, message: "No email address on this order." };
  }
  const contactHash = hashNotificationContact("email", cleanEmail);
  if (
    order.email_opt_in === false ||
    (await isContactOptedOut("email", contactHash))
  ) {
    await service
      .from("notification_logs")
      .update({
        status: "skipped_opt_out",
        error_message: "Skipped on retry: customer opted out.",
        last_attempt_at: new Date().toISOString(),
      })
      .eq("id", logId);
    return {
      ok: true,
      message: "Customer opted out — marked skipped without sending.",
    };
  }

  const emailPayload = buildOrderTransactionalEmail({
    storeName: branding.storeName,
    storeAddress:
      branding.storeAddress ??
      "Gonal Showroom, Sakoli (near Bhandara), Maharashtra",
    storePhone: branding.contactPhone,
    subject: renderTemplatePlaceholders(templateRow.email_subject, vars),
    heading: renderTemplatePlaceholders(templateRow.email_heading, vars),
    bodyIntro: renderTemplatePlaceholders(templateRow.email_body_intro, vars),
    footerNote: templateRow.email_footer_note,
    orderNumber: order.order_number,
    statusLabel: vars.status_label,
    fulfillmentLabel: vars.fulfillment_label,
    deliverySummary: vars.delivery_info,
    subtotal: Number(order.subtotal),
    deliveryFee: Number(order.delivery_fee),
    totalAmount: Number(order.total_amount),
    items: order.order_items.map((i) => ({
      title: i.product_title_snapshot,
      quantity: i.quantity,
      lineTotal: Number(i.line_total),
    })),
    trackingUrl: vars.tracking_url,
  });

  const activeProvider =
    settings.emailMode === "live" ? settings.emailProvider : "sandbox";
  const adapter = getEmailAdapter(activeProvider);
  const result = await adapter.sendEmail({
    to: cleanEmail,
    subject: emailPayload.subject,
    html: emailPayload.html,
    text: emailPayload.text,
  });

  await service
    .from("notification_logs")
    .update({
      provider: adapter.id,
      status: result.ok ? (result.simulated ? "simulated" : "sent") : "failed",
      provider_message_id: result.providerMessageId ?? null,
      provider_status: result.providerStatus ?? null,
      error_message: result.error ?? null,
      attempt_count: nextAttempts,
      last_attempt_at: new Date().toISOString(),
    })
    .eq("id", logId);

  return result.ok
    ? {
        ok: true,
        message: result.simulated
          ? `Email retry succeeded in Sandbox Mode (Attempt #${nextAttempts}).`
          : `Email resent successfully (Attempt #${nextAttempts}).`,
      }
    : { ok: false, message: result.error ?? "Email retry failed." };
}

/**
 * Checks affected product IDs after any online order, in-store sale, or stock
 * adjustment and emits daily-deduplicated Low-Stock or Out-of-Stock Admin Alerts.
 */
export async function checkAndEmitInventoryAlerts(
  productIds: readonly string[]
): Promise<void> {
  if (!isSupabaseConfigured() || productIds.length === 0) return;

  try {
    const service = createSupabaseServiceClient();
    const { data: rows } = await service
      .from("products")
      .select("id, name, sku, inventory(stock_qty, low_stock_threshold)")
      .in("id", [...new Set(productIds)]);

    const todayKey = new Date().toISOString().slice(0, 10);

    for (const row of rows ?? []) {
      const invRel = Array.isArray(row.inventory)
        ? row.inventory[0]
        : row.inventory;
      const qty = Number(invRel?.stock_qty ?? 0);
      const threshold = Number(invRel?.low_stock_threshold ?? 3);

      if (qty <= 0) {
        await emitAdminAlert({
          alertType: "admin.out_of_stock",
          idempotencyKey: `adm:oos:${row.id}:${todayKey}`,
          severity: "critical",
          title: `Out of Stock: ${row.name}`,
          message: `SKU ${row.sku} now has 0 units available online. Restock in Inventory if more units are on the Sakoli floor.`,
          entityType: "product",
          entityId: row.id,
          actionHref: "/admin/inventory?filter=out",
        });
      } else if (qty <= threshold) {
        await emitAdminAlert({
          alertType: "admin.low_stock",
          idempotencyKey: `adm:low_stock:${row.id}:${todayKey}`,
          severity: "warning",
          title: `Low Stock (${qty} left): ${row.name}`,
          message: `SKU ${row.sku} dropped to ${qty} unit(s) (threshold: ≤ ${threshold}).`,
          entityType: "product",
          entityId: row.id,
          actionHref: "/admin/inventory?filter=low",
        });
      }
    }
  } catch {
    // Never disrupt inventory mutations
  }
}

/**
 * Maps an Order Status transition to the corresponding customer notification event.
 */
export function mapOrderStatusToCustomerEvent(
  status: OrderStatus,
  fulfillmentType: "delivery" | "store_pickup"
): CustomerNotificationEventKey | null {
  switch (status) {
    case "confirmed":
      return "customer.order_confirmed";
    case "dispatched":
      return fulfillmentType === "store_pickup"
        ? null
        : "customer.order_dispatched";
    case "out_for_delivery":
      return fulfillmentType === "store_pickup"
        ? null
        : "customer.order_out_for_delivery";
    case "delivered":
      return fulfillmentType === "store_pickup"
        ? "customer.pickup_collected"
        : "customer.order_delivered";
    case "cancelled":
      return "customer.order_cancelled";
    default:
      return null;
  }
}

/**
 * Maps an Order Delivery / Pickup status update to the corresponding customer event.
 */
export function mapDeliveryStatusToCustomerEvent(
  deliveryStatus: string
): CustomerNotificationEventKey | null {
  switch (deliveryStatus) {
    case "dispatched":
      return "customer.order_dispatched";
    case "out_for_delivery":
      return "customer.order_out_for_delivery";
    case "delivered":
      return "customer.order_delivered";
    case "ready_for_pickup":
      return "customer.pickup_ready";
    case "picked_up":
      return "customer.pickup_collected";
    default:
      return null;
  }
}
