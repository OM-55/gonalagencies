import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import {
  metaCloudWhatsAppAdapter,
  sandboxWhatsAppAdapter,
} from "@/lib/notifications/adapters/whatsapp";
import { resendEmailAdapter } from "@/lib/notifications/adapters/email";
import { emitAdminAlert } from "@/lib/notifications/service";
import {
  hashNotificationContact,
  maskIndianPhone,
  normalizeIndianPhoneToE164,
} from "@/lib/notifications/types";

export const dynamic = "force-dynamic";

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * GET /api/notifications/webhook/[provider]
 * Handles Meta WhatsApp Cloud API webhook verification challenge (`hub.challenge`).
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;

  if (provider !== "meta_cloud") {
    return NextResponse.json(
      { error: "Webhook challenge is only supported for Meta WhatsApp Cloud API." },
      { status: 404 }
    );
  }

  const verifyToken = process.env.META_WA_VERIFY_TOKEN?.trim();
  if (!verifyToken) {
    return NextResponse.json(
      { error: "Meta WhatsApp webhook verification token is not configured." },
      { status: 501 }
    );
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token") ?? "";
  const challenge = searchParams.get("hub.challenge") ?? "";

  if (mode === "subscribe" && constantTimeEquals(token, verifyToken)) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return NextResponse.json(
    { error: "Invalid webhook verification token." },
    { status: 403 }
  );
}

/**
 * POST /api/notifications/webhook/[provider]
 * Receives signed delivery receipts & inbound STOP opt-outs from:
 * - `meta_cloud` (verifies `X-Hub-Signature-256` HMAC-SHA256)
 * - `resend` (verifies `svix-id`, `svix-timestamp`, `svix-signature` + replay window)
 * - `sandbox` (verifies `x-sandbox-signature` HMAC-SHA256)
 *
 * Strictly rejects invalid, missing, or unsigned requests with HTTP 401.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  if (
    provider !== "meta_cloud" &&
    provider !== "resend" &&
    provider !== "sandbox"
  ) {
    return NextResponse.json(
      { error: "Unknown notification webhook provider." },
      { status: 404 }
    );
  }

  const rawBody = await request.text();

  let verified = false;
  if (provider === "meta_cloud") {
    verified = metaCloudWhatsAppAdapter.verifyWebhookSignature(
      rawBody,
      request.headers
    );
  } else if (provider === "resend") {
    verified = resendEmailAdapter.verifyWebhookSignature(
      rawBody,
      request.headers
    );
  } else if (provider === "sandbox") {
    verified = sandboxWhatsAppAdapter.verifyWebhookSignature(
      rawBody,
      request.headers
    );
  }

  if (!verified) {
    return NextResponse.json(
      { error: "Invalid or unverified webhook signature." },
      { status: 401 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true, processed: 0 });
  }

  const service = createSupabaseServiceClient();
  let processed = 0;

  if (provider === "meta_cloud") {
    const events = metaCloudWhatsAppAdapter.parseWebhookEvents(rawBody);
    for (const evt of events) {
      if (evt.kind === "status_update" && evt.providerMessageId && evt.status) {
        const updatePayload: Record<string, unknown> = {
          status: evt.status,
          provider_status: evt.status,
        };
        if (evt.status === "delivered" || evt.status === "read") {
          updatePayload.delivered_at = new Date().toISOString();
          updatePayload.error_message = null;
        }
        if (evt.status === "failed") {
          updatePayload.error_message =
            evt.errorMessage ?? "WhatsApp delivery failed (provider receipt).";
        }

        const { data: updatedLog } = await service
          .from("notification_logs")
          .update(updatePayload)
          .eq("provider_message_id", evt.providerMessageId)
          .select("id, order_number")
          .maybeSingle();

        if (evt.status === "failed" && updatedLog?.id) {
          await emitAdminAlert({
            alertType: "admin.notification_failed",
            idempotencyKey: `adm:notif_fail_wh:${updatedLog.id}`,
            severity: "warning",
            title: `WhatsApp delivery failed (${updatedLog.order_number ?? "Order"})`,
            message:
              evt.errorMessage ??
              "Meta reported a WhatsApp delivery failure. Review in Notifications.",
            entityType: "notification_log",
            entityId: updatedLog.id,
            actionHref: "/admin/notifications?tab=logs&status=failed",
          });
        }
        processed += 1;
      } else if (evt.kind === "opt_out" && evt.fromPhone) {
        const e164 = normalizeIndianPhoneToE164(evt.fromPhone);
        if (e164) {
          const contactHash = hashNotificationContact("whatsapp", e164);
          await service.from("notification_opt_outs").upsert(
            {
              channel: "whatsapp",
              contact_hash: contactHash,
              contact_masked: maskIndianPhone(e164),
              source: "whatsapp_stop_webhook",
              reason: "Customer replied STOP on WhatsApp",
            },
            { onConflict: "channel,contact_hash" }
          );
          processed += 1;
        }
      }
    }
  } else if (provider === "resend") {
    const events = resendEmailAdapter.parseWebhookEvents(rawBody);
    for (const evt of events) {
      const updatePayload: Record<string, unknown> = {
        status: evt.status,
        provider_status: evt.status,
      };
      if (evt.status === "delivered") {
        updatePayload.delivered_at = new Date().toISOString();
        updatePayload.error_message = null;
      }
      if (evt.status === "failed") {
        updatePayload.error_message =
          evt.errorMessage ?? "Email bounced or failed delivery.";
      }

      const { data: updatedLog } = await service
        .from("notification_logs")
        .update(updatePayload)
        .eq("provider_message_id", evt.providerMessageId)
        .select("id, order_number")
        .maybeSingle();

      if (evt.status === "failed" && updatedLog?.id) {
        await emitAdminAlert({
          alertType: "admin.notification_failed",
          idempotencyKey: `adm:notif_fail_wh:${updatedLog.id}`,
          severity: "warning",
          title: `Email delivery failed (${updatedLog.order_number ?? "Order"})`,
          message:
            evt.errorMessage ??
            "Resend reported an email bounce or failure. Review in Notifications.",
          entityType: "notification_log",
          entityId: updatedLog.id,
          actionHref: "/admin/notifications?tab=logs&status=failed",
        });
      }
      processed += 1;
    }
  }

  return NextResponse.json({ ok: true, processed });
}
