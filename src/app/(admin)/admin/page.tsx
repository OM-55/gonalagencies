import Link from "next/link";
import {
  ArrowRight,
  Database,
  FolderTree,
  Palette,
  Store,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AdminOverviewPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-ink-primary">
          Store Control Room
        </h1>
        <p className="text-sm text-ink-secondary">
          Design System &amp; Theme Studio foundation is active. Backend catalog,
          authentication, and orders connect in Phase 3.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-token-md bg-subtle text-brand-accent">
                <Palette className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge variant="success">Ready Now</Badge>
            </div>
            <CardTitle className="pt-2">Theme Studio</CardTitle>
            <CardDescription>
              Switch curated presets, edit Light and Dark brand colours
              independently, audit WCAG contrast, and publish live with zero
              flicker.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="accent" className="w-full sm:w-auto">
              <Link href="/admin/theme-studio">
                <span>Open Theme Studio</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-token-md bg-subtle text-ink-secondary">
                <Store className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge variant="subtle">Phase 3</Badge>
            </div>
            <CardTitle className="pt-2">Store Branding &amp; Banners</CardTitle>
            <CardDescription>
              Upload light/dark logos, favicon, showroom contact details,
              working hours, and desktop/mobile homepage banners.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-ink-secondary">
              Connected to Supabase Storage + PostgreSQL in Phase 3.
            </p>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-token-md bg-subtle text-ink-secondary">
                <FolderTree className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge variant="subtle">Phase 3</Badge>
            </div>
            <CardTitle className="pt-2">
              Dynamic Categories &amp; Catalog
            </CardTitle>
            <CardDescription>
              Create, reorder, enable, or disable categories, subcategories,
              appliance specifications, and inventory.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-ink-secondary">
              Storefront navigation already consumes dynamic category arrays.
            </p>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-token-md bg-subtle text-ink-secondary">
                <Database className="h-5 w-5" aria-hidden="true" />
              </span>
              <Badge variant="subtle">Phase 3</Badge>
            </div>
            <CardTitle className="pt-2">Supabase &amp; Auth (Mumbai)</CardTitle>
            <CardDescription>
              PostgreSQL schema in ap-south-1, admin RLS policies, customer
              orders, and server-side cache tag revalidation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-ink-secondary">
              Vercel deployment region already pinned to Mumbai (bom1).
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
