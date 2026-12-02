-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — ROW LEVEL SECURITY (RLS) & STORAGE POLICIES
-- Run immediately after 202612020001_initial_schema.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Security-definer RBAC helpers (avoid recursive RLS policy lookups)
-- ----------------------------------------------------------------------------
create or replace function public.has_any_role(uid uuid, role_names text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = uid
      and r.name = any(role_names)
  );
$$;

create or replace function public.is_admin(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_any_role(uid, array['owner', 'manager', 'staff']);
$$;

create or replace function public.is_owner_or_manager(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_any_role(uid, array['owner', 'manager']);
$$;

create or replace function public.is_owner(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_any_role(uid, array['owner']);
$$;

-- ----------------------------------------------------------------------------
-- Enable RLS on EVERY table
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.user_roles enable row level security;
alter table public.categories enable row level security;
alter table public.subcategories enable row level security;
alter table public.brands enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_specifications enable row level security;
alter table public.inventory enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlists enable row level security;
alter table public.addresses enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.payments enable row level security;
alter table public.store_settings enable row level security;
alter table public.banners enable row level security;
alter table public.homepage_sections enable row level security;
alter table public.audit_logs enable row level security;

-- ----------------------------------------------------------------------------
-- 1. PROFILES, ROLES, USER_ROLES
-- ----------------------------------------------------------------------------
create policy "Users view own profile; admins view all"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin(auth.uid()));

create policy "Users update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Admins view roles"
  on public.roles for select
  using (public.is_admin(auth.uid()));

create policy "Users view own roles; owners manage user_roles"
  on public.user_roles for select
  using (auth.uid() = user_id or public.is_owner_or_manager(auth.uid()));

create policy "Owners insert user_roles"
  on public.user_roles for insert
  with check (public.is_owner(auth.uid()));

create policy "Owners delete user_roles"
  on public.user_roles for delete
  using (public.is_owner(auth.uid()));

-- ----------------------------------------------------------------------------
-- 2. CATEGORIES, SUBCATEGORIES, BRANDS (Public read active; Manager/Owner write)
-- ----------------------------------------------------------------------------
create policy "Public read active categories; admins read all"
  on public.categories for select
  using (is_active = true or public.is_admin(auth.uid()));

create policy "Managers and owners manage categories"
  on public.categories for all
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

create policy "Public read active subcategories; admins read all"
  on public.subcategories for select
  using (is_active = true or public.is_admin(auth.uid()));

create policy "Managers and owners manage subcategories"
  on public.subcategories for all
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

create policy "Public read active brands; admins read all"
  on public.brands for select
  using (is_active = true or public.is_admin(auth.uid()));

create policy "Managers and owners manage brands"
  on public.brands for all
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

-- ----------------------------------------------------------------------------
-- 3. PRODUCTS, IMAGES, SPECS, INVENTORY
-- ----------------------------------------------------------------------------
create policy "Public read published products; admins read all"
  on public.products for select
  using (status = 'published' or public.is_admin(auth.uid()));

create policy "Managers and owners manage products"
  on public.products for all
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

create policy "Public read images of published products; admins read all"
  on public.product_images for select
  using (
    public.is_admin(auth.uid())
    or exists (
      select 1 from public.products p
      where p.id = product_images.product_id and p.status = 'published'
    )
  );

create policy "Managers and owners manage product images"
  on public.product_images for all
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

create policy "Public read specs of published products; admins read all"
  on public.product_specifications for select
  using (
    public.is_admin(auth.uid())
    or exists (
      select 1 from public.products p
      where p.id = product_specifications.product_id and p.status = 'published'
    )
  );

create policy "Managers and owners manage product specifications"
  on public.product_specifications for all
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

create policy "Public read inventory for published products; admins read all"
  on public.inventory for select
  using (
    public.is_admin(auth.uid())
    or exists (
      select 1 from public.products p
      where p.id = inventory.product_id and p.status = 'published'
    )
  );

create policy "Admins manage inventory"
  on public.inventory for update
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Admins read and insert inventory movements"
  on public.inventory_movements for select
  using (public.is_admin(auth.uid()));

create policy "Admins log inventory movements"
  on public.inventory_movements for insert
  with check (public.is_admin(auth.uid()));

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

create policy "Users manage own addresses; admins read"
  on public.addresses for select
  using (auth.uid() = user_id or public.is_admin(auth.uid()));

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
-- 5. COUPONS, ORDERS, PAYMENTS (Server-authoritative checkout writes)
-- ----------------------------------------------------------------------------
create policy "Public read active coupons; admins read all"
  on public.coupons for select
  using (is_active = true or public.is_admin(auth.uid()));

create policy "Managers and owners manage coupons"
  on public.coupons for all
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

create policy "Users view own orders; admins view all"
  on public.orders for select
  using (auth.uid() = user_id or public.is_admin(auth.uid()));

create policy "Admins update orders"
  on public.orders for update
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy "Users view own order items; admins view all"
  on public.order_items for select
  using (
    public.is_admin(auth.uid())
    or exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and o.user_id = auth.uid()
    )
  );

create policy "Users view own order status history; admins manage"
  on public.order_status_history for select
  using (
    public.is_admin(auth.uid())
    or exists (
      select 1 from public.orders o
      where o.id = order_status_history.order_id and o.user_id = auth.uid()
    )
  );

create policy "Admins insert order status history"
  on public.order_status_history for insert
  with check (public.is_admin(auth.uid()));

create policy "Users view own payments; admins view all"
  on public.payments for select
  using (
    public.is_admin(auth.uid())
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
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

create policy "Public read active banners; admins read all"
  on public.banners for select
  using (is_active = true or public.is_admin(auth.uid()));

create policy "Managers and owners manage banners"
  on public.banners for all
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

create policy "Public read homepage sections"
  on public.homepage_sections for select
  using (true);

create policy "Managers and owners manage homepage sections"
  on public.homepage_sections for all
  using (public.is_owner_or_manager(auth.uid()))
  with check (public.is_owner_or_manager(auth.uid()));

-- Audit logs are strictly append-only
create policy "Owners and managers read audit logs"
  on public.audit_logs for select
  using (public.is_owner_or_manager(auth.uid()));

create policy "Admins append audit logs"
  on public.audit_logs for insert
  with check (public.is_admin(auth.uid()));

-- ----------------------------------------------------------------------------
-- 7. SUPABASE STORAGE BUCKETS & POLICIES (5MB max, strict image MIME allowlist)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('store-branding', 'store-branding', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/x-icon', 'image/svg+xml']),
  ('banners', 'banners', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

create policy "Public read storefront media buckets"
  on storage.objects for select
  using (bucket_id in ('product-images', 'store-branding', 'banners'));

create policy "Managers and owners upload storefront media"
  on storage.objects for insert
  with check (
    bucket_id in ('product-images', 'store-branding', 'banners')
    and public.is_owner_or_manager(auth.uid())
  );

create policy "Managers and owners update storefront media"
  on storage.objects for update
  using (
    bucket_id in ('product-images', 'store-branding', 'banners')
    and public.is_owner_or_manager(auth.uid())
  );

create policy "Managers and owners delete storefront media"
  on storage.objects for delete
  using (
    bucket_id in ('product-images', 'store-branding', 'banners')
    and public.is_owner_or_manager(auth.uid())
  );
