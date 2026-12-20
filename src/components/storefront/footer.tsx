import Link from "next/link";
import { Clock, MapPin, MessageCircle, Phone } from "lucide-react";
import type { CategoryNavItem, StoreBrandConfig } from "@/lib/config/store";
import { BrandMark } from "./brand-mark";

export function StorefrontFooter({
  brand,
  categories,
}: {
  brand: StoreBrandConfig;
  categories: readonly CategoryNavItem[];
}) {
  const activeCategories = categories.filter((c) => c.isActive);
  const currentYear = new Date().getFullYear();

  return (
    <footer
      id="showroom-info"
      className="border-t border-line bg-surface pb-20 md:pb-0"
    >
      <div className="mx-auto grid max-w-[1360px] gap-8 px-4 py-10 sm:grid-cols-2 sm:gap-10 sm:py-14 lg:grid-cols-12 lg:px-6">
        <div className="space-y-4 lg:col-span-4">
          <BrandMark brand={brand} />
          {brand.storeDescription && (
            <p className="max-w-sm text-sm leading-relaxed text-ink-secondary">
              {brand.storeDescription}
            </p>
          )}
          <div className="space-y-2.5 pt-1 text-sm text-ink-secondary">
            {brand.storeAddress ? (
              <p className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>{brand.storeAddress}</span>
              </p>
            ) : (
              <p className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>
                  Visit our local {brand.storeName} showroom for live product
                  demos &amp; in-person assistance.
                </span>
              </p>
            )}

            {brand.contactPhone && (
              <p className="flex items-center gap-2.5">
                <Phone
                  className="h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <a
                  href={`tel:${brand.contactPhone}`}
                  className="font-medium text-ink-primary hover:text-brand-primary"
                >
                  {brand.contactPhone}
                </a>
              </p>
            )}

            {brand.contactWhatsApp && (
              <p className="flex items-center gap-2.5">
                <MessageCircle
                  className="h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>WhatsApp: {brand.contactWhatsApp}</span>
              </p>
            )}

            {brand.storeHours && (
              <p className="flex items-center gap-2.5">
                <Clock
                  className="h-4 w-4 shrink-0 text-brand-primary"
                  aria-hidden="true"
                />
                <span>{brand.storeHours}</span>
              </p>
            )}
          </div>
        </div>

        <div className="space-y-3.5 lg:col-span-3">
          <h2 className="font-display text-xs font-bold uppercase tracking-widest text-ink-primary">
            Appliance Categories
          </h2>
          <ul className="space-y-2.5 text-sm">
            {activeCategories.map((cat) => (
              <li key={cat.id}>
                <Link
                  href={`/categories/${cat.slug}`}
                  className="inline-block text-ink-secondary transition-colors hover:text-brand-primary"
                >
                  {cat.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3.5 lg:col-span-3">
          <h2 className="font-display text-xs font-bold uppercase tracking-widest text-ink-primary">
            Customer Assistance
          </h2>
          <ul className="space-y-2.5 text-sm text-ink-secondary">
            <li>
              <Link href="/showroom-sakoli" className="hover:text-brand-primary">
                Sakoli Showroom &amp; Delivery Areas
              </Link>
            </li>
            <li>
              <Link href="/support" className="hover:text-brand-primary">
                Delivery &amp; Installation Guidance
              </Link>
            </li>
            <li>
              <Link href="/support#warranty" className="hover:text-brand-primary">
                Manufacturer Warranty Information
              </Link>
            </li>
            <li>
              <Link href="/products" className="hover:text-brand-primary">
                Browse All Appliances
              </Link>
            </li>
            <li>
              <Link href="/account" className="hover:text-brand-primary">
                My Account &amp; Saved Addresses
              </Link>
            </li>
            <li>
              <Link href="/track-order" className="hover:text-brand-primary">
                Track Guest / Store Order
              </Link>
            </li>
            <li>
              <Link href="/account/orders" className="hover:text-brand-primary">
                My Order History
              </Link>
            </li>
            <li>
              <Link href="/compare" className="hover:text-brand-primary">
                Compare Appliances
              </Link>
            </li>
            <li>
              <Link href="/wishlist" className="hover:text-brand-primary">
                Saved Wishlist
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3.5 lg:col-span-2">
          <h2 className="font-display text-xs font-bold uppercase tracking-widest text-ink-primary">
            Information
          </h2>
          <ul className="space-y-2.5 text-sm text-ink-secondary">
            <li>
              <Link href="/policies/returns" className="hover:text-brand-primary">
                Return &amp; Replacement
              </Link>
            </li>
            <li>
              <Link href="/policies/privacy" className="hover:text-brand-primary">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/policies/terms" className="hover:text-brand-primary">
                Terms of Use
              </Link>
            </li>
            <li>
              <Link href="/support" className="hover:text-brand-primary">
                Store Support
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-line bg-subtle">
        <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-ink-secondary sm:flex-row lg:px-6">
          <p>
            © {currentYear} {brand.storeName}. All rights reserved.
          </p>
          <div className="flex items-center gap-4">
            <span>English</span>
            <Link
              href="/admin"
              className="text-ink-secondary transition-colors hover:text-brand-primary"
            >
              Store Admin
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
