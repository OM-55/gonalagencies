import crypto from "node:crypto";

export type CustomerNotificationEventKey =
  | "customer.order_placed"
  | "customer.order_confirmed"
  | "customer.order_dispatched"
  | "customer.order_out_for_delivery"
  | "customer.order_delivered"
  | "customer.order_cancelled"
  | "customer.pickup_ready"
  | "customer.pickup_collected"
  | "customer.warranty_expiring";

export type AdminAlertEventKey =
  | "admin.new_order"
  | "admin.order_cancelled"
  | "admin.delivery_failed"
  | "admin.orders_awaiting_action"
  | "admin.low_stock"
  | "admin.out_of_stock"
  | "admin.notification_failed"
  | "admin.invoice_failed"
  | "admin.return_requested"
  | "admin.warranty_claim"
  | "admin.installation_requested"
  | "admin.new_ticket"
  | "admin.ticket_escalated";

export type NotificationEventKey =
  | CustomerNotificationEventKey
  | AdminAlertEventKey;

export type NotificationChannel = "whatsapp" | "email";
export type NotificationMode = "sandbox" | "live";
export type WhatsAppProviderId = "sandbox" | "meta_cloud";
export type EmailProviderId = "sandbox" | "resend";
export type WhatsAppApprovalStatus =
  | "draft"
  | "pending_meta_approval"
  | "approved";

export type NotificationLogStatus =
  | "pending"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "skipped_opt_out"
  | "simulated";

export interface NotificationSettingsRecord {
  whatsappMode: NotificationMode;
  emailMode: NotificationMode;
  whatsappProvider: WhatsAppProviderId;
  emailProvider: EmailProviderId;
  adminAlertWhatsapp: string | null;
  adminAlertEmail: string | null;
  maxRetryAttempts: number;
  simulateFailureNext: boolean;
  updatedAt?: string;
}

export interface NotificationEventRuleRecord {
  eventKey: NotificationEventKey;
  audience: "customer" | "admin";
  label: string;
  description: string;
  whatsappEnabled: boolean;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  sortOrder: number;
}

export interface NotificationTemplateRecord {
  eventKey: CustomerNotificationEventKey;
  emailSubject: string;
  emailHeading: string;
  emailBodyIntro: string;
  emailFooterNote: string;
  waTemplateName: string;
  waLanguageCode: string;
  waApprovalStatus: WhatsAppApprovalStatus;
  waPreviewBody: string;
  updatedAt?: string;
}

export interface NotificationLogRecord {
  id: string;
  idempotencyKey: string;
  eventKey: string;
  audience: "customer" | "admin";
  channel: NotificationChannel;
  provider: string;
  orderId: string | null;
  orderNumber: string | null;
  productId: string | null;
  recipientMasked: string;
  templateKey: string | null;
  renderedSummary: string | null;
  status: NotificationLogStatus;
  providerMessageId: string | null;
  providerStatus: string | null;
  errorMessage: string | null;
  attemptCount: number;
  lastAttemptAt: string;
  deliveredAt: string | null;
  createdAt: string;
}

export interface AdminAlertRecord {
  id: string;
  idempotencyKey: string | null;
  alertType: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  actionHref: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationOptOutRecord {
  id: string;
  channel: NotificationChannel;
  contactMasked: string;
  source: string;
  createdAt: string;
}

export function normalizeIndianPhoneToE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) {
    return `91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    return digits;
  }
  return null;
}

export function maskIndianPhone(raw: string | null | undefined): string {
  const e164 = normalizeIndianPhoneToE164(raw);
  if (!e164) return "+91******";
  return `+91******${e164.slice(-4)}`;
}

export function maskEmailAddress(raw: string | null | undefined): string {
  if (!raw || !raw.includes("@")) return "***";
  const [local, domain] = raw.trim().toLowerCase().split("@");
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}***@${domain}`;
}

export function hashNotificationContact(
  channel: NotificationChannel,
  rawContact: string
): string {
  const normalized =
    channel === "whatsapp"
      ? (normalizeIndianPhoneToE164(rawContact) ?? rawContact.replace(/\D/g, ""))
      : rawContact.trim().toLowerCase();
  return crypto
    .createHash("sha256")
    .update(`${channel}:${normalized}`)
    .digest("hex");
}

export function renderTemplatePlaceholders(
  template: string,
  variables: Record<string, string>
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    return variables[key] ?? "";
  });
}

export function getPublicSiteUrl(): string {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, "");
  }
  return "https://gonalagencies.vercel.app";
}
