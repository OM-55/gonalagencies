"use client";

import * as React from "react";
import { AlertCircle, KeyRound, Loader2 } from "lucide-react";
import {
  updatePasswordAction,
  type CustomerAuthActionState,
} from "@/app/(storefront)/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const INITIAL_STATE: CustomerAuthActionState = {
  error: null,
  success: null,
};

export function ResetPasswordForm({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const [state, formAction, isPending] = React.useActionState(
    updatePasswordAction,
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

      <div className="space-y-1.5">
        <label
          htmlFor="reset-password-new"
          className="block text-sm font-medium text-ink-primary"
        >
          New Password
        </label>
        <Input
          id="reset-password-new"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          disabled={disabled || isPending}
          placeholder="Minimum 8 characters"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="reset-password-confirm"
          className="block text-sm font-medium text-ink-primary"
        >
          Confirm New Password
        </label>
        <Input
          id="reset-password-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          disabled={disabled || isPending}
          placeholder="Re-enter new password"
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
            <span>Updating password…</span>
          </>
        ) : (
          <>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Save New Password</span>
          </>
        )}
      </Button>
    </form>
  );
}
