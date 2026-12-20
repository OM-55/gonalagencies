export interface GuideSection {
  id: string;
  number: number;
  title: string;
  audience: "Owner" | "Owner & Manager" | "All Staff";
  adminPath?: string;
  summary: string;
  steps: string[];
  tips?: string[];
}

export const OWNER_GUIDE_SECTIONS: readonly GuideSection[] = [
  {
    id: "products",
    number: 1,
    title: "Adding & Editing Products",
    audience: "Owner & Manager",
    adminPath: "/admin/products",
    summary:
      "Add new appliances, update prices or photos, and safely retire old models without erasing sales history.",
    steps: [
      "Open Admin -> Products and click 'Add Product'.",
      "Enter the product name, model number, brand, category, MRP, and actual GST-inclusive selling price (INR).",
      "Upload clear appliance photos (JPG, PNG, or WebP) and add key specifications such as capacity, star rating, and warranty months.",
      "Set Status to 'Published' so it appears on the website, or 'Draft' while preparing.",
      "To remove an old model that has past orders or stock history, change its status to 'Archived' instead of clicking Delete. Permanent deletion is intentionally blocked on products with history so your records stay accurate.",
    ],
    tips: [
      "Always verify the MRP is greater than or equal to the Selling Price so discount badges display accurately.",
      "Configure product-specific warranty duration and return window (default 7 days) inside the product editor.",
    ],
  },
  {
    id: "inventory",
    number: 2,
    title: "Managing Stock & Quick In-Store Sales",
    audience: "All Staff",
    adminPath: "/admin/inventory",
    summary:
      "Keep online stock matched with the Sakoli showroom so customers never order an appliance that was just sold offline.",
    steps: [
      "When a walk-in customer buys an appliance at the Sakoli showroom, open Admin -> Inventory & Sale on your phone or counter PC.",
      "Use 'Quick In-Store Sale': search by product name, model, SKU, or brand, confirm the live stock shown, enter quantity and final counter amount, and tap Confirm Sale.",
      "Online stock deducts immediately without changing the permanent website price, and the sale appears in In-Store Sales History.",
      "When new stock arrives from a distributor, use 'Adjust Stock' with a clear reason (e.g., 'New distributor shipment').",
      "Watch the Low-Stock and Out-of-Stock counters on the dashboard so popular items are restocked early.",
    ],
    tips: [
      "Online orders deduct stock automatically at checkout and restore stock automatically (once only) if cancelled before dispatch.",
    ],
  },
  {
    id: "orders",
    number: 3,
    title: "Processing Online Orders",
    audience: "All Staff",
    adminPath: "/admin/orders",
    summary:
      "Move each customer or guest order cleanly from Pending to Confirmed, Dispatched, and Delivered.",
    steps: [
      "Open Admin -> Orders and check new 'Pending' orders first.",
      "Click the order to verify items, customer phone number, fulfillment type (Delivery vs Showroom Pickup), and COD total.",
      "Confirm stock availability in the showroom, then mark the order 'Confirmed'.",
      "Update status step-by-step: Confirmed -> Dispatched -> Out for Delivery -> Delivered.",
      "For Cash on Delivery (COD) orders, mark payment as 'Paid / Collected' once cash is received so Analytics updates COD Collections accurately.",
    ],
    tips: [
      "If a customer cancels an order, use the Cancel status — stock is restored automatically exactly once and never double-restored.",
    ],
  },
  {
    id: "delivery-pickup",
    number: 4,
    title: "Delivery Areas, Porter Charges & Showroom Pickup",
    audience: "Owner & Manager",
    adminPath: "/admin/delivery",
    summary:
      "Control which PIN codes Gonal delivers to (Sakoli, Bhandara, Nagpur, and nearby areas), configure Porter charges, and manage free showroom pickup.",
    steps: [
      "Open Admin -> Delivery & Pickup to add or edit delivery zones and attach 6-digit PIN codes to each zone.",
      "Set a standard Porter delivery charge per zone. For unusually heavy appliances, optionally set a Product-Specific delivery charge inside Admin -> Products.",
      "If Porter's actual quote for a specific order differs, open that order in Admin -> Orders and enter a Custom Delivery Charge override.",
      "For 'Showroom Pickup' orders (delivery charge is always ₹0), you do not need to assign a delivery person — mark it 'Ready for Collection' when packed, and 'Collected' once handed over at Sakoli showroom.",
      "If delivery fails (customer unavailable / locked house), mark 'Delivery Failed' with a short note so follow-up is clear.",
    ],
    tips: [
      "PIN codes not listed in any active zone will tell the customer delivery is not auto-configured and invite them to contact Gonal or choose Free Showroom Pickup.",
    ],
  },
  {
    id: "invoices",
    number: 5,
    title: "Generating Retail Bills, GST Invoices & Credit Notes",
    audience: "Owner & Manager",
    adminPath: "/admin/billing",
    summary:
      "Issue sequential, tamper-proof A4 PDF bills for online orders and create Credit Notes if a billed order is cancelled or returned.",
    steps: [
      "Gonal starts in 'Unregistered Retail Bill (No GST)' mode by default until you enter a verified GSTIN and explicitly switch modes in Admin -> Billing & Invoices -> Settings.",
      "Open Admin -> Orders -> [Order] (or Admin -> Billing & Invoices) and click 'Generate Invoice' (1-click).",
      "Download the A4 PDF or open Print View to hand a copy to the customer. Customers and verified guests can also download their issued PDF from their order tracking page.",
      "Issued invoices are permanently locked (immutable) for accounting safety. If an order is cancelled or returned after billing, click 'Issue Credit Note' instead of editing the original bill.",
    ],
    tips: [
      "Never switch to Regular GST or Composition GST mode until your CA confirms your GSTIN, legal address, and HSN/SAC tax rates.",
    ],
  },
  {
    id: "returns-warranty",
    number: 6,
    title: "Returns, Replacements, Manual Refunds & Warranty",
    audience: "Owner & Manager",
    adminPath: "/admin/operations",
    summary:
      "Review customer return/replacement requests, track manual refunds safely, and manage product warranties.",
    steps: [
      "Open Admin -> Operations & Care to see pending Return/Replacement requests and Warranty Claims.",
      "Inspect customer-uploaded photos (stored privately and opened via temporary secure links) and approve, reject, or request more info.",
      "Follow the status flow: Requested -> Under Review -> Approved -> Return Pending -> Received -> Resolved.",
      "When a returned unit is received back in sellable condition, mark it restocked — the inventory ledger records it exactly once.",
      "Record manual refund status (Cash / Bank Transfer / UPI done offline) — the system prevents total refunds from ever exceeding the order total.",
      "Check the Warranty tab to search records by order number, invoice number, product, or customer and update warranty claim status.",
    ],
    tips: [
      "Default return window is 7 days from delivery/pickup, configurable in Billing Settings and per product.",
    ],
  },
  {
    id: "support-service",
    number: 7,
    title: "Installation Requests & Customer Support Tickets",
    audience: "All Staff",
    adminPath: "/admin/operations",
    summary:
      "Schedule appliance installations/demos and reply to customer or guest complaints in one inbox.",
    steps: [
      "Open Admin -> Operations & Care -> Installations to view requested dates, slots, and customer addresses.",
      "Assign a technician name/phone and move status: Requested -> Scheduled -> Assigned -> In Progress -> Completed.",
      "Open the Support Tickets tab to answer both registered customers and guest shoppers (who submit tickets at /support).",
      "Use 'Customer Reply' for messages the customer can see, and 'Internal Staff Note' for private showroom notes (customers can never view internal notes).",
      "Close tickets once the issue is resolved.",
    ],
  },
  {
    id: "analytics",
    number: 8,
    title: "Reviewing Business Analytics & Exports",
    audience: "Owner & Manager",
    adminPath: "/admin/analytics",
    summary:
      "Track net sales, category/brand performance, COD collections, and showroom vs online volume.",
    steps: [
      "Open Admin -> Analytics & BI and pick a period (Today, This Week, This Month, This Year, or Custom Date Range).",
      "Review Gross Product Sales, Discounts, Delivery Charges, and Net Order Value (cancelled orders are automatically excluded from completed sales).",
      "Check COD Collected vs Outstanding COD to reconcile cash held by delivery staff.",
      "Compare Online Sales vs Quick In-Store Sales in the Inventory section.",
      "Click Export CSV or Export Excel (Owner/Manager only) to share monthly summaries with your accountant.",
    ],
    tips: [
      "Revenue is not net profit — operating rent, staff salaries, electricity, and taxes are outside the storefront dashboard.",
    ],
  },
  {
    id: "staff-access",
    number: 9,
    title: "Managing Staff & Manager Access",
    audience: "Owner",
    adminPath: "/admin",
    summary:
      "Understand the three admin roles so showroom staff only see what they need while sensitive exports stay Owner-only.",
    steps: [
      "Owner: Full access — products, orders, billing settings, analytics, system health, backup exports, and role changes.",
      "Manager: Operational access — products, orders, billing, operations, analytics, and system health (cannot download Owner-only backups or prune logs).",
      "Staff: Counter & fulfillment access — orders, Quick In-Store Sale, inventory check, operations replies (cannot view Analytics exports, Billing settings, or System Health).",
      "To add or remove a staff member's role safely, create their Supabase Auth user and assign/remove their role row in `public.user_roles` via Supabase Dashboard -> Table Editor.",
      "If a staff member leaves Gonal, remove their `user_roles` entry and revoke/delete their login immediately.",
    ],
  },
  {
    id: "health-notifications",
    number: 10,
    title: "System Health, Failed Notifications & Errors",
    audience: "Owner & Manager",
    adminPath: "/admin/system-health",
    summary:
      "Check website, database, and storage connectivity and clear failed background operations.",
    steps: [
      "Open Admin -> System Health and click 'Run Health Check' to test live Database and Storage connectivity.",
      "If 'Failed Notifications' is above 0, click Notifications -> Logs -> Failed and click Retry once the issue is fixed. (Note: While Sandbox Mode is active, ₹0 is spent and no live WhatsApp/email messages are sent.)",
      "If 'Failed Invoices' is above 0, click Billing & Invoices to see the reason and retry generating the bill.",
      "Review 'Recent Server Error Logs' (all customer phone numbers and emails are automatically masked). Once fixed, click 'Mark Resolved'.",
      "Optional Free Uptime Monitor: Point a free UptimeRobot monitor (every 15 min) at `https://gonalagencies.vercel.app/api/health` to get instant outage emails AND keep Supabase Free from auto-pausing after 7 idle days.",
    ],
  },
  {
    id: "backups-recovery",
    number: 11,
    title: "Backups, Restoration & Emergency Rollback",
    audience: "Owner",
    adminPath: "/admin/system-health",
    summary:
      "Protect Gonal's business data at ₹0/month on Supabase Free and know how to roll back a faulty website update in under 60 seconds.",
    steps: [
      "Understand Free-Plan Limits: Supabase Free does NOT include automated daily backups or Point-in-Time Recovery (PITR), and projects pause after 7 days of zero traffic. Automated daily DB backups require Supabase Pro ($25/mo), and even Pro does NOT back up Storage image buckets.",
      "Weekly 30-Second Snapshot: Every Sunday, open Admin -> System Health -> click 'Download JSON Snapshot' and save the file to Google Drive. Remember: this covers 34 business tables (good for records/accounting), NOT database schema, Auth passwords, or image files.",
      "Monthly Full Database Backup (pg_dump): From the store PC, run `scripts/backup-db.ps1` with your Supabase DB connection URI to save a complete `.sql` dump + `.sha256` checksum.",
      "Monthly Storage Media Backup: Run `node scripts/backup-storage.mjs` to download all files from `product-images`, `brand-assets`, `homepage-media`, and `support-attachments` plus a `manifest.json`.",
      "Verify Every Backup: Run `node scripts/verify-backup-integrity.mjs <file>` to confirm the SHA-256 hash matches (`status: PASS`) before relying on a backup.",
      "Emergency Website Rollback (< 60s): If a new website update ever breaks something, open Vercel Dashboard -> Gonal project -> Deployments -> pick the last working deployment -> click 'Promote to Production'. Failed builds never replace the live site automatically.",
    ],
    tips: [
      "Never test a database restore directly on the live production Supabase project. Always restore into a separate free staging Supabase project or local Postgres first, inspect the rows, and only then recover needed records.",
    ],
  },
];
