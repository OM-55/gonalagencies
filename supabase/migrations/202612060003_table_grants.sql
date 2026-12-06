-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — LEAST-PRIVILEGE TABLE GRANTS
-- Run after 202612020001_initial_schema.sql and 202612020002_rls_and_storage.sql.
--
-- PostgreSQL enforces table-level GRANT privileges BEFORE evaluating RLS.
-- Every grant below strictly mirrors the existing RLS policies (no GRANT ALL,
-- no RLS weakening, no write grants on append-only or server-only tables).
-- ============================================================================

grant usage on schema public to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. ANON (Public Storefront — Read-Only Catalog & CMS; zero PII/orders/coupons)
-- Note: store_settings already has column-level SELECT for anon (excluding theme_draft).
-- ----------------------------------------------------------------------------
grant select on
  public.categories,
  public.subcategories,
  public.brands,
  public.products,
  public.product_images,
  public.product_specifications,
  public.inventory,
  public.banners,
  public.homepage_sections
to anon;

-- ----------------------------------------------------------------------------
-- 2. AUTHENTICATED — Exact per-table least-privilege grants matching RLS
-- ----------------------------------------------------------------------------
-- Profiles, Roles & RBAC
grant select, update on public.profiles to authenticated;
grant select on public.roles to authenticated;
grant select, insert, delete on public.user_roles to authenticated;

-- Catalog, Brands, CMS & Coupons (writes gated by is_owner_or_manager() RLS)
grant select, insert, update, delete on
  public.categories,
  public.subcategories,
  public.brands,
  public.products,
  public.product_images,
  public.product_specifications,
  public.coupons,
  public.banners,
  public.homepage_sections
to authenticated;

-- Inventory (INSERT is trigger-only; movements are append-only)
grant select, update on public.inventory to authenticated;
grant select, insert on public.inventory_movements to authenticated;

-- Customer Cart, Wishlist & Addresses (strictly auth.uid() = user_id RLS)
grant select, insert, update, delete on
  public.carts,
  public.cart_items,
  public.wishlists,
  public.addresses
to authenticated;

-- Orders & Payments (checkout INSERT & payment writes stay strictly service_role)
grant select, update on public.orders to authenticated;
grant select on public.order_items, public.payments to authenticated;
grant select, insert on public.order_status_history to authenticated;

-- Store Settings & Append-Only Audit Logs (no UPDATE/DELETE on audit_logs)
grant select, update on public.store_settings to authenticated;
grant select, insert on public.audit_logs to authenticated;
