"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  LogIn,
  MapPin,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const SESSION_DISMISS_KEY = "gonal_guest_prompt_dismissed_v1";

/**
 * Optional, non-blocking sign-in prompt shown once per browser session
 * to unauthenticated shoppers entering checkout.
 *
 * Closing via X, backdrop, Escape, or "Continue as Guest" records dismissal
 * in sessionStorage so the shopper is never interrupted again during their session.
 */
export function GuestSignInPrompt({ enabled }: { enabled: boolean }) {
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    if (!enabled) return;
    try {
      const alreadyDismissed = window.sessionStorage.getItem(SESSION_DISMISS_KEY);
      if (!alreadyDismissed) {
        setOpen(true);
      }
    } catch {
      // If sessionStorage is blocked, do not force-open repeatedly
    }
  }, [enabled]);

  const dismissPrompt = React.useCallback(() => {
    setOpen(false);
    try {
      window.sessionStorage.setItem(SESSION_DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }, []);

  if (!enabled) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) dismissPrompt();
      }}
    >
      <DialogContent
        title="Checkout faster or continue as guest"
        description="No account is required to place your order with Gonal."
        className="w-[min(94vw,520px)]"
      >
        <div className="space-y-5">
          {/* Primary Default Action: Continue as Guest */}
          <div className="rounded-token-md border border-brand-primary/25 bg-brand-primary/[0.04] p-4">
            <p className="text-sm font-semibold text-ink-primary">
              Want the fastest checkout right now?
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Place your order immediately with just your name, mobile number,
              and delivery address — you can still track your order anytime.
            </p>
            <Button
              type="button"
              size="lg"
              variant="accent"
              onClick={dismissPrompt}
              className="mt-3 w-full"
            >
              <span>Continue as Guest</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          {/* Optional Account Benefits */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-secondary">
              Optional benefits of a Gonal account
            </p>
            <ul className="space-y-2 text-xs text-ink-secondary sm:text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>
                  Save multiple delivery addresses for faster repeat appliance
                  orders.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>
                  View your complete order history, invoices, and delivery
                  timelines in one place.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>
                  Sync your cart and wishlist automatically across phone and
                  desktop.
                </span>
              </li>
            </ul>
          </div>

          {/* Optional Sign In / Create Account */}
          <div className="grid grid-cols-1 gap-2.5 border-t border-line pt-4 sm:grid-cols-2">
            <Button asChild variant="outline" onClick={dismissPrompt}>
              <Link href="/login?next=/checkout">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Sign In</span>
              </Link>
            </Button>
            <Button asChild variant="outline" onClick={dismissPrompt}>
              <Link href="/register?next=/checkout">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Create Account</span>
              </Link>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
