"use server";

import { revalidatePath } from "next/cache";
import { assertAdminActionRole, recordAuditLog } from "@/lib/auth/admin";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export interface SystemHealthActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export async function toggleSystemErrorResolvedAction(
  errorId: string,
  resolved: boolean
): Promise<SystemHealthActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    if (!/^[0-9a-f-]{36}$/i.test(errorId)) {
      return { ok: false, error: "Invalid error log ID." };
    }

    const service = createSupabaseServiceClient();
    const { error } = await service
      .from("system_error_logs")
      .update({
        resolved_at: resolved ? new Date().toISOString() : null,
        resolved_by: resolved ? admin.userId : null,
      })
      .eq("id", errorId);

    if (error) {
      return { ok: false, error: error.message };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: resolved ? "system_error.resolve" : "system_error.reopen",
      entityType: "system_error_log",
      entityId: errorId,
    });

    revalidatePath("/admin/system-health");
    return {
      ok: true,
      message: resolved ? "Marked error as resolved." : "Reopened error log.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not update error log.",
    };
  }
}

export async function pruneResolvedSystemErrorsAction(): Promise<SystemHealthActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner"]);
    const service = createSupabaseServiceClient();
    const cutoffIso = new Date(
      Date.now() - 30 * 24 * 60 * 60 * 1000
    ).toISOString();

    const { error } = await service
      .from("system_error_logs")
      .delete()
      .not("resolved_at", "is", null)
      .lt("created_at", cutoffIso);

    if (error) {
      return { ok: false, error: error.message };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "system_error.prune_resolved",
      entityType: "system_error_log",
    });

    revalidatePath("/admin/system-health");
    return { ok: true, message: "Pruned resolved errors older than 30 days." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Prune failed.",
    };
  }
}
