"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export function SheetContent({
  side = "left",
  className,
  children,
  title,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  side?: "left" | "right" | "bottom";
  title: string;
}) {
  const sideClasses =
    side === "bottom"
      ? "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl border-t"
      : side === "right"
        ? "inset-y-0 right-0 h-full w-[min(88vw,360px)] border-l"
        : "inset-y-0 left-0 h-full w-[min(88vw,340px)] border-r";

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]" />
      <DialogPrimitive.Content
        className={cn(
          "fixed z-50 flex flex-col border-line bg-surface text-ink-primary shadow-xl focus:outline-none",
          sideClasses,
          className
        )}
        {...props}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <DialogPrimitive.Title className="font-display text-base font-semibold text-ink-primary">
            {title}
          </DialogPrimitive.Title>
          <DialogPrimitive.Close
            aria-label="Close panel"
            className="inline-flex h-10 w-10 items-center justify-center rounded-token-md text-ink-secondary hover:bg-subtle hover:text-ink-primary"
          >
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
