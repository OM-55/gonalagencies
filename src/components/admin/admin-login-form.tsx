"use client";

import * as React from "react";
import { AlertCircle, Lock, LogIn } from "lucide-react";
import {
  signInAdminAction,
  type AdminLoginActionState,
} from "@/app/(admin-auth)/admin/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const INITIAL_STATE: AdminLoginActionState = { error: null };

export function AdminLoginForm({
  nextPath,
  disabled,
}: {
  nextPath?: string;
  disabled?: boolean;
}) {
  const [state, formAction, isPending] = React.useActionState(
    signInAdminAction,
    INITIAL_STATE
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="nextPath" value={nextPath ?? "/admin"} />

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
          htmlFor="admin-email"
          className="block text-sm font-semibold text-ink-primary"
        >
          Admin Email
        </label>
        <Input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          disabled={disabled || isPending}
          placeholder="owner@gonalagencies.in"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="admin-password"
          className="block text-sm font-semibold text-ink-primary"
        >
          Password
        </label>
        <Input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          minLength={8}
          disabled={disabled || isPending}
          placeholder="Enter your password"
        />
      </div>

      <Button
        type="submit"
        variant="accent"
        size="lg"
        disabled={disabled || isPending}
        className="w-full"
      >
        {isPending ? (
          <>
            <Lock className="h-4 w-4 animate-pulse" aria-hidden="true" />
            <span>Verifying Credentials...</span>
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign In to Admin Panel</span>
          </>
        )}
      </Button>
    </form>
  );
}
