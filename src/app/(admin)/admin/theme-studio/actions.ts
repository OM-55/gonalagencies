"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import {
  assertAdminActionRole,
  recordAuditLog,
} from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sanitizeThemeTokens } from "@/lib/theme/css-vars";
import {
  DEFAULT_THEME_PRESET_ID,
  getDefaultThemeTokens,
} from "@/lib/theme/presets";
import { STORE_THEME_CACHE_TAG } from "@/lib/theme/server";
import type { StoreThemeConfig, ThemeTokens } from "@/lib/theme/types";

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Colour must be a 6-digit hex code (#RRGGBB).");

const paletteSchema = z.object({
  primary: hexColorSchema,
  secondary: hexColorSchema,
  accent: hexColorSchema,
  canvas: hexColorSchema,
  surface: hexColorSchema,
  subtle: hexColorSchema,
  productStage: hexColorSchema,
  textPrimary: hexColorSchema,
  textSecondary: hexColorSchema,
  borderSubtle: hexColorSchema,
});

const radiusSchema = z.object({
  sm: z.string().regex(/^\d{1,2}px$/),
  md: z.string().regex(/^\d{1,2}px$/),
  lg: z.string().regex(/^\d{1,2}px$/),
});

const themeTokensSchema = z.object({
  light: paletteSchema,
  dark: paletteSchema,
  radius: radiusSchema,
});

export interface ThemeActionResult {
  ok: boolean;
  error?: string;
  config?: StoreThemeConfig;
}

export async function saveThemeDraftAction(input: {
  activePresetId: string | null;
  draft: ThemeTokens;
}): Promise<ThemeActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const parsed = themeTokensSchema.safeParse(input.draft);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid theme token values.",
      };
    }

    const sanitizedDraft = sanitizeThemeTokens(parsed.data);
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase
      .from("store_settings")
      .update({
        theme_active_preset_id: input.activePresetId,
        theme_draft: sanitizedDraft,
      })
      .eq("id", 1)
      .select(
        "theme_active_preset_id, theme_draft, theme_published, theme_version, theme_published_at, updated_at"
      )
      .single();

    if (error || !data) {
      return { ok: false, error: "Could not save theme draft to database." };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "theme.save_draft",
      entityType: "store_settings",
      entityId: "1",
      afterData: { activePresetId: input.activePresetId },
    });

    const published = sanitizeThemeTokens(
      (data.theme_published as Partial<ThemeTokens> | null) ?? undefined
    );

    return {
      ok: true,
      config: {
        activePresetId: data.theme_active_preset_id ?? null,
        draft: sanitizedDraft,
        published,
        version: data.theme_version ?? 1,
        updatedAt: data.updated_at,
        publishedAt: data.theme_published_at ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save theme draft.",
    };
  }
}

export async function publishThemeAction(input: {
  activePresetId: string | null;
  draft: ThemeTokens;
}): Promise<ThemeActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const parsed = themeTokensSchema.safeParse(input.draft);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid theme token values.",
      };
    }

    const sanitized = sanitizeThemeTokens(parsed.data);
    const supabase = await createSupabaseServerClient();

    const { data: current } = await supabase
      .from("store_settings")
      .select("theme_version, theme_published")
      .eq("id", 1)
      .maybeSingle();

    const nextVersion = (current?.theme_version ?? 0) + 1;
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from("store_settings")
      .update({
        theme_active_preset_id: input.activePresetId,
        theme_draft: sanitized,
        theme_published: sanitized,
        theme_version: nextVersion,
        theme_published_at: now,
      })
      .eq("id", 1)
      .select(
        "theme_active_preset_id, theme_draft, theme_published, theme_version, theme_published_at, updated_at"
      )
      .single();

    if (error || !data) {
      return { ok: false, error: "Could not publish theme to database." };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "theme.publish",
      entityType: "store_settings",
      entityId: "1",
      beforeData: {
        version: current?.theme_version ?? 0,
      },
      afterData: {
        version: nextVersion,
        activePresetId: input.activePresetId,
      },
    });

    revalidateTag(STORE_THEME_CACHE_TAG);
    revalidatePath("/", "layout");
    revalidatePath("/admin/theme-studio");

    return {
      ok: true,
      config: {
        activePresetId: data.theme_active_preset_id ?? null,
        draft: sanitized,
        published: sanitized,
        version: data.theme_version,
        updatedAt: data.updated_at,
        publishedAt: data.theme_published_at,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to publish theme.",
    };
  }
}

export async function discardThemeDraftAction(): Promise<ThemeActionResult> {
  try {
    const admin = await assertAdminActionRole(["owner", "manager"]);
    const supabase = await createSupabaseServerClient();

    const { data: current } = await supabase
      .from("store_settings")
      .select("theme_published, theme_version, theme_published_at")
      .eq("id", 1)
      .maybeSingle();

    const published = sanitizeThemeTokens(
      (current?.theme_published as Partial<ThemeTokens> | null) ?? undefined
    );

    const { data, error } = await supabase
      .from("store_settings")
      .update({
        theme_draft: published,
      })
      .eq("id", 1)
      .select(
        "theme_active_preset_id, theme_draft, theme_published, theme_version, theme_published_at, updated_at"
      )
      .single();

    if (error || !data) {
      return { ok: false, error: "Could not discard draft changes." };
    }

    await recordAuditLog({
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "theme.discard_draft",
      entityType: "store_settings",
      entityId: "1",
    });

    return {
      ok: true,
      config: {
        activePresetId: data.theme_active_preset_id ?? null,
        draft: published,
        published,
        version: data.theme_version ?? 1,
        updatedAt: data.updated_at,
        publishedAt: data.theme_published_at ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to discard draft.",
    };
  }
}

export async function restoreDefaultThemeAction(): Promise<ThemeActionResult> {
  const defaultTokens = getDefaultThemeTokens();
  return saveThemeDraftAction({
    activePresetId: DEFAULT_THEME_PRESET_ID,
    draft: defaultTokens,
  });
}
