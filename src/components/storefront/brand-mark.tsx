import Image from "next/image";
import Link from "next/link";
import type { StoreBrandConfig } from "@/lib/config/store";
import { cn } from "@/lib/utils";

/**
 * Dynamic store identity slot.
 * Renders admin-uploaded light/dark logo images when configured,
 * or a clean typographic wordmark fallback — never a hardcoded invented logo.
 */
export function BrandMark({
  brand,
  href = "/",
  className,
}: {
  brand: Pick<StoreBrandConfig, "storeName" | "logoLightUrl" | "logoDarkUrl">;
  href?: string;
  className?: string;
}) {
  const initial = brand.storeName.trim().charAt(0).toUpperCase() || "G";

  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {brand.logoLightUrl ? (
        <>
          <Image
            src={brand.logoLightUrl}
            alt={brand.storeName}
            width={140}
            height={40}
            className={cn(
              "h-9 w-auto max-w-[150px] object-contain",
              brand.logoDarkUrl && "dark:hidden"
            )}
            priority
          />
          {brand.logoDarkUrl && (
            <Image
              src={brand.logoDarkUrl}
              alt={brand.storeName}
              width={140}
              height={40}
              className="hidden h-9 w-auto max-w-[150px] object-contain dark:block"
              priority
            />
          )}
        </>
      ) : (
        <>
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-token-md bg-brand-primary font-display text-lg font-bold text-brand-primary-fg"
          >
            {initial}
          </span>
          <span className="font-display text-xl font-bold tracking-tight text-ink-primary">
            {brand.storeName}
          </span>
        </>
      )}
    </span>
  );

  return (
    <Link
      href={href}
      aria-label={`${brand.storeName} home`}
      className="inline-flex min-h-[44px] items-center rounded-token-md focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      {content}
    </Link>
  );
}
