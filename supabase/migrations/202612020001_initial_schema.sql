-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — INITIAL PRODUCTION SCHEMA (PostgreSQL / Supabase)
-- Recommended Supabase Region: ap-south-1 (Mumbai)
-- All tables enable Row Level Security immediately; policies are applied in
-- 202612020002_rls_and_storage.sql.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Shared trigger function for updated_at timestamps
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. PROFILES, ROLES & RBAC
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name in ('owner', 'manager', 'staff', 'customer')),
  description text not null,
  permissions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.roles enable row level security;

create table if not exists public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete restrict,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role_id)
);

alter table public.user_roles enable row level security;

create index if not exists idx_user_roles_user_id on public.user_roles(user_id);

-- Seed canonical roles
insert into public.roles (name, description, permissions) values
  ('owner', 'Store owner with full administrative control', '["*"]'::jsonb),
  ('manager', 'Store manager with catalog, order, homepage, and theme permissions', '["catalog:*","orders:*","customers:read","homepage:*","theme:*","promotions:*","analytics:read"]'::jsonb),
  ('staff', 'Showroom staff with order fulfillment and inventory read/update access', '["orders:read","orders:fulfill","inventory:read","catalog:read"]'::jsonb),
  ('customer', 'Registered retail customer', '["self:*"]'::jsonb)
on conflict (name) do nothing;

-- Auto-create profile + default customer role when a new auth user signs up
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  customer_role_id uuid;
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;

  select id into customer_role_id from public.roles where name = 'customer' limit 1;
  if customer_role_id is not null then
    insert into public.user_roles (user_id, role_id)
    values (new.id, customer_role_id)
    on conflict do nothing;
  end if;

  return new;
end;
$$;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ============================================================================
-- 2. CATEGORIES, SUBCATEGORIES & BRANDS
-- ============================================================================
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  tagline text,
  description text,
  image_url text,
  icon_key text not null default 'appliance',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.categories enable row level security;

create index if not exists idx_categories_active_sort on public.categories(is_active, sort_order);

create or replace trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create table if not exists public.subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null,
  slug text not null unique,
  description text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subcategories enable row level security;

create index if not exists idx_subcategories_category_id on public.subcategories(category_id, is_active, sort_order);

create or replace trigger trg_subcategories_updated_at
  before update on public.subcategories
  for each row execute function public.set_updated_at();

create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  monogram text not null default 'BR',
  category_focus text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.brands enable row level security;

create index if not exists idx_brands_active_sort on public.brands(is_active, sort_order);

create or replace trigger trg_brands_updated_at
  before update on public.brands
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. PRODUCTS, IMAGES, SPECIFICATIONS & INVENTORY
-- ============================================================================
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  brand_id uuid references public.brands(id) on delete restrict,
  brand_name_snapshot text not null default '',
  model_number text,
  sku text not null unique,
  category_id uuid not null references public.categories(id) on delete restrict,
  subcategory_id uuid references public.subcategories(id) on delete restrict,
  selling_price numeric(12, 2) not null check (selling_price >= 0),
  mrp numeric(12, 2) not null check (mrp >= selling_price),
  short_description text,
  description text,
  warranty_summary text,
  delivery_info text,
  installation_info text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  is_featured boolean not null default false,
  is_bestseller boolean not null default false,
  is_new_arrival boolean not null default false,
  is_clearance boolean not null default false,
  search_vector tsvector generated always as (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(brand_name_snapshot, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(model_number, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(sku, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(short_description, '') || ' ' || coalesce(description, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products enable row level security;

create index if not exists idx_products_status_category on public.products(status, category_id);
create index if not exists idx_products_subcategory on public.products(subcategory_id);
create index if not exists idx_products_brand on public.products(brand_id);
create index if not exists idx_products_flags on public.products(status, is_featured, is_bestseller, is_new_arrival, is_clearance);
create index if not exists idx_products_price on public.products(selling_price);
create index if not exists idx_products_search_vector on public.products using gin(search_vector);

create or replace trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  url text not null,
  alt_text text,
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.product_images enable row level security;

create index if not exists idx_product_images_product on public.product_images(product_id, sort_order);

create table if not exists public.product_specifications (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  spec_group text not null default 'General',
  spec_key text not null,
  spec_value text not null,
  is_highlight boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.product_specifications enable row level security;

create index if not exists idx_product_specs_product on public.product_specifications(product_id, sort_order);

create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.products(id) on delete cascade,
  stock_qty integer not null default 0 check (stock_qty >= 0),
  reserved_qty integer not null default 0 check (reserved_qty >= 0),
  low_stock_threshold integer not null default 3 check (low_stock_threshold >= 0),
  allow_backorder boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.inventory enable row level security;

create or replace trigger trg_inventory_updated_at
  before update on public.inventory
  for each row execute function public.set_updated_at();

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  delta integer not null,
  reason text not null,
  reference_id uuid,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.inventory_movements enable row level security;

create index if not exists idx_inventory_movements_product on public.inventory_movements(product_id, created_at desc);

-- Auto-create an inventory row when a product is created
create or replace function public.handle_new_product_inventory()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.inventory (product_id, stock_qty)
  values (new.id, 0)
  on conflict (product_id) do nothing;
  return new;
end;
$$;

create or replace trigger on_product_created_inventory
  after insert on public.products
  for each row execute function public.handle_new_product_inventory();

-- ============================================================================
-- 4. CARTS, WISHLISTS & CUSTOMER ADDRESSES
-- ============================================================================
create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.carts enable row level security;

create or replace trigger trg_carts_updated_at
  before update on public.carts
  for each row execute function public.set_updated_at();

create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null check (quantity > 0 and quantity <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, product_id)
);

alter table public.cart_items enable row level security;

create index if not exists idx_cart_items_cart on public.cart_items(cart_id);

create or replace trigger trg_cart_items_updated_at
  before update on public.cart_items
  for each row execute function public.set_updated_at();

create table if not exists public.wishlists (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

alter table public.wishlists enable row level security;

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'Home',
  recipient_name text not null,
  phone text not null,
  line1 text not null,
  line2 text,
  landmark text,
  city text not null,
  state text not null,
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.addresses enable row level security;

create index if not exists idx_addresses_user on public.addresses(user_id);

create or replace trigger trg_addresses_updated_at
  before update on public.addresses
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 5. COUPONS, ORDERS, ORDER ITEMS & PAYMENTS
-- ============================================================================
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  discount_type text not null check (discount_type in ('percent', 'flat')),
  discount_value numeric(12, 2) not null check (discount_value > 0),
  min_order_amount numeric(12, 2) not null default 0 check (min_order_amount >= 0),
  max_discount numeric(12, 2) check (max_discount is null or max_discount > 0),
  usage_limit integer check (usage_limit is null or usage_limit > 0),
  used_count integer not null default 0 check (used_count >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.coupons enable row level security;

create or replace trigger trg_coupons_updated_at
  before update on public.coupons
  for each row execute function public.set_updated_at();

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  shipping_address_snapshot jsonb not null,
  coupon_id uuid references public.coupons(id) on delete set null,
  coupon_code_snapshot text,
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0),
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  payment_method text not null check (payment_method in ('upi', 'card', 'cod')),
  payment_status text not null default 'unpaid' check (
    payment_status in ('unpaid', 'pending', 'paid', 'failed', 'refunded', 'partial_refund')
  ),
  order_status text not null default 'placed' check (
    order_status in (
      'placed',
      'confirmed',
      'processing',
      'dispatched',
      'out_for_delivery',
      'delivered',
      'cancelled',
      'delivery_failed',
      'return_requested',
      'returned',
      'refunded'
    )
  ),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders enable row level security;

create index if not exists idx_orders_user on public.orders(user_id, created_at desc);
create index if not exists idx_orders_status on public.orders(order_status, created_at desc);

create or replace trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_title_snapshot text not null,
  sku_snapshot text not null,
  image_url_snapshot text,
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  unit_mrp numeric(12, 2) not null check (unit_mrp >= unit_price),
  quantity integer not null check (quantity > 0),
  line_total numeric(12, 2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

alter table public.order_items enable row level security;

create index if not exists idx_order_items_order on public.order_items(order_id);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.order_status_history enable row level security;

create index if not exists idx_order_status_history_order on public.order_status_history(order_id, created_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null check (provider in ('razorpay', 'cod', 'manual')),
  provider_order_id text,
  provider_payment_id text unique,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'INR',
  status text not null default 'created' check (
    status in ('created', 'authorized', 'captured', 'failed', 'refunded')
  ),
  verified_at timestamptz,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.payments enable row level security;

create index if not exists idx_payments_order on public.payments(order_id);

create or replace trigger trg_payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 6. STORE SETTINGS (BRANDING + THEME STUDIO), BANNERS, HOMEPAGE CMS & AUDIT
-- ============================================================================
create table if not exists public.store_settings (
  id integer primary key check (id = 1),
  store_name text not null default 'Gonal',
  store_description text,
  logo_light_url text,
  logo_dark_url text,
  favicon_url text,
  contact_phone text,
  whatsapp_number text,
  contact_email text,
  showroom_address text,
  opening_hours text,
  social_links jsonb not null default '{}'::jsonb,
  theme_active_preset_id text default 'gonal-indigo-copper',
  theme_draft jsonb,
  theme_published jsonb,
  theme_version integer not null default 1,
  theme_published_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.store_settings enable row level security;

create or replace trigger trg_store_settings_updated_at
  before update on public.store_settings
  for each row execute function public.set_updated_at();

insert into public.store_settings (id, store_name)
values (1, 'Gonal')
on conflict (id) do nothing;

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  placement text not null check (placement in ('hero', 'special_offer', 'seasonal')),
  eyebrow text,
  headline text not null,
  subheadline text,
  cta_label text,
  cta_href text,
  secondary_cta_label text,
  secondary_cta_href text,
  desktop_image_url text,
  mobile_image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.banners enable row level security;

create index if not exists idx_banners_placement_active on public.banners(placement, is_active, sort_order);

create or replace trigger trg_banners_updated_at
  before update on public.banners
  for each row execute function public.set_updated_at();

create table if not exists public.homepage_sections (
  id uuid primary key default gen_random_uuid(),
  section_key text not null unique,
  title text not null,
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.homepage_sections enable row level security;

create or replace trigger trg_homepage_sections_updated_at
  before update on public.homepage_sections
  for each row execute function public.set_updated_at();

insert into public.homepage_sections (section_key, title, sort_order, is_visible) values
  ('hero', 'Promotional Hero', 1, true),
  ('categories', 'Shop by Category', 2, true),
  ('bestsellers', 'Bestselling Appliances', 3, true),
  ('special_offers', 'Special Offers', 4, true),
  ('new_arrivals', 'New Arrivals', 5, true),
  ('brands', 'Shop by Brand', 6, true),
  ('featured_showcase', 'Featured Product Showcase', 7, true),
  ('seasonal_promotions', 'Seasonal Promotions', 8, true),
  ('why_gonal', 'Why Shop at Gonal?', 9, true)
on conflict (section_key) do nothing;

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

alter table public.audit_logs enable row level security;

create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_entity on public.audit_logs(entity_type, entity_id);
