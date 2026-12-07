import "server-only";

import crypto from "node:crypto";
import type { EmailProviderId } from "../types";

export interface EmailSendInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  simulateFailure?: boolean;
}

export interface EmailSendResult {
  ok: boolean;
  simulated?: boolean;
  providerMessageId?: string;
  providerStatus?: string;
  error?: string;
}

export interface EmailWebhookEvent {
  providerMessageId: string;
  status: "delivered" | "failed";
  errorMessage?: string;
}

export interface EmailAdapter {
  readonly id: EmailProviderId;
  isConfigured(): boolean;
  sendEmail(input: EmailSendInput): Promise<EmailSendResult>;
  verifyWebhookSignature(rawBody: string, headers: Headers): boolean;
  parseWebhookEvents(rawBody: string): EmailWebhookEvent[];
}

export const sandboxEmailAdapter: EmailAdapter = {
  id: "sandbox",
  isConfigured() {
    return true;
  },
  async sendEmail(input) {
    if (input.simulateFailure) {
      return {
        ok: false,
        providerStatus: "sandbox_simulated_error",
        error: "Simulated Email provider error (test failure mode).",
      };
    }
    const id = `sim-em-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    return {
      ok: true,
      simulated: true,
      providerMessageId: id,
      providerStatus: "simulated_sent",
    };
  },
  verifyWebhookSignature() {
    return false;
  },
  parseWebhookEvents() {
    return [];
  },
};

/**
 * Official Resend REST API Adapter.
 * Activates ONLY when Owner configures `RESEND_API_KEY` + `EMAIL_FROM_ADDRESS`
 * and enables Live Email mode.
 */
export const resendEmailAdapter: EmailAdapter = {
  id: "resend",
  isConfigured() {
    return Boolean(
      process.env.RESEND_API_KEY?.trim() &&
        process.env.EMAIL_FROM_ADDRESS?.trim()
    );
  },
  async sendEmail(input) {
    if (input.simulateFailure) {
      return {
        ok: false,
        providerStatus: "simulated_error",
        error: "Simulated email failure triggered for testing.",
      };
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM_ADDRESS?.trim();
    if (!apiKey || !from) {
      return {
        ok: false,
        providerStatus: "not_configured",
        error:
          "Resend API key or verified sender address is not configured in server environment variables.",
      };
    }

    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
      });

      const json = (await res.json().catch(() => null)) as {
        id?: string;
        message?: string;
      } | null;

      if (!res.ok) {
        return {
          ok: false,
          providerStatus: `http_${res.status}`,
          error: json?.message ?? `Resend returned HTTP ${res.status}.`,
        };
      }

      return {
        ok: true,
        providerMessageId: json?.id,
        providerStatus: "sent",
      };
    } catch (err) {
      return {
        ok: false,
        providerStatus: "network_error",
        error:
          err instanceof Error
            ? err.message
            : "Network error reaching Resend API.",
      };
    }
  },
  verifyWebhookSignature(rawBody, headers) {
    const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
    if (!secret) return false;

    const svixId = headers.get("svix-id")?.trim();
    const svixTimestamp = headers.get("svix-timestamp")?.trim();
    const svixSignature = headers.get("svix-signature")?.trim();
    if (!svixId || !svixTimestamp || !svixSignature) return false;

    // Reject stale replay timestamps (> 5 minutes skew)
    const ts = Number(svixTimestamp);
    if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) {
      return false;
    }

    const secretBytes = Buffer.from(
      secret.startsWith("whsec_") ? secret.slice(6) : secret,
      "base64"
    );
    const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
    const expected = crypto
      .createHmac("sha256", secretBytes)
      .update(signedContent, "utf8")
      .digest("base64");

    // Svix header can contain space-delimited versioned signatures: "v1,<base64>"
    const candidates = svixSignature
      .split(" ")
      .map((s) => s.trim())
      .filter((s) => s.startsWith("v1,"))
      .map((s) => s.slice(3));

    const expectedBuf = Buffer.from(expected, "utf8");
    return candidates.some((cand) => {
      const candBuf = Buffer.from(cand, "utf8");
      return (
        candBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(candBuf, expectedBuf)
      );
    });
  },
  parseWebhookEvents(rawBody) {
    try {
      const parsed = JSON.parse(rawBody) as {
        type?: string;
        data?: { email_id?: string; bounce?: { message?: string } };
      };
      const emailId = parsed.data?.email_id;
      if (!emailId) return [];
      if (parsed.type === "email.delivered") {
        return [{ providerMessageId: emailId, status: "delivered" }];
      }
      if (
        parsed.type === "email.bounced" ||
        parsed.type === "email.delivery_delayed" ||
        parsed.type === "email.complained"
      ) {
        return [
          {
            providerMessageId: emailId,
            status: "failed",
            errorMessage: parsed.data?.bounce?.message ?? parsed.type,
          },
        ];
      }
      return [];
    } catch {
      return [];
    }
  },
};

export function getEmailAdapter(provider: EmailProviderId): EmailAdapter {
  if (provider === "resend") return resendEmailAdapter;
  return sandboxEmailAdapter;
}
