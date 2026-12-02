"use client";

import * as React from "react";
import { COLOR_MODE_COOKIE } from "@/lib/theme/store";
import type { ColorMode, ResolvedColorMode } from "@/lib/theme/types";

interface ColorModeContextValue {
  mode: ColorMode;
  resolvedMode: ResolvedColorMode;
  setMode: (mode: ColorMode) => void;
}

const ColorModeContext = React.createContext<ColorModeContextValue | null>(
  null
);

function getSystemMode(): ResolvedColorMode {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyHtmlClass(resolved: ResolvedColorMode) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", resolved === "dark");
}

export function ColorModeProvider({
  initialMode = "light",
  children,
}: {
  initialMode?: ColorMode;
  children: React.ReactNode;
}) {
  const [mode, setModeState] = React.useState<ColorMode>(initialMode);
  const [resolvedMode, setResolvedMode] = React.useState<ResolvedColorMode>(
    initialMode === "dark" ? "dark" : "light"
  );

  React.useEffect(() => {
    const sync = () => {
      const nextResolved = mode === "system" ? getSystemMode() : mode;
      setResolvedMode(nextResolved);
      applyHtmlClass(nextResolved);
    };

    sync();

    if (mode === "system") {
      const media = window.matchMedia("(prefers-color-scheme: dark)");
      media.addEventListener("change", sync);
      return () => media.removeEventListener("change", sync);
    }
  }, [mode]);

  const setMode = React.useCallback((nextMode: ColorMode) => {
    setModeState(nextMode);
    document.cookie = `${COLOR_MODE_COOKIE}=${encodeURIComponent(
      nextMode
    )}; path=/; max-age=31536000; SameSite=Lax`;
  }, []);

  return (
    <ColorModeContext.Provider value={{ mode, resolvedMode, setMode }}>
      {children}
    </ColorModeContext.Provider>
  );
}

export function useColorMode(): ColorModeContextValue {
  const ctx = React.useContext(ColorModeContext);
  if (!ctx) {
    throw new Error("useColorMode must be used within ColorModeProvider");
  }
  return ctx;
}
