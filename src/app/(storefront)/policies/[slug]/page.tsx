import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublishedStoreBrandConfig } from "@/lib/theme/server";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const POLICY_DOCS: Record<
  string,
  { title: string; summary: string; sections: { heading: string; body: string }[] }
> = {
  returns: {
    title: "Return & Replacement Policy",
    summary:
      "Clear inspection, damage reporting, and brand-authorized service guidelines for home appliances.",
    sections: [
      {
        heading: "Inspection at Delivery",
        body: "Customers are encouraged to inspect outer packaging and appliance condition upon delivery. Any transit damage or wrong-model delivery should be reported immediately to our showroom team.",
      },
      {
        heading: "Manufacturer Warranty & Brand Verification",
        body: "For functional issues on major appliances (refrigerators, air conditioners, washing machines, televisions), brand technician inspection and standard manufacturer warranty/replacement terms apply.",
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    summary:
      "How customer contact details, delivery addresses, and order records are protected.",
    sections: [
      {
        heading: "Information Collected",
        body: "We collect only the details needed to process your enquiry, coordinate delivery and installation, and provide invoice/warranty support (such as name, phone number, and delivery address).",
      },
      {
        heading: "Data Security",
        body: "Customer accounts, saved addresses, and order history are protected by strict access controls and are never sold to third parties.",
      },
    ],
  },
  terms: {
    title: "Terms of Use",
    summary:
      "Standard retail terms governing catalogue browsing, pricing verification, and order confirmation.",
    sections: [
      {
        heading: "Pricing & Stock Verification",
        body: "All online checkout prices, applicable discounts, and stock availability are verified against live showroom records before order confirmation.",
      },
      {
        heading: "Brand Trademarks",
        body: "All manufacturer brand names, model numbers, and logos belong to their respective owners and are referenced solely to identify genuine products stocked by the showroom.",
      },
    ],
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = POLICY_DOCS[slug];
  if (!doc) {
    return {
      title: "Policy Not Found",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: doc.title,
    description: doc.summary,
    alternates: { canonical: `/policies/${encodeURIComponent(slug)}` },
  };
}

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = POLICY_DOCS[slug];
  if (!doc) notFound();

  const brand = await getPublishedStoreBrandConfig();

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 lg:px-6">
      <div className="space-y-2 border-b border-line pb-5">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
          {brand.storeName} Store Policy
        </p>
        <h1 className="font-display text-3xl font-bold text-ink-primary">
          {doc.title}
        </h1>
        <p className="text-sm text-ink-secondary sm:text-base">{doc.summary}</p>
      </div>

      <Card className="space-y-6 p-6">
        {doc.sections.map((sec) => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="font-display text-lg font-bold text-ink-primary">
              {sec.heading}
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
              {sec.body}
            </p>
          </section>
        ))}
      </Card>

      <Button asChild variant="outline">
        <Link href="/support">Need Help? Contact Showroom</Link>
      </Button>
    </div>
  );
}
