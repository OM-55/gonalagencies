# Gonal Store Owner & Staff Operations Guide

> Plain-English playbook for operating Gonal's online appliance store alongside the physical showroom in **Sakoli (near Bhandara, Maharashtra)**.
> This document matches the in-admin guide available at **`/admin/guide`**.

---

## 1. Adding & Editing Products *(Owner & Manager — `/admin/products`)*

Add new appliances, update prices or photos, and safely retire old models without erasing sales history.

1. Open **Admin → Products** and click **Add Product**.
2. Enter the product name, model number, brand, category, MRP, and actual GST-inclusive selling price (INR).
3. Upload clear appliance photos (JPG, PNG, or WebP) and add key specifications such as capacity, star rating, and warranty months.
4. Set Status to **Published** so it appears on the website, or **Draft** while preparing.
5. To remove an old model that has past orders or stock history, change its status to **Archived** instead of clicking Delete. Permanent deletion is intentionally blocked on products with history so your records stay accurate.

**Helpful notes:**
- Always verify the MRP is greater than or equal to the Selling Price so discount badges display accurately.
- Configure product-specific warranty duration and return window (default 7 days) inside the product editor.

---

## 2. Managing Stock & Quick In-Store Sales *(All Staff — `/admin/inventory`)*

Keep online stock matched with the Sakoli showroom so customers never order an appliance that was just sold offline.

1. When a walk-in customer buys an appliance at the Sakoli showroom, open **Admin → Inventory & Sale** on your phone or counter PC.
2. Use **Quick In-Store Sale**: search by product name, model, SKU, or brand, confirm the live stock shown, enter quantity and final counter amount, and tap **Confirm Sale**.
3. Online stock deducts immediately without changing the permanent website price, and the sale appears in **In-Store Sales History**.
4. When new stock arrives from a distributor, use **Adjust Stock** with a clear reason (e.g., `New distributor shipment`).
5. Watch the Low-Stock and Out-of-Stock counters on the dashboard so popular items are restocked early.

**Helpful notes:**
- Online orders deduct stock automatically at checkout and restore stock automatically (once only) if cancelled before dispatch.

---

## 3. Processing Online Orders *(All Staff — `/admin/orders`)*

Move each customer or guest order cleanly from Pending to Confirmed, Dispatched, and Delivered.

1. Open **Admin → Orders** and check new **Pending** orders first.
2. Click the order to verify items, customer phone number, fulfillment type (Delivery vs Showroom Pickup), and COD total.
3. Confirm stock availability in the showroom, then mark the order **Confirmed**.
4. Update status step-by-step: **Confirmed → Dispatched → Out for Delivery → Delivered**.
5. For Cash on Delivery (COD) orders, mark payment as **Paid / Collected** once cash is received so Analytics updates COD Collections accurately.

**Helpful notes:**
- If a customer cancels an order, use the **Cancelled** status — stock is restored automatically exactly once and never double-restored.

---

## 4. Delivery Areas, Porter Charges & Showroom Pickup *(Owner & Manager — `/admin/delivery`)*

Control which PIN codes Gonal delivers to (Sakoli, Bhandara, Nagpur, and nearby areas), configure Porter charges, and manage free showroom pickup.

1. Open **Admin → Delivery & Pickup** to add or edit delivery zones and attach 6-digit PIN codes to each zone.
2. Set a standard Porter delivery charge per zone. For unusually heavy appliances, optionally set a Product-Specific delivery charge inside **Admin → Products**.
3. If Porter's actual quote for a specific order differs, open that order in **Admin → Orders** and enter a **Custom Delivery Charge** override.
4. For **Showroom Pickup** orders (delivery charge is always ₹0), you do not need to assign a delivery person — mark it **Ready for Collection** when packed, and **Collected** once handed over at Sakoli showroom.
5. If delivery fails (customer unavailable / locked house), mark **Delivery Failed** with a short note so follow-up is clear.

**Helpful notes:**
- PIN codes not listed in any active zone will tell the customer delivery is not auto-configured and invite them to contact Gonal or choose Free Showroom Pickup.

---

## 5. Generating Retail Bills, GST Invoices & Credit Notes *(Owner & Manager — `/admin/billing`)*

Issue sequential, tamper-proof A4 PDF bills for online orders and create Credit Notes if a billed order is cancelled or returned.

1. Gonal starts in **Unregistered Retail Bill (No GST)** mode by default until you enter a verified GSTIN and explicitly switch modes in **Admin → Billing & Invoices → Settings**.
2. Open **Admin → Orders → [Order]** (or **Admin → Billing & Invoices**) and click **Generate Invoice** (1-click).
3. Download the A4 PDF or open Print View to hand a copy to the customer. Customers and verified guests can also download their issued PDF from their order tracking page.
4. Issued invoices are permanently locked (immutable) for accounting safety. If an order is cancelled or returned after billing, click **Issue Credit Note** instead of editing the original bill.

**Helpful notes:**
- Never switch to Regular GST or Composition GST mode until your CA confirms your GSTIN, legal address, and HSN/SAC tax rates.

---

## 6. Returns, Replacements, Manual Refunds & Warranty *(Owner & Manager — `/admin/operations`)*

Review customer return/replacement requests, track manual refunds safely, and manage product warranties.

1. Open **Admin → Operations & Care** to see pending Return/Replacement requests and Warranty Claims.
2. Inspect customer-uploaded photos (stored privately and opened via temporary secure links) and approve, reject, or request more info.
3. Follow the status flow: **Requested → Under Review → Approved → Return Pending → Received → Resolved**.
4. When a returned unit is received back in sellable condition, mark it restocked — the inventory ledger records it exactly once.
5. Record manual refund status (Cash / Bank Transfer / UPI done offline) — the system prevents total refunds from ever exceeding the order total.
6. Check the **Warranty** tab to search records by order number, invoice number, product, or customer and update warranty claim status.

**Helpful notes:**
- Default return window is 7 days from delivery/pickup, configurable in Billing Settings and per product.

---

## 7. Installation Requests & Customer Support Tickets *(All Staff — `/admin/operations`)*

Schedule appliance installations/demos and reply to customer or guest complaints in one inbox.

1. Open **Admin → Operations & Care → Installations** to view requested dates, slots, and customer addresses.
2. Assign a technician name/phone and move status: **Requested → Scheduled → Assigned → In Progress → Completed**.
3. Open the **Support Tickets** tab to answer both registered customers and guest shoppers (who submit tickets at `/support`).
4. Use **Customer Reply** for messages the customer can see, and **Internal Staff Note** for private showroom notes (customers can never view internal notes).
5. Close tickets once the issue is resolved.

---

## 8. Reviewing Business Analytics & Exports *(Owner & Manager — `/admin/analytics`)*

Track net sales, category/brand performance, COD collections, and showroom vs online volume.

1. Open **Admin → Analytics & BI** and pick a period (Today, This Week, This Month, This Year, or Custom Date Range).
2. Review Gross Product Sales, Discounts, Delivery Charges, and Net Order Value (cancelled orders are automatically excluded from completed sales).
3. Check **COD Collected vs Outstanding COD** to reconcile cash held by delivery staff.
4. Compare **Online Sales vs Quick In-Store Sales** in the Inventory section.
5. Click **Export CSV** or **Export Excel** (Owner/Manager only) to share monthly summaries with your accountant.

**Helpful notes:**
- Revenue is not net profit — operating rent, staff salaries, electricity, and taxes are outside the storefront dashboard.

---

## 9. Managing Staff & Manager Access *(Owner — `/admin`)*

Understand the three admin roles so showroom staff only see what they need while sensitive exports stay Owner-only.

1. **Owner:** Full access — products, orders, billing settings, analytics, system health, backup exports, and role changes.
2. **Manager:** Operational access — products, orders, billing, operations, analytics, and system health (cannot download Owner-only backups or prune logs).
3. **Staff:** Counter & fulfillment access — orders, Quick In-Store Sale, inventory check, operations replies (cannot view Analytics exports, Billing settings, or System Health).
4. To add or remove a staff member's role safely, create their Supabase Auth user and assign/remove their role row in `public.user_roles` via **Supabase Dashboard → Table Editor**.
5. If a staff member leaves Gonal, remove their `user_roles` entry and revoke/delete their login immediately.

---

## 10. System Health, Failed Notifications & Errors *(Owner & Manager — `/admin/system-health`)*

Check website, database, and storage connectivity and clear failed background operations.

1. Open **Admin → System Health** and click **Run Health Check** to test live Database and Storage connectivity.
2. If **Failed Notifications** is above 0, click **Notifications → Logs → Failed** and click **Retry** once the issue is fixed. *(While Sandbox Mode is active, ₹0 is spent and no live WhatsApp/email messages are sent.)*
3. If **Failed Invoices** is above 0, click **Billing & Invoices** to see the reason and retry generating the bill.
4. Review **Recent Server Error Logs** (all customer phone numbers and emails are automatically masked). Once fixed, click **Mark Resolved**.
5. **Optional Free Uptime Monitor:** Point a free UptimeRobot monitor (every 15 minutes) at `https://gonalagencies.vercel.app/api/health` to get instant outage emails AND prevent Supabase Free from pausing after 7 idle days.

---

## 11. Backups, Restoration & Emergency Rollback *(Owner — `/admin/system-health`)*

Protect Gonal's business data at **₹0/month** on Supabase Free and know how to roll back a faulty website update in under 60 seconds.

### Important Supabase Free-Plan Limitations
- **Automated daily database backups:** **NOT included** on Supabase Free (requires Supabase Pro at $25/month).
- **Point-in-Time Recovery (PITR):** **NOT included** on Free or standard Pro (requires Pro + PITR add-on).
- **Storage bucket backups:** Even Supabase Pro DB backups **do NOT include Storage files** (`product-images`, `brand-assets`, `homepage-media`, `support-attachments`).
- **Inactivity pause:** Supabase Free pauses projects after 7 days of zero database traffic (solved for free by pinging `/api/health` via UptimeRobot).

### Zero-Cost Backup Routine
1. **Weekly 30-Second JSON Business Snapshot (Owner-Only):**
   - Open **Admin → System Health** → click **Download JSON Snapshot** (`/api/admin/backup/export`).
   - Save the file (`gonal-data-snapshot-YYYY-MM-DD.json`) in Google Drive or an external drive.
   - *Limitation:* Covers 34 public business tables (great for records/accounting). It does **not** back up database schema/RLS, `auth.users` passwords, or Storage photos.
2. **Monthly Full PostgreSQL Backup (`pg_dump`):**
   ```powershell
   $env:SUPABASE_DB_URL = "postgresql://postgres:<PASSWORD>@db.<PROJECT-REF>.supabase.co:5432/postgres"
   .\scripts\backup-db.ps1 -OutDir ".\backups\db"
   ```
   Produces a complete `.sql` dump (schema + RLS + triggers + functions + data) plus a `.sha256` checksum.
3. **Monthly Storage Media Backup:**
   ```powershell
   $env:NEXT_PUBLIC_SUPABASE_URL = "https://<PROJECT-REF>.supabase.co"
   $env:SUPABASE_SERVICE_ROLE_KEY = "<SERVICE-ROLE-KEY>"
   node .\scripts\backup-storage.mjs ".\backups\storage\2026-12"
   ```
   Downloads all 4 buckets and writes a `manifest.json` with SHA-256 hashes.
4. **Verify Backup Integrity:**
   ```powershell
   node .\scripts\verify-backup-integrity.mjs ".\backups\db\gonal-full-db-<stamp>.sql"
   node .\scripts\verify-backup-integrity.mjs ".\backups\gonal-data-snapshot-<date>.json"
   node .\scripts\verify-backup-integrity.mjs ".\backups\storage\2026-12\manifest.json"
   ```
   Confirm `"status": "PASS"` for each file before relying on it.

### Safe Restoration Procedure
1. **Never restore directly onto your live production database first.**
2. Create a separate temporary/staging PostgreSQL database (or free secondary Supabase project).
3. Restore the verified `.sql` dump into the staging database:
   ```powershell
   psql "$env:STAGING_DB_URL" -f ".\backups\db\gonal-full-db-<stamp>.sql"
   ```
4. Inspect the restored tables (`products`, `orders`, `invoices`, `inventory`) to confirm integrity.
5. Recover either the missing rows (selective export/import) or switch over cleanly once verified.
6. Re-upload any missing Storage images from your verified `backups/storage/` directory into the matching bucket (`product-images`, `brand-assets`, `homepage-media`, or private `support-attachments`).

### Emergency Website Deployment Rollback (< 60 Seconds)
1. Open **Vercel Dashboard** → select the **Gonal** project → click **Deployments**.
2. Locate the previous working Production deployment.
3. Click the **`...`** menu → **Promote to Production**.
4. Vercel switches traffic back within seconds. Note: failed Vercel builds never overwrite the active production site automatically.
