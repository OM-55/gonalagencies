"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, LogIn, Mail } from "lucide-react";
import {
  resendVerificationEmailAction,
  signInCustomerAction,
  type CustomerAuthActionState,
} from "@/app/(storefront)/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const INITIAL_STATE: CustomerAuthActionState = {
  error: null,
  success: null,
  pendingVerificationEmail: null,
};

export function CustomerLoginForm({
  nextPath,
  disabled = false,
}: {
  nextPath?: string;
  disabled?: boolean;
}) {
  const [state, formAction, isPending] = React.useActionState(
    signInCustomerAction,
    INITIAL_STATE
  );
  const [resendState, setResendState] = React.useState<{
    loading: boolean;
    error: string | null;
    success: string | null;
  }>({ loading: false, error: null, success: null });

  const handleResend = async () => {
    if (!state.pendingVerificationEmail) return;
    setResendState({ loading: true, error: null, success: null });
    const res = await resendVerificationEmailAction(
      state.pendingVerificationEmail
    );
    setResendState({
      loading: false,
      error: res.error,
      success: res.success,
    });
  };

  return (
    <form action={formAction} className="space-y-4">
      {nextPath && <input type="hidden" name="nextPath" value={nextPath} />}

      {state.error && (
        <div
          role="alert"
          className="space-y-2 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3.5 text-sm text-status-danger"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{state.error}</span>
          </div>
          {state.pendingVerificationEmail && (
            <div className="pl-6">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={resendState.loading}
                onClick={handleResend}
                className="bg-surface text-ink-primary"
              >
                {resendState.loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Resend Verification Email</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {resendState.success && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-token-md border border-status-success/30 bg-status-success-bg p-3.5 text-sm text-status-success"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{resendState.success}</span>
        </div>
      )}

      {resendState.error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3.5 text-sm text-status-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{resendState.error}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor="customer-login-email"
          className="block text-sm font-medium text-ink-primary"
        >
          Email Address
        </label>
        <Input
          id="customer-login-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          disabled={disabled || isPending}
          placeholder="you@example.com"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="customer-login-password"
            className="block text-sm font-medium text-ink-primary"
          >
            Password
          </label>
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-brand-primary hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <Input
          id="customer-login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={disabled || isPending}
          placeholder="Enter your password"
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
            <span>Signing in…</span>
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign In</span>
          </>
        )}
      </Button>
    </form>
  );
}
