"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Loader2, Mail, UserPlus } from "lucide-react";
import {
  resendVerificationEmailAction,
  signUpCustomerAction,
  type CustomerAuthActionState,
} from "@/app/(storefront)/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const INITIAL_STATE: CustomerAuthActionState = {
  error: null,
  success: null,
  pendingVerificationEmail: null,
};

export function CustomerRegisterForm({
  nextPath,
  disabled = false,
}: {
  nextPath?: string;
  disabled?: boolean;
}) {
  const [state, formAction, isPending] = React.useActionState(
    signUpCustomerAction,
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
          className="flex items-start gap-2.5 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3.5 text-sm text-status-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{state.error}</span>
        </div>
      )}

      {state.success && (
        <div
          role="status"
          className="space-y-3 rounded-token-md border border-status-success/30 bg-status-success-bg p-4 text-sm text-status-success"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{state.success}</span>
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
          className="flex items-start gap-2.5 rounded-token-md border border-status-success/30 bg-status-success-bg p-3 text-xs text-status-success"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{resendState.success}</span>
        </div>
      )}

      {resendState.error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-token-md border border-status-danger/30 bg-status-danger-bg p-3 text-xs text-status-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{resendState.error}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor="customer-register-name"
          className="block text-sm font-medium text-ink-primary"
        >
          Full Name
        </label>
        <Input
          id="customer-register-name"
          name="fullName"
          type="text"
          autoComplete="name"
          required
          minLength={2}
          disabled={disabled || isPending}
          placeholder="e.g. Rajesh Sharma"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="customer-register-email"
          className="block text-sm font-medium text-ink-primary"
        >
          Email Address
        </label>
        <Input
          id="customer-register-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          disabled={disabled || isPending}
          placeholder="you@example.com"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="customer-register-phone"
          className="block text-sm font-medium text-ink-primary"
        >
          Mobile Number{" "}
          <span className="text-xs font-normal text-ink-secondary">
            (optional)
          </span>
        </label>
        <Input
          id="customer-register-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          disabled={disabled || isPending}
          placeholder="e.g. +91 98765 43210"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="customer-register-password"
            className="block text-sm font-medium text-ink-primary"
          >
            Password
          </label>
          <Input
            id="customer-register-password"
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
            htmlFor="customer-register-confirm"
            className="block text-sm font-medium text-ink-primary"
          >
            Confirm Password
          </label>
          <Input
            id="customer-register-confirm"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            disabled={disabled || isPending}
            placeholder="Re-enter password"
          />
        </div>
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
            <span>Creating account…</span>
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Create Account</span>
          </>
        )}
      </Button>
    </form>
  );
}
