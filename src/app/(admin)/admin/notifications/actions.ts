"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { metaCloudWhatsAppAdapter } from "@/lib/notifications/adapters/whatsapp";
import { resendEmailAdapter } from "@/lib/notifications/adapters/email";
import { retryFailedNotificationLog } from "@/lib/notifications/service";

export interface NotificationActionResult {
  ok: boolean;
  message: string;
}

const settingsSchema = z.object({
  whatsappMode: z.enum(["sandbox", "live"]),
  emailMode: z.enum(["sandbox", "live"]),
  whatsappProvider: z.enum(["sandbox", "meta_cloud"]),
  emailProvider: z.enum(["sandbox", "resend"]),
  adminAlertWhatsapp: z.string().trim().max(24).optional(),
  adminAlertEmail: z
    .string()
    .trim()
    .max(120)
    .optional()
    .refine(
      (v) => !v || z.string().email().safeParse(v).success,
      "Enter a valid admin alert email address."
    ),
  maxRetryAttempts: z.coerce.number().int().min(1).max(10),
  simulateFailureNext: z.boolean(),
});

const eventRuleSchema = z.object({
  eventKey: z.string().trim().min(3).max(80),
  whatsappEnabled: z.boolean(),
  emailEnabled: z.boolean(),
  inAppEnabled: z.boolean(),
});

const templateSchema = z.object({
  eventKey: z.string().trim().min(3).max(80),
  emailSubject: z.string().trim().min(3, "Email subject is required.").max(200),
  emailHeading: z.string().trim().min(3, "Email heading is required.").max(200),
  emailBodyIntro: z
    .string()
    .trim()
    .min(5, "Email body text is required.")
    .max(1500),
  emailFooterNote: z.string().trim().max(400),
  waTemplateName: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(
      /^[a-z0-9_]+$/,
      "WhatsApp template name must use lowercase letters, numbers, and underscores only."
    ),
  waLanguageCode: z.string().trim().min(2).max(12),
  waApprovalStatus: z.enum(["draft", "pending_meta_approval", "approved"]),
  waPreviewBody: z.string().trim().min(5).max(1500),
});

function revalidateNotificationPaths() {
  revalidatePath("/admin", "layout");
  revalidatePath("/admin");
  revalidatePath("/admin/notifications");
}

export async function saveNotificationSettingsAction(
  formData: FormData
): Promise<NotificationActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);

    const parsed = settingsSchema.safeParse({
      whatsappMode: formData.get("whatsappMode") ?? "sandbox",
      emailMode: formData.get("emailMode") ?? "sandbox",
      whatsappProvider: formData.get("whatsappProvider") ?? "sandbox",
      emailProvider: formData.get("emailProvider") ?? "sandbox",
      adminAlertWhatsapp: formData.get("adminAlertWhatsapp")?.toString() ?? "",
      adminAlertEmail: formData.get("adminAlertEmail")?.toString() ?? "",
      maxRetryAttempts: formData.get("maxRetryAttempts") ?? 3,
      simulateFailureNext: formData.get("simulateFailureNext") === "true",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Check notification settings.",
      };
    }

    // Hard Cost/Safety Guard: never switch to Live mode without server credentials configured
    if (
      parsed.data.whatsappMode === "live" &&
      !metaCloudWhatsAppAdapter.isConfigured()
    ) {
      return {
        ok: false,
        message:
          "Cannot activate Live WhatsApp mode: Meta Cloud API server credentials (META_WA_PHONE_NUMBER_ID, META_WA_ACCESS_TOKEN) are not configured yet.",
      };
    }

    if (
      parsed.data.emailMode === "live" &&
      !resendEmailAdapter.isConfigured()
    ) {
      return {
        ok: false,
        message:
          "Cannot activate Live Email mode: Resend server credentials (RESEND_API_KEY, EMAIL_FROM_ADDRESS) are not configured yet.",
      };
    }

    const service = createSupabaseServiceClient();
    const { error } = await service
      .from("notification_settings")
      .update({
        whatsapp_mode: parsed.data.whatsappMode,
        email_mode: parsed.data.emailMode,
        whatsapp_provider:
          parsed.data.whatsappMode === "live"
            ? "meta_cloud"
            : parsed.data.whatsappProvider,
        email_provider:
          parsed.data.emailMode === "live"
            ? "resend"
            : parsed.data.emailProvider,
        admin_alert_whatsapp: parsed.data.adminAlertWhatsapp || null,
        admin_alert_email: parsed.data.adminAlertEmail || null,
        max_retry_attempts: parsed.data.maxRetryAttempts,
        simulate_failure_next: parsed.data.simulateFailureNext,
      })
      .eq("id", 1);

    if (error) {
      return { ok: false, message: error.message };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "notifications.settings_updated",
      entityType: "notification_settings",
      entityId: "1",
      afterData: {
        whatsapp_mode: parsed.data.whatsappMode,
        email_mode: parsed.data.emailMode,
        max_retry_attempts: parsed.data.maxRetryAttempts,
        simulate_failure_next: parsed.data.simulateFailureNext,
      },
    });

    revalidateNotificationPaths();
    return {
      ok: true,
      message: parsed.data.simulateFailureNext
        ? "Settings saved. Next WhatsApp send will simulate a provider failure for testing."
        : "Notification settings saved.",
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Could not save settings.",
    };
  }
}

export async function toggleNotificationEventRuleAction(input: {
  eventKey: string;
  whatsappEnabled: boolean;
  emailEnabled: boolean;
  inAppEnabled: boolean;
}): Promise<NotificationActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const parsed = eventRuleSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: "Invalid event rule update." };
    }

    const service = createSupabaseServiceClient();
    const { error } = await service
      .from("notification_event_rules")
      .update({
        whatsapp_enabled: parsed.data.whatsappEnabled,
        email_enabled: parsed.data.emailEnabled,
        in_app_enabled: parsed.data.inAppEnabled,
      })
      .eq("event_key", parsed.data.eventKey);

    if (error) return { ok: false, message: error.message };

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "notifications.rule_updated",
      entityType: "notification_event_rule",
      entityId: parsed.data.eventKey,
      afterData: {
        whatsapp_enabled: parsed.data.whatsappEnabled,
        email_enabled: parsed.data.emailEnabled,
        in_app_enabled: parsed.data.inAppEnabled,
      },
    });

    revalidateNotificationPaths();
    return { ok: true, message: "Event rule updated." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not update rule.",
    };
  }
}

export async function saveNotificationTemplateAction(
  formData: FormData
): Promise<NotificationActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const parsed = templateSchema.safeParse({
      eventKey: formData.get("eventKey") ?? "",
      emailSubject: formData.get("emailSubject") ?? "",
      emailHeading: formData.get("emailHeading") ?? "",
      emailBodyIntro: formData.get("emailBodyIntro") ?? "",
      emailFooterNote: formData.get("emailFooterNote") ?? "",
      waTemplateName: formData.get("waTemplateName") ?? "",
      waLanguageCode: formData.get("waLanguageCode") ?? "en",
      waApprovalStatus: formData.get("waApprovalStatus") ?? "draft",
      waPreviewBody: formData.get("waPreviewBody") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "Check template fields.",
      };
    }

    const service = createSupabaseServiceClient();
    // Safeguard: if WhatsApp template name or preview copy changes, never silently keep "approved"
    const { data: existing } = await service
      .from("notification_templates")
      .select("wa_template_name, wa_preview_body, wa_approval_status")
      .eq("event_key", parsed.data.eventKey)
      .maybeSingle();

    const waCopyChanged =
      existing &&
      (existing.wa_template_name !== parsed.data.waTemplateName ||
        existing.wa_preview_body !== parsed.data.waPreviewBody);

    let effectiveApprovalStatus = parsed.data.waApprovalStatus;
    if (
      waCopyChanged &&
      effectiveApprovalStatus === "approved" &&
      existing?.wa_approval_status === "approved"
    ) {
      effectiveApprovalStatus = "pending_meta_approval";
    }

    // In Sandbox-only environments (Meta not configured), prevent marking Meta-approved prematurely
    if (
      effectiveApprovalStatus === "approved" &&
      !metaCloudWhatsAppAdapter.isConfigured()
    ) {
      return {
        ok: false,
        message:
          "Cannot mark WhatsApp template as Meta Approved until Meta Cloud API is connected and the template is approved in Meta Business Manager.",
      };
    }

    const { error } = await service
      .from("notification_templates")
      .update({
        email_subject: parsed.data.emailSubject,
        email_heading: parsed.data.emailHeading,
        email_body_intro: parsed.data.emailBodyIntro,
        email_footer_note: parsed.data.emailFooterNote,
        wa_template_name: parsed.data.waTemplateName,
        wa_language_code: parsed.data.waLanguageCode,
        wa_approval_status: effectiveApprovalStatus,
        wa_preview_body: parsed.data.waPreviewBody,
      })
      .eq("event_key", parsed.data.eventKey);

    if (error) return { ok: false, message: error.message };

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "notifications.template_updated",
      entityType: "notification_template",
      entityId: parsed.data.eventKey,
      afterData: {
        wa_template_name: parsed.data.waTemplateName,
        wa_approval_status: effectiveApprovalStatus,
      },
    });

    revalidateNotificationPaths();
    return {
      ok: true,
      message:
        effectiveApprovalStatus !== parsed.data.waApprovalStatus
          ? "Template saved and WhatsApp approval reset to Pending Meta Review because WhatsApp wording changed."
          : "Notification template saved.",
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Could not save template.",
    };
  }
}

export async function retryNotificationLogAction(
  logId: string
): Promise<NotificationActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    if (!z.string().uuid().safeParse(logId).success) {
      return { ok: false, message: "Invalid log ID." };
    }

    const res = await retryFailedNotificationLog(logId);

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "notifications.log_retried",
      entityType: "notification_log",
      entityId: logId,
      afterData: { ok: res.ok, message: res.message },
    });

    revalidateNotificationPaths();
    return res;
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Retry could not be completed.",
    };
  }
}

export async function markAdminAlertReadAction(
  alertId: string
): Promise<NotificationActionResult> {
  try {
    await assertAdminActionRole(["owner", "manager", "staff"]);
    if (!z.string().uuid().safeParse(alertId).success) {
      return { ok: false, message: "Invalid alert ID." };
    }

    const service = createSupabaseServiceClient();
    const { error } = await service
      .from("admin_alerts")
      .update({ is_read: true })
      .eq("id", alertId);

    if (error) return { ok: false, message: error.message };
    revalidateNotificationPaths();
    return { ok: true, message: "Alert marked as read." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not update alert.",
    };
  }
}

export async function markAllAdminAlertsReadAction(): Promise<NotificationActionResult> {
  try {
    await assertAdminActionRole(["owner", "manager", "staff"]);
    const service = createSupabaseServiceClient();
    const { error } = await service
      .from("admin_alerts")
      .update({ is_read: true })
      .eq("is_read", false);

    if (error) return { ok: false, message: error.message };
    revalidateNotificationPaths();
    return { ok: true, message: "All alerts marked as read." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not update alerts.",
    };
  }
}

export async function removeNotificationOptOutAction(
  optOutId: string
): Promise<NotificationActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    if (!z.string().uuid().safeParse(optOutId).success) {
      return { ok: false, message: "Invalid opt-out ID." };
    }

    const service = createSupabaseServiceClient();
    const { error } = await service
      .from("notification_opt_outs")
      .delete()
      .eq("id", optOutId);

    if (error) return { ok: false, message: error.message };

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "notifications.opt_out_removed",
      entityType: "notification_opt_out",
      entityId: optOutId,
    });

    revalidateNotificationPaths();
    return { ok: true, message: "Opt-out removed. Customer can receive updates again." };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Could not remove opt-out.",
    };
  }
}
