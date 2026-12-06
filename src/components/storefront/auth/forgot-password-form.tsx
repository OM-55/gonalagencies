"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import {
  requestPasswordResetAction,
  type CustomerAuthActionState,
} from "@/app/(storefront)/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const INITIAL_STATE: CustomerAuthActionState = {
  error: null,
  success: null,
};

export function ForgotPasswordForm({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const [state, formAction, isPending] = React.useActionState(
    requestPasswordResetAction,
    INITIAL_STATE
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3.5 text-sm text-status-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{state.error}</span>
        </div>
      )}

      {state.success && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-token-md border border-status-success/30 bg-status-success-bg p-3.5 text-sm text-status-success"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{state.success}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor="forgot-password-email"
          className="block text-sm font-medium text-ink-primary"
        >
          Registered Email Address
        </label>
        <Input
          id="forgot-password-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          disabled={disabled || isPending}
          placeholder="you@example.com"
        />
      </div>

      <Button
        type="submit"
        size="lg"
        variant="accent"
        disabled={disabled || isPending}
        className="w-full"
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Sending reset link…</span>
          </>
        ) : (
          <>
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span>Send Reset Link</span>
          </>
        )}
      </Button>
    </form>
  );
}
