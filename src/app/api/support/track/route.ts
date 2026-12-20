import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { normalizeIndianMobile } from "@/lib/checkout/guest-security";
import {
  addCustomerTicketReplyServer,
  getVerifiedGuestTicket,
} from "@/lib/support/server";
import { enforceApiRateLimit } from "@/lib/security/rate-limit";

const lookupSchema = z.object({
  ticketNumber: z.string().trim().min(6).max(40),
  phone: z
    .string()
    .trim()
    .refine(
      (v) => normalizeIndianMobile(v) !== null,
      "Enter the 10-digit mobile number used when creating the ticket."
    ),
});

const replySchema = lookupSchema.extend({
  message: z
    .string()
    .trim()
    .min(2, "Enter your reply message.")
    .max(2000),
});

/**
 * POST /api/support/track
 * Securely looks up a guest/customer ticket by verifying BOTH Ticket Number AND
 * 10-digit Mobile Number (constant-time). Returns uniform 404 on any mismatch.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceApiRateLimit(request, {
    scope: "api:support:track",
    maxRequests: 15,
    windowSeconds: 900,
  });
  if (limited) return limited;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = lookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check ticket details." },
      { status: 400 }
    );
  }

  const ticket = await getVerifiedGuestTicket(
    parsed.data.ticketNumber,
    parsed.data.phone
  );

  if (!ticket) {
    return NextResponse.json(
      {
        error:
          "No support ticket matched that Ticket Number and Mobile Number. Please verify both details.",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ticket: {
      ticketNumber: ticket.ticketNumber,
      orderNumber: ticket.orderNumberSnapshot,
      category: ticket.category,
      priority: ticket.priority,
      status: ticket.status,
      subject: ticket.subject,
      assignedToName: ticket.assignedToName,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      messages: ticket.messages.map((m) => ({
        id: m.id,
        senderRole: m.senderRole,
        senderName: m.senderName,
        body: m.body,
        createdAt: m.createdAt,
      })),
    },
  });
}

/**
 * PATCH /api/support/track
 * Allows a verified guest (Ticket Number + matching 10-digit Mobile) to post
 * a reply on an open/non-closed ticket.
 */
export async function PATCH(request: NextRequest) {
  const limited = await enforceApiRateLimit(request, {
    scope: "api:support:track-reply",
    maxRequests: 12,
    windowSeconds: 900,
  });
  if (limited) return limited;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = replySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check reply details." },
      { status: 400 }
    );
  }

  const ticket = await getVerifiedGuestTicket(
    parsed.data.ticketNumber,
    parsed.data.phone
  );
  if (!ticket) {
    return NextResponse.json(
      { error: "Ticket verification failed." },
      { status: 404 }
    );
  }

  const res = await addCustomerTicketReplyServer({
    ticketId: ticket.id,
    senderId: ticket.userId,
    senderName: ticket.customerName,
    body: parsed.data.message,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }

  const refreshed = await getVerifiedGuestTicket(
    parsed.data.ticketNumber,
    parsed.data.phone
  );

  return NextResponse.json({
    ok: true,
    ticket: refreshed
      ? {
          ticketNumber: refreshed.ticketNumber,
          orderNumber: refreshed.orderNumberSnapshot,
          category: refreshed.category,
          priority: refreshed.priority,
          status: refreshed.status,
          subject: refreshed.subject,
          assignedToName: refreshed.assignedToName,
          createdAt: refreshed.createdAt,
          updatedAt: refreshed.updatedAt,
          messages: refreshed.messages.map((m) => ({
            id: m.id,
            senderRole: m.senderRole,
            senderName: m.senderName,
            body: m.body,
            createdAt: m.createdAt,
          })),
        }
      : null,
  });
}
