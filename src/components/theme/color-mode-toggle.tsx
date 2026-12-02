"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useColorMode } from "./color-mode-provider";
import { cn } from "@/lib/utils";

export function ColorModeToggle({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { resolvedMode, setMode } = useColorMode();

  const handleToggle = () => {
    setMode(resolvedMode === "dark" ? "light" : "dark");
  };

  const Icon = resolvedMode === "dark" ? Moon : Sun;
  const label = resolvedMode === "dark" ? "Dark" : "Light";

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={`Switch to ${resolvedMode === "dark" ? "light" : "dark"} mode`}
      className={cn(
        "inline-flex min-h-[36px] items-center gap-1.5 rounded-token-sm border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-subtle",
        className
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {!compact && <span>{label}</span>}
    </button>
  );
}
