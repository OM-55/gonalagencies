"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/customer";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { addCustomerTicketReplyServer } from "@/lib/support/server";

export interface CustomerTicketReplyResult {
  error: string | null;
  success: string | null;
}

const replySchema = z.object({
  ticketId: z.string().uuid(),
  body: z.string().trim().min(2, "Enter a reply message.").max(2000),
});

export async function replyCustomerTicketAction(
  _prev: CustomerTicketReplyResult,
  formData: FormData
): Promise<CustomerTicketReplyResult> {
  const session = await getCustomerSession();
  if (!session) {
    return { error: "Please sign in to reply to your support ticket.", success: null };
  }

  const parsed = replySchema.safeParse({
    ticketId: formData.get("ticketId"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid reply.",
      success: null,
    };
  }

  // Strictly verify ticket ownership before replying
  const service = createSupabaseServiceClient();
  const { data: ticket } = await service
    .from("support_tickets")
    .select("id, user_id, customer_name")
    .eq("id", parsed.data.ticketId)
    .maybeSingle();

  if (!ticket || ticket.user_id !== session.userId) {
    return { error: "Support ticket not found in your account.", success: null };
  }

  const res = await addCustomerTicketReplyServer({
    ticketId: ticket.id,
    senderId: session.userId,
    senderName: session.fullName || ticket.customer_name || "Customer",
    body: parsed.data.body,
  });

  if (!res.ok) return { error: res.error, success: null };

  revalidatePath("/account/support");
  revalidatePath("/admin/operations");
  return { error: null, success: "Reply sent to Gonal Support." };
}
