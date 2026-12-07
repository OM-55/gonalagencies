import "server-only";

import crypto from "node:crypto";
import type {
  WhatsAppApprovalStatus,
  WhatsAppProviderId,
} from "../types";

export interface WhatsAppTemplateSendInput {
  toE164: string; // e.g. "919876543210"
  templateName: string;
  languageCode: string;
  approvalStatus: WhatsAppApprovalStatus;
  bodyVariables: string[];
  renderedPreview: string;
  simulateFailure?: boolean;
}

export interface WhatsAppSendResult {
  ok: boolean;
  simulated?: boolean;
  providerMessageId?: string;
  providerStatus?: string;
  error?: string;
}

export interface WhatsAppWebhookEvent {
  kind: "status_update" | "opt_out";
  providerMessageId?: string;
  status?: "sent" | "delivered" | "read" | "failed";
  errorMessage?: string;
  fromPhone?: string;
}

export interface WhatsAppAdapter {
  readonly id: WhatsAppProviderId;
  isConfigured(): boolean;
  sendTemplate(input: WhatsAppTemplateSendInput): Promise<WhatsAppSendResult>;
  verifyWebhookSignature(rawBody: string, headers: Headers): boolean;
  parseWebhookEvents(rawBody: string): WhatsAppWebhookEvent[];
}

/**
 * Built-in Zero-Cost Sandbox Adapter.
 * Simulates WhatsApp Cloud API delivery safely without sending any external
 * messages or incurring charges.
 */
export const sandboxWhatsAppAdapter: WhatsAppAdapter = {
  id: "sandbox",
  isConfigured() {
    return true;
  },
  async sendTemplate(input) {
    if (input.simulateFailure) {
      return {
        ok: false,
        providerStatus: "sandbox_simulated_error",
        error: "Simulated WhatsApp provider error (test failure mode).",
      };
    }
    const id = `sim-wa-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    return {
      ok: true,
      simulated: true,
      providerMessageId: id,
      providerStatus: "simulated_sent",
    };
  },
  verifyWebhookSignature(rawBody, headers) {
    const secret = process.env.NOTIFICATION_SANDBOX_WEBHOOK_SECRET?.trim();
    if (!secret) return false;
    const provided = headers.get("x-sandbox-signature")?.trim() ?? "";
    const expected = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },
  parseWebhookEvents() {
    return [];
  },
};

/**
 * Official Meta WhatsApp Cloud API Adapter (Graph API v21.0).
 * Activates ONLY when Owner configures Meta credentials and enables Live mode.
 * Strictly enforces Meta template approval (`approvalStatus === 'approved'`).
 */
export const metaCloudWhatsAppAdapter: WhatsAppAdapter = {
  id: "meta_cloud",
  isConfigured() {
    return Boolean(
      process.env.META_WA_PHONE_NUMBER_ID?.trim() &&
        process.env.META_WA_ACCESS_TOKEN?.trim()
    );
  },
  async sendTemplate(input) {
    if (input.simulateFailure) {
      return {
        ok: false,
        providerStatus: "simulated_error",
        error: "Simulated provider failure triggered for testing.",
      };
    }

    // Never allow template edits to bypass Meta's WhatsApp template approval
    if (input.approvalStatus !== "approved") {
      return {
        ok: false,
        providerStatus: "template_not_approved",
        error: `WhatsApp template "${input.templateName}" is "${input.approvalStatus}". Meta requires an approved Utility template before sending live messages.`,
      };
    }

    const phoneNumberId = process.env.META_WA_PHONE_NUMBER_ID?.trim();
    const accessToken = process.env.META_WA_ACCESS_TOKEN?.trim();
    if (!phoneNumberId || !accessToken) {
      return {
        ok: false,
        providerStatus: "not_configured",
        error:
          "Meta WhatsApp Cloud API credentials are not configured in server environment variables.",
      };
    }

    const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;
    const body = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: input.toE164,
      type: "template",
      template: {
        name: input.templateName,
        language: { code: input.languageCode || "en" },
        components:
          input.bodyVariables.length > 0
            ? [
                {
                  type: "body",
                  parameters: input.bodyVariables.map((val) => ({
                    type: "text",
                    text: val.slice(0, 1024),
                  })),
                },
              ]
            : undefined,
      },
    };

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const json = (await res.json().catch(() => null)) as {
        messages?: { id?: string }[];
        error?: { message?: string; code?: number };
      } | null;

      if (!res.ok) {
        return {
          ok: false,
          providerStatus: `http_${res.status}`,
          error:
            json?.error?.message ??
            `Meta WhatsApp API returned HTTP ${res.status}.`,
        };
      }

      return {
        ok: true,
        providerMessageId: json?.messages?.[0]?.id,
        providerStatus: "accepted",
      };
    } catch (err) {
      return {
        ok: false,
        providerStatus: "network_error",
        error:
          err instanceof Error
            ? err.message
            : "Network error reaching Meta WhatsApp Cloud API.",
      };
    }
  },
  verifyWebhookSignature(rawBody, headers) {
    const appSecret = process.env.META_WA_APP_SECRET?.trim();
    if (!appSecret) return false;
    const signatureHeader = headers.get("x-hub-signature-256")?.trim() ?? "";
    if (!signatureHeader.startsWith("sha256=")) return false;

    const providedHex = signatureHeader.slice("sha256=".length);
    const expectedHex = crypto
      .createHmac("sha256", appSecret)
      .update(rawBody, "utf8")
      .digest("hex");

    const a = Buffer.from(providedHex, "utf8");
    const b = Buffer.from(expectedHex, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },
  parseWebhookEvents(rawBody) {
    const events: WhatsAppWebhookEvent[] = [];
    let parsed: {
      entry?: {
        changes?: {
          value?: {
            statuses?: {
              id?: string;
              status?: string;
              errors?: { title?: string; message?: string }[];
            }[];
            messages?: {
              from?: string;
              type?: string;
              text?: { body?: string };
            }[];
          };
        }[];
      }[];
    };

    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return events;
    }

    for (const entry of parsed.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const val = change.value;
        if (!val) continue;

        for (const st of val.statuses ?? []) {
          if (!st.id || !st.status) continue;
          if (
            st.status === "sent" ||
            st.status === "delivered" ||
            st.status === "read" ||
            st.status === "failed"
          ) {
            events.push({
              kind: "status_update",
              providerMessageId: st.id,
              status: st.status,
              errorMessage:
                st.errors?.[0]?.message || st.errors?.[0]?.title || undefined,
            });
          }
        }

        for (const msg of val.messages ?? []) {
          const text = msg.text?.body?.trim().toUpperCase() ?? "";
          if (
            msg.from &&
            (text === "STOP" ||
              text === "UNSUBSCRIBE" ||
              text === "OPT OUT" ||
              text === "OPTOUT")
          ) {
            events.push({
              kind: "opt_out",
              fromPhone: msg.from,
            });
          }
        }
      }
    }

    return events;
  },
};

export function getWhatsAppAdapter(provider: WhatsAppProviderId): WhatsAppAdapter {
  if (provider === "meta_cloud") return metaCloudWhatsAppAdapter;
  return sandboxWhatsAppAdapter;
}
