"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import {
  claimGuestOrderAction,
  type ClaimGuestOrderState,
} from "@/app/(storefront)/account/orders/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const INITIAL_STATE: ClaimGuestOrderState = { error: null, success: null };

export function ClaimGuestOrderCard({
  initialOrderNumber = "",
}: {
  initialOrderNumber?: string;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = React.useActionState(
    claimGuestOrderAction,
    INITIAL_STATE
  );

  React.useEffect(() => {
    if (state.success) {
      router.refresh();
    }
  }, [state.success, router]);

  return (
    <Card className="border-brand-primary/25 bg-surface">
      <CardHeader className="border-b border-line pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <BookmarkCheck
            className="h-4 w-4 text-brand-primary"
            aria-hidden="true"
          />
          <span>Link a Previous Guest Order</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pt-4">
        <p className="text-xs leading-relaxed text-ink-secondary">
          Placed an order earlier as a guest? Enter the Order Number and the
          10-digit mobile number used at checkout to securely associate it with
          your account.
        </p>

        {state.error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{state.error}</span>
          </div>
        )}

        {state.success && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-xs text-status-success"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{state.success}</span>
          </div>
        )}

        <form
          action={formAction}
          className="grid gap-3 sm:grid-cols-12 sm:items-end"
        >
          <div className="space-y-1 sm:col-span-5">
            <label
              htmlFor="claim-order-number"
              className="block text-xs font-semibold text-ink-primary"
            >
              Guest Order Number *
            </label>
            <Input
              id="claim-order-number"
              name="orderNumber"
              required
              defaultValue={initialOrderNumber}
              placeholder="GNL-20261207-XXXXXX"
              className="font-mono"
            />
          </div>

          <div className="space-y-1 sm:col-span-4">
            <label
              htmlFor="claim-phone"
              className="block text-xs font-semibold text-ink-primary"
            >
              Checkout Mobile Number *
            </label>
            <Input
              id="claim-phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              required
              placeholder="9876543210"
            />
          </div>

          <div className="sm:col-span-3">
            <Button
              type="submit"
              variant="primary"
              disabled={isPending}
              className="w-full"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Linking…</span>
                </>
              ) : (
                <span>Link Order</span>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
