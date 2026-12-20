import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ChevronRight, MessageSquarePlus } from "lucide-react";
import { requireCustomerSession } from "@/lib/auth/customer";
import { getCustomerTickets } from "@/lib/support/server";
import { CustomerSupportClient } from "@/components/storefront/account/customer-support-client";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "My Support Tickets | My Account",
  robots: { index: false, follow: false },
};

export default async function CustomerSupportPage() {
  const session = await requireCustomerSession("/account/support");
  const tickets = await getCustomerTickets(session.userId);

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 px-4 py-8 sm:py-10 lg:px-6">
      <div className="space-y-2 border-b border-line pb-5">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link href="/" className="hover:text-brand-primary">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href="/account" className="hover:text-brand-primary">
            My Account
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-semibold text-ink-primary">
            My Support Tickets
          </span>
        </nav>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-ink-primary sm:text-3xl">
              My Support Tickets
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              View showroom responses and reply directly to your open support
              conversations.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/support">
                <MessageSquarePlus className="h-4 w-4" />
                <span>Raise New Ticket</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/account">
                <ArrowLeft className="h-4 w-4" />
                <span>Account</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <CustomerSupportClient tickets={tickets} />
    </div>
  );
}
