"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import {
  replyCustomerTicketAction,
  type CustomerTicketReplyResult,
} from "@/app/(storefront)/account/support/actions";
import {
  SUPPORT_CATEGORY_LABELS,
  SUPPORT_PRIORITY_META,
  SUPPORT_STATUS_META,
  type SupportTicketRecord,
} from "@/lib/support/types";
import { formatOrderDateTimeIST } from "@/lib/orders/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const EMPTY: CustomerTicketReplyResult = { error: null, success: null };

export function CustomerSupportClient({
  tickets,
}: {
  tickets: SupportTicketRecord[];
}) {
  const [replyState, replyAction, isReplying] = React.useActionState(
    replyCustomerTicketAction,
    EMPTY
  );

  return (
    <div className="space-y-4">
      {replyState.error && (
        <div className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{replyState.error}</span>
        </div>
      )}
      {replyState.success && (
        <div className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-xs text-status-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{replyState.success}</span>
        </div>
      )}

      {tickets.length === 0 ? (
        <Card className="p-8 text-center text-sm text-ink-secondary">
          <p>You have not raised any support tickets yet.</p>
          <Button asChild size="sm" className="mt-4">
            <Link href="/support">Raise a Support Ticket</Link>
          </Button>
        </Card>
      ) : (
        tickets.map((t) => (
          <Card key={t.id}>
            <CardHeader className="border-b border-line pb-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="font-mono text-sm font-bold text-ink-primary">
                      {t.ticketNumber}
                    </CardTitle>
                    <Badge variant={SUPPORT_STATUS_META[t.status].variant}>
                      {SUPPORT_STATUS_META[t.status].label}
                    </Badge>
                    <Badge variant={SUPPORT_PRIORITY_META[t.priority].variant}>
                      {SUPPORT_PRIORITY_META[t.priority].label}
                    </Badge>
                    <Badge variant="subtle">
                      {SUPPORT_CATEGORY_LABELS[t.category]}
                    </Badge>
                  </div>
                  <p className="text-sm font-semibold text-ink-primary">
                    {t.subject}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Opened {formatOrderDateTimeIST(t.createdAt)}
                    {t.orderNumberSnapshot
                      ? ` · Order ${t.orderNumberSnapshot}`
                      : ""}
                    {t.assignedToName
                      ? ` · Handling Staff: ${t.assignedToName}`
                      : ""}
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-3 pt-4">
              <div className="space-y-2.5">
                {t.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      "rounded-token-md border p-3 text-xs",
                      m.senderRole === "admin"
                        ? "border-brand-primary/30 bg-brand-primary/5"
                        : "border-line bg-canvas"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink-primary">
                        {m.senderName}
                        {m.senderRole === "admin" && (
                          <Badge variant="primary" className="ml-1.5 text-[10px]">
                            Gonal Support
                          </Badge>
                        )}
                      </span>
                      <span className="text-[11px] text-ink-secondary">
                        {formatOrderDateTimeIST(m.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-ink-primary">
                      {m.body}
                    </p>
                  </div>
                ))}
              </div>

              {t.status !== "closed" && (
                <form
                  action={replyAction}
                  className="flex flex-col gap-2 pt-1 sm:flex-row"
                >
                  <input type="hidden" name="ticketId" value={t.id} />
                  <Input
                    name="body"
                    required
                    minLength={2}
                    placeholder="Write a reply to Gonal Support..."
                    className="flex-1"
                  />
                  <Button type="submit" size="sm" disabled={isReplying}>
                    {isReplying ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>Send Reply</span>
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
