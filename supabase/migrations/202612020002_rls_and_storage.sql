-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — HARDENED RLS POLICIES & STORAGE BUCKETS
-- Run immediately after 202612020001_initial_schema.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Zero-argument auth.uid() RBAC helpers
-- Never accepts arbitrary UUIDs from callers, preventing admin UUID enumeration.
-- ----------------------------------------------------------------------------
create or replace function public.current_user_has_any_role(role_names text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid()
      and r.name = any(role_names)
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_has_any_role(array['owner', 'manager', 'staff']);
$$;

create or replace function public.is_owner_or_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_has_any_role(array['owner', 'manager']);
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_has_any_role(array['owner']);
$$;

-- Restrict helper execution cleanly
revoke all on function public.current_user_has_any_role(text[]) from public;
grant execute on function public.current_user_has_any_role(text[]) to anon, authenticated, service_role;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
revoke all on function public.is_owner_or_manager() from public;
grant execute on function public.is_owner_or_manager() to anon, authenticated, service_role;
revoke all on function public.is_owner() from public;
grant execute on function public.is_owner() to anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Column-level safeguard: hide unpublished theme_draft from anonymous callers
-- ----------------------------------------------------------------------------
revoke select on public.store_settings from anon;
grant select (
  id,
  store_name,
  store_description,
  logo_light_url,
  logo_dark_url,
  favicon_url,
  contact_phone,
  whatsapp_number,
  contact_email,
  showroom_address,
  opening_hours,
  social_links,
  theme_active_preset_id,
  theme_published,
  theme_version,
  theme_published_at,
  updated_at
) on public.store_settings to anon;

-- ----------------------------------------------------------------------------
-- 1. PROFILES, ROLES, USER_ROLES
-- ----------------------------------------------------------------------------
create policy "Users view own profile; admins view all"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "Users update own profile without spoofing email"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', email))
  );

create policy "Admins view roles"
  on public.roles for select
  using (public.is_admin());

create policy "Users view own roles; owners and managers view all"
  on public.user_roles for select
  using (auth.uid() = user_id or public.is_owner_or_manager());

create policy "Owners insert user_roles"
  on public.user_roles for insert
  with check (public.is_owner());

create policy "Owners delete user_roles"
  on public.user_roles for delete
  using (public.is_owner());

-- ----------------------------------------------------------------------------
-- 2. CATEGORIES, SUBCATEGORIES, BRANDS
-- Explicit INSERT/UPDATE/DELETE policies avoid redundant dual SELECT evaluation
-- ----------------------------------------------------------------------------
create policy "Public read active categories; admins read all"
  on public.categories for select
  using (is_active = true or public.is_admin());

create policy "Managers and owners insert categories"
  on public.categories for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update categories"
  on public.categories for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete categories"
  on public.categories for delete
  using (public.is_owner_or_manager());

create policy "Public read active subcategories; admins read all"
  on public.subcategories for select
  using (is_active = true or public.is_admin());

create policy "Managers and owners insert subcategories"
  on public.subcategories for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update subcategories"
  on public.subcategories for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete subcategories"
  on public.subcategories for delete
  using (public.is_owner_or_manager());

create policy "Public read active brands; admins read all"
  on public.brands for select
  using (is_active = true or public.is_admin());

create policy "Managers and owners insert brands"
  on public.brands for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update brands"
  on public.brands for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete brands"
  on public.brands for delete
  using (public.is_owner_or_manager());

-- ----------------------------------------------------------------------------
-- 3. PRODUCTS, IMAGES, SPECS, INVENTORY
-- ----------------------------------------------------------------------------
create policy "Public read published products; admins read all"
  on public.products for select
  using (status = 'published' or public.is_admin());

create policy "Managers and owners insert products"
  on public.products for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update products"
  on public.products for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete products"
  on public.products for delete
  using (public.is_owner_or_manager());

create policy "Public read images of published products; admins read all"
  on public.product_images for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_images.product_id and p.status = 'published'
    )
  );

create policy "Managers and owners insert product images"
  on public.product_images for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update product images"
  on public.product_images for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete product images"
  on public.product_images for delete
  using (public.is_owner_or_manager());

create policy "Public read specs of published products; admins read all"
  on public.product_specifications for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_specifications.product_id and p.status = 'published'
    )
  );

create policy "Managers and owners insert product specifications"
  on public.product_specifications for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update product specifications"
  on public.product_specifications for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete product specifications"
  on public.product_specifications for delete
  using (public.is_owner_or_manager());

create policy "Public read inventory for published products; admins read all"
  on public.inventory for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = inventory.product_id and p.status = 'published'
    )
  );

create policy "Admins update inventory"
  on public.inventory for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins read inventory movements"
  on public.inventory_movements for select
  using (public.is_admin());

create policy "Admins log inventory movements"
  on public.inventory_movements for insert
  with check (public.is_admin() and (actor_id is null or actor_id = auth.uid()));

-- ----------------------------------------------------------------------------
-- 4. CARTS, WISHLISTS, ADDRESSES (Strictly user-scoped)
-- ----------------------------------------------------------------------------
create policy "Users manage own cart"
  on public.carts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own cart items"
  on public.cart_items for all
  using (
    exists (
      select 1 from public.carts c
      where c.id = cart_items.cart_id and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.carts c
      where c.id = cart_items.cart_id and c.user_id = auth.uid()
    )
  );

create policy "Users manage own wishlist"
  on public.wishlists for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users view own addresses; admins view all"
  on public.addresses for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Users insert own addresses"
  on public.addresses for insert
  with check (auth.uid() = user_id);

create policy "Users update own addresses"
  on public.addresses for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete own addresses"
  on public.addresses for delete
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 5. COUPONS, ORDERS, PAYMENTS (Server-authoritative checkout & validation)
-- ----------------------------------------------------------------------------
-- Coupons are validated strictly server-side at checkout; never publicly enumerable
create policy "Admins read coupons"
  on public.coupons for select
  using (public.is_admin());

create policy "Managers and owners insert coupons"
  on public.coupons for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update coupons"
  on public.coupons for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete coupons"
  on public.coupons for delete
  using (public.is_owner_or_manager());

create policy "Users view own orders; admins view all"
  on public.orders for select
  using (auth.uid() = user_id or public.is_admin());

-- Direct order updates restricted to owner/manager; staff fulfillment uses server RPC
create policy "Managers and owners update orders"
  on public.orders for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Users view own order items; admins view all"
  on public.order_items for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and o.user_id = auth.uid()
    )
  );

create policy "Users view own order status history; admins view all"
  on public.order_status_history for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_status_history.order_id and o.user_id = auth.uid()
    )
  );

create policy "Admins insert order status history"
  on public.order_status_history for insert
  with check (public.is_admin() and (actor_id is null or actor_id = auth.uid()));

create policy "Users view own payments; admins view all"
  on public.payments for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = payments.order_id and o.user_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 6. STORE SETTINGS, BANNERS, HOMEPAGE SECTIONS, AUDIT LOGS
-- ----------------------------------------------------------------------------
create policy "Public read store settings"
  on public.store_settings for select
  using (true);

create policy "Managers and owners update store settings"
  on public.store_settings for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Public read active banners; admins read all"
  on public.banners for select
  using (is_active = true or public.is_admin());

create policy "Managers and owners insert banners"
  on public.banners for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update banners"
  on public.banners for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete banners"
  on public.banners for delete
  using (public.is_owner_or_manager());

create policy "Public read homepage sections"
  on public.homepage_sections for select
  using (true);

create policy "Managers and owners insert homepage sections"
  on public.homepage_sections for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update homepage sections"
  on public.homepage_sections for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete homepage sections"
  on public.homepage_sections for delete
  using (public.is_owner_or_manager());

-- Audit logs are strictly append-only and bind actor_id to the signed-in admin
create policy "Owners and managers read audit logs"
  on public.audit_logs for select
  using (public.is_owner_or_manager());

create policy "Admins append own audit logs"
  on public.audit_logs for insert
  with check (public.is_admin() and actor_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 7. SUPABASE STORAGE BUCKETS & POLICIES (5MB max, raster image MIME allowlist)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('store-branding', 'store-branding', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/x-icon']),
  ('banners', 'banners', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

create policy "Public read storefront media buckets"
  on storage.objects for select
  using (bucket_id in ('product-images', 'store-branding', 'banners'));

create policy "Managers and owners upload storefront media"
  on storage.objects for insert
  with check (
    bucket_id in ('product-images', 'store-branding', 'banners')
    and public.is_owner_or_manager()
  );

create policy "Managers and owners update storefront media"
  on storage.objects for update
  using (
    bucket_id in ('product-images', 'store-branding', 'banners')
    and public.is_owner_or_manager()
  )
  with check (
    bucket_id in ('product-images', 'store-branding', 'banners')
    and public.is_owner_or_manager()
  );

create policy "Managers and owners delete storefront media"
  on storage.objects for delete
  using (
    bucket_id in ('product-images', 'store-branding', 'banners')
    and public.is_owner_or_manager()
  );
