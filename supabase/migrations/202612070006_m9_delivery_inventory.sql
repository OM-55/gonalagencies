-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M9 DELIVERY, PICKUP & INVENTORY MANAGEMENT
-- Migration: 202612070006_m9_delivery_inventory.sql
-- Run after:
--   202612020001_initial_schema.sql
--   202612020002_rls_and_storage.sql
--   202612060003_table_grants.sql
--   202612060004_m5_checkout_atomic.sql
--   202612070005_m6_guest_checkout.sql
--
-- Backward-compatibility & Security Guarantees:
--   1. Strictly additive schema changes on existing tables (`products`,
--      `orders`, `order_items`, `inventory_movements`). Zero destructive drops.
--   2. Reuses existing `public.inventory` and `public.inventory_movements`
--      with IMMEDIATE physical stock deduction on order placement (no duplicate
--      inventory tables).
--   3. Upgraded `create_order_atomic` and `create_guest_order_atomic` add
--      trailing DEFAULT parameters so currently deployed M8 code continues
--      working with zero downtime before M9 app code is deployed.
--   4. Exact-once restocking enforced via `orders.inventory_state` +
--      `orders.restocked_at` + `order_items.stock_deducted_qty`.
--   5. All new tables enable RLS immediately with least-privilege GRANTs.
--   6. All atomic RPCs remain strictly `service_role`-only (`REVOKED` from
--      `public`, `anon`, and `authenticated`).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE COLUMNS ON EXISTING TABLES
-- ----------------------------------------------------------------------------

-- 1a. Product-level delivery scope, product-specific Porter fee override, pickup flag
alter table public.products
  add column if not exists delivery_scope text not null default 'all_serviceable'
    check (delivery_scope in ('all_serviceable', 'local_only', 'pickup_only')),
  add column if not exists custom_delivery_fee numeric(12, 2)
    check (custom_delivery_fee is null or custom_delivery_fee >= 0),
  add column if not exists pickup_eligible boolean not null default true;

-- 1b. Order fulfillment type, pricing source snapshot, and exact-once restock guard
alter table public.orders
  add column if not exists fulfillment_type text not null default 'delivery'
    check (fulfillment_type in ('delivery', 'store_pickup')),
  add column if not exists delivery_pricing_source text not null default 'area_rate'
    check (
      delivery_pricing_source in (
        'pickup',
        'area_rate',
        'area_free_threshold',
        'product_override',
        'custom_order_override'
      )
    ),
  add column if not exists delivery_zone_name text,
  add column if not exists custom_delivery_note text,
  add column if not exists inventory_state text not null default 'deducted'
    check (inventory_state in ('none', 'deducted', 'restocked')),
  add column if not exists restocked_at timestamptz;

-- 1c. Exact deducted stock quantity per line item (accurate even for partial backorders)
alter table public.order_items
  add column if not exists stock_deducted_qty integer not null default 0
    check (stock_deducted_qty >= 0);

-- 1d. Richer audit columns on existing `inventory_movements`
alter table public.inventory_movements
  add column if not exists stock_before integer,
  add column if not exists stock_after integer,
  add column if not exists note text;

-- Safe backfill for pre-M9 orders & order_items
update public.order_items
set stock_deducted_qty = quantity
where stock_deducted_qty = 0;

update public.orders o
set
  inventory_state = 'restocked',
  restocked_at = coalesce(
    (
      select max(im.created_at)
      from public.inventory_movements im
      where im.reference_id = o.id
        and im.reason = 'order_cancelled_restock'
    ),
    o.updated_at
  )
where o.inventory_state = 'deducted'
  and exists (
    select 1
    from public.inventory_movements im
    where im.reference_id = o.id
      and im.reason = 'order_cancelled_restock'
  );

-- ----------------------------------------------------------------------------
-- 2. DELIVERY CONFIGURATION TABLES (ZERO HARDCODED PIN CODES OR PRICES)
-- ----------------------------------------------------------------------------

create table if not exists public.delivery_settings (
  id integer primary key check (id = 1),
  store_pickup_enabled boolean not null default true,
  store_pickup_label text not null default 'Free Showroom Pickup — Gonal, Sakoli',
  store_pickup_address text not null default 'Gonal Showroom, Sakoli (near Bhandara), Maharashtra',
  store_pickup_instructions text not null default 'Bring your order reference number and registered mobile number when collecting from our Sakoli showroom.',
  unlisted_pincode_policy text not null default 'block'
    check (unlisted_pincode_policy in ('block', 'contact_required')),
  unlisted_pincode_message text not null default 'Delivery to this PIN code is not configured yet. Please contact our Sakoli showroom for a Porter delivery quote or choose Free Showroom Pickup.',
  updated_at timestamptz not null default now()
);

alter table public.delivery_settings enable row level security;

create or replace trigger trg_delivery_settings_updated_at
  before update on public.delivery_settings
  for each row execute function public.set_updated_at();

insert into public.delivery_settings (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  zone_type text not null default 'local' check (zone_type in ('local', 'regional')),
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0),
  free_delivery_threshold numeric(12, 2)
    check (free_delivery_threshold is null or free_delivery_threshold >= 0),
  eta_label text not null default '1–3 days',
  cod_allowed boolean not null default true,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.delivery_zones enable row level security;

create index if not exists idx_delivery_zones_active_sort
  on public.delivery_zones(is_active, sort_order);

create or replace trigger trg_delivery_zones_updated_at
  before update on public.delivery_zones
  for each row execute function public.set_updated_at();

create table if not exists public.delivery_pincodes (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.delivery_zones(id) on delete cascade,
  pincode text not null unique check (pincode ~ '^[0-9]{6}$'),
  area_label text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.delivery_pincodes enable row level security;

create index if not exists idx_delivery_pincodes_lookup
  on public.delivery_pincodes(pincode, is_active);

create index if not exists idx_delivery_pincodes_zone
  on public.delivery_pincodes(zone_id);

-- ----------------------------------------------------------------------------
-- 3. ORDER DELIVERY & PICKUP OPERATIONS TABLE (1:1 WITH public.orders)
-- ----------------------------------------------------------------------------

create table if not exists public.order_deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  fulfillment_type text not null default 'delivery'
    check (fulfillment_type in ('delivery', 'store_pickup')),
  delivery_status text not null default 'pending_dispatch'
    check (
      delivery_status in (
        'pending_dispatch',
        'assigned',
        'dispatched',
        'out_for_delivery',
        'delivered',
        'failed_attempt',
        'returned_to_store',
        'awaiting_pickup_prep',
        'ready_for_pickup',
        'picked_up',
        'cancelled'
      )
    ),
  assigned_to_name text,
  assigned_to_phone text,
  dispatch_mode text
    check (
      dispatch_mode is null
      or dispatch_mode in ('porter', 'showroom_vehicle', 'local_courier', 'customer_pickup')
    ),
  tracking_reference text,
  scheduled_date date,
  scheduled_slot text,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  failed_at timestamptz,
  failure_reason text,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.order_deliveries enable row level security;

create index if not exists idx_order_deliveries_status
  on public.order_deliveries(delivery_status, updated_at desc);

create or replace trigger trg_order_deliveries_updated_at
  before update on public.order_deliveries
  for each row execute function public.set_updated_at();

-- Backfill existing orders cleanly so every order has a matching order_deliveries row
insert into public.order_deliveries (order_id, fulfillment_type, delivery_status)
select
  o.id,
  o.fulfillment_type,
  case
    when o.order_status = 'cancelled' then 'cancelled'
    when o.order_status = 'delivered' then
      case when o.fulfillment_type = 'store_pickup' then 'picked_up' else 'delivered' end
    when o.order_status = 'out_for_delivery' then 'out_for_delivery'
    when o.order_status = 'dispatched' then 'dispatched'
    when o.order_status = 'delivery_failed' then 'failed_attempt'
    when o.order_status in ('returned', 'refunded') then 'returned_to_store'
    when o.fulfillment_type = 'store_pickup' then 'awaiting_pickup_prep'
    else 'pending_dispatch'
  end
from public.orders o
on conflict (order_id) do nothing;

-- ----------------------------------------------------------------------------
-- 4. PHYSICAL SHOWROOM QUICK IN-STORE SALES TABLE
-- ----------------------------------------------------------------------------

create table if not exists public.in_store_sales (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  product_title_snapshot text not null,
  sku_snapshot text not null,
  brand_name_snapshot text not null default '',
  quantity integer not null check (quantity > 0 and quantity <= 100),
  catalogue_unit_price numeric(12, 2) not null check (catalogue_unit_price >= 0),
  sale_amount numeric(12, 2) not null check (sale_amount >= 0),
  customer_name text,
  invoice_ref text,
  note text,
  sold_by uuid references public.profiles(id) on delete set null,
  sold_by_email text,
  sold_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.in_store_sales enable row level security;

create index if not exists idx_in_store_sales_sold_at
  on public.in_store_sales(sold_at desc);

create index if not exists idx_in_store_sales_product
  on public.in_store_sales(product_id, sold_at desc);

-- ----------------------------------------------------------------------------
-- 5. RLS POLICIES & LEAST-PRIVILEGE GRANTS FOR NEW TABLES
-- ----------------------------------------------------------------------------

-- 5a. delivery_settings
create policy "Public read delivery settings"
  on public.delivery_settings for select
  using (true);

create policy "Managers and owners update delivery settings"
  on public.delivery_settings for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

-- 5b. delivery_zones
create policy "Public read active delivery zones; admins read all"
  on public.delivery_zones for select
  using (is_active = true or public.is_admin());

create policy "Managers and owners insert delivery zones"
  on public.delivery_zones for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update delivery zones"
  on public.delivery_zones for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete delivery zones"
  on public.delivery_zones for delete
  using (public.is_owner_or_manager());

-- 5c. delivery_pincodes
create policy "Public read active delivery pincodes; admins read all"
  on public.delivery_pincodes for select
  using (
    public.is_admin()
    or (
      is_active = true
      and exists (
        select 1 from public.delivery_zones z
        where z.id = delivery_pincodes.zone_id and z.is_active = true
      )
    )
  );

create policy "Managers and owners insert delivery pincodes"
  on public.delivery_pincodes for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update delivery pincodes"
  on public.delivery_pincodes for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete delivery pincodes"
  on public.delivery_pincodes for delete
  using (public.is_owner_or_manager());

-- 5d. order_deliveries (Strictly Admin-only via RLS so `internal_notes` &
-- staff phone numbers can NEVER be read directly by customer JWTs.
-- Customer & guest order pages receive a safe stripped projection from server code.)
create policy "Admins read order deliveries"
  on public.order_deliveries for select
  using (public.is_admin());

-- 5e. in_store_sales (Admin-only; staff, managers, owners can view; writes via atomic RPC)
create policy "Admins read in store sales"
  on public.in_store_sales for select
  using (public.is_admin());

-- Least-privilege table grants
grant select on
  public.delivery_settings,
  public.delivery_zones,
  public.delivery_pincodes
to anon;

grant select, update on public.delivery_settings to authenticated;
grant select, insert, update, delete on
  public.delivery_zones,
  public.delivery_pincodes
to authenticated;

-- RLS restricts SELECT on `order_deliveries` and `in_store_sales` strictly to `is_admin()`.
grant select on public.order_deliveries to authenticated;
grant select on public.in_store_sales to authenticated;

-- ----------------------------------------------------------------------------
-- 6. UPGRADED ATOMIC ORDER CREATION RPCs (ZERO-DOWNTIME BACKWARD COMPATIBLE)
-- ----------------------------------------------------------------------------

-- Drop old 10-arg signature so PostgREST resolves named calls unambiguously
drop function if exists public.create_order_atomic(
  uuid, text, text, text, jsonb, text, text, text, text, numeric
);

create or replace function public.create_order_atomic(
  p_user_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_shipping_address jsonb,
  p_payment_method text,
  p_payment_provider text,
  p_notes text,
  p_idempotency_key text,
  p_delivery_fee numeric default 0,
  p_fulfillment_type text default 'delivery',
  p_delivery_pricing_source text default 'area_rate',
  p_delivery_zone_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.orders%rowtype;
  v_cart_id uuid;
  v_item record;
  v_item_count integer := 0;
  v_subtotal numeric(12, 2) := 0;
  v_fulfillment text := case
    when p_fulfillment_type = 'store_pickup' then 'store_pickup'
    else 'delivery'
  end;
  v_pricing_source text := case
    when p_fulfillment_type = 'store_pickup' then 'pickup'
    when p_delivery_pricing_source in (
      'pickup', 'area_rate', 'area_free_threshold', 'product_override', 'custom_order_override'
    ) then p_delivery_pricing_source
    else 'area_rate'
  end;
  v_delivery_fee numeric(12, 2) := case
    when p_fulfillment_type = 'store_pickup' then 0
    else greatest(0, coalesce(p_delivery_fee, 0))
  end;
  v_total numeric(12, 2) := 0;
  v_order_id uuid;
  v_order_number text;
  v_payment_status text;
  v_clean_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_primary_image text;
  v_deduct_qty integer;
  v_total_deducted integer := 0;
  v_stock_before integer;
  v_stock_after integer;
begin
  if p_user_id is null then
    raise exception 'UNAUTHORIZED: Authenticated customer required.';
  end if;

  if v_clean_key is null or length(v_clean_key) < 8 or length(v_clean_key) > 128 then
    raise exception 'INVALID_IDEMPOTENCY_KEY: Missing or invalid checkout key.';
  end if;

  if p_payment_method not in ('cod', 'upi', 'card') then
    raise exception 'INVALID_PAYMENT_METHOD: Unsupported payment method.';
  end if;

  -- Serialize concurrent retries for the exact same (user, idempotency_key)
  perform pg_advisory_xact_lock(hashtext(p_user_id::text || ':' || v_clean_key));

  select * into v_existing
  from public.orders
  where user_id = p_user_id
    and idempotency_key = v_clean_key
  limit 1;

  if found then
    return jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'subtotal', v_existing.subtotal,
      'delivery_fee', v_existing.delivery_fee,
      'total_amount', v_existing.total_amount,
      'payment_method', v_existing.payment_method,
      'payment_status', v_existing.payment_status,
      'order_status', v_existing.order_status,
      'fulfillment_type', v_existing.fulfillment_type,
      'already_existed', true
    );
  end if;

  select id into v_cart_id
  from public.carts
  where user_id = p_user_id
  limit 1;

  if v_cart_id is null then
    raise exception 'CART_EMPTY: Your shopping cart is empty.';
  end if;

  -- Pass 1: Lock inventory rows in deterministic product_id order and validate every item
  for v_item in
    select
      ci.product_id,
      ci.quantity,
      p.name as product_name,
      p.sku as product_sku,
      p.status as product_status,
      p.selling_price,
      p.mrp,
      i.stock_qty,
      i.allow_backorder
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    join public.inventory i on i.product_id = ci.product_id
    where ci.cart_id = v_cart_id
    order by ci.product_id asc
    for update of i
  loop
    v_item_count := v_item_count + 1;

    if v_item.product_status <> 'published' then
      raise exception 'PRODUCT_UNAVAILABLE: "%" is no longer available for purchase.', v_item.product_name;
    end if;

    if v_item.quantity <= 0 or v_item.quantity > 20 then
      raise exception 'INVALID_QUANTITY: Invalid quantity for "%".', v_item.product_name;
    end if;

    if (not v_item.allow_backorder) and v_item.stock_qty < v_item.quantity then
      raise exception 'INSUFFICIENT_STOCK: Only % unit(s) left for "%".', v_item.stock_qty, v_item.product_name;
    end if;

    v_subtotal := v_subtotal + round(v_item.selling_price * v_item.quantity, 2);
  end loop;

  if v_item_count = 0 then
    raise exception 'CART_EMPTY: Your shopping cart is empty.';
  end if;

  v_total := round(v_subtotal + v_delivery_fee, 2);
  v_payment_status := case when p_payment_method = 'cod' then 'unpaid' else 'pending' end;

  -- Generate collision-safe IST date-prefixed order number
  loop
    v_order_number :=
      'GNL-' ||
      to_char(now() at time zone 'Asia/Kolkata', 'YYYYMMDD') ||
      '-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (
      select 1 from public.orders where order_number = v_order_number
    );
  end loop;

  insert into public.orders (
    order_number,
    user_id,
    customer_name,
    customer_phone,
    customer_email,
    shipping_address_snapshot,
    subtotal,
    discount_amount,
    delivery_fee,
    total_amount,
    payment_method,
    payment_status,
    order_status,
    notes,
    idempotency_key,
    fulfillment_type,
    delivery_pricing_source,
    delivery_zone_name,
    inventory_state
  ) values (
    v_order_number,
    p_user_id,
    trim(p_customer_name),
    trim(p_customer_phone),
    nullif(trim(coalesce(p_customer_email, '')), ''),
    p_shipping_address,
    v_subtotal,
    0,
    v_delivery_fee,
    v_total,
    p_payment_method,
    v_payment_status,
    'placed',
    nullif(trim(coalesce(p_notes, '')), ''),
    v_clean_key,
    v_fulfillment,
    v_pricing_source,
    nullif(trim(coalesce(p_delivery_zone_name, '')), ''),
    'none'
  )
  returning id into v_order_id;

  -- Pass 2: Snapshot order_items + immediately deduct inventory + record movements
  for v_item in
    select
      ci.product_id,
      ci.quantity,
      p.name as product_name,
      p.sku as product_sku,
      p.selling_price,
      p.mrp,
      i.stock_qty
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    join public.inventory i on i.product_id = ci.product_id
    where ci.cart_id = v_cart_id
    order by ci.product_id asc
  loop
    select pi.url into v_primary_image
    from public.product_images pi
    where pi.product_id = v_item.product_id
    order by pi.is_primary desc, pi.sort_order asc
    limit 1;

    v_deduct_qty := least(v_item.stock_qty, v_item.quantity);
    v_stock_before := v_item.stock_qty;
    v_stock_after := v_item.stock_qty - v_deduct_qty;

    insert into public.order_items (
      order_id,
      product_id,
      product_title_snapshot,
      sku_snapshot,
      image_url_snapshot,
      unit_price,
      unit_mrp,
      quantity,
      line_total,
      stock_deducted_qty
    ) values (
      v_order_id,
      v_item.product_id,
      v_item.product_name,
      v_item.product_sku,
      v_primary_image,
      v_item.selling_price,
      v_item.mrp,
      v_item.quantity,
      round(v_item.selling_price * v_item.quantity, 2),
      v_deduct_qty
    );

    if v_deduct_qty > 0 then
      v_total_deducted := v_total_deducted + v_deduct_qty;

      update public.inventory
      set stock_qty = v_stock_after
      where product_id = v_item.product_id;

      insert into public.inventory_movements (
        product_id,
        delta,
        reason,
        reference_id,
        actor_id,
        stock_before,
        stock_after,
        note
      ) values (
        v_item.product_id,
        -v_deduct_qty,
        'order_placed',
        v_order_id,
        p_user_id,
        v_stock_before,
        v_stock_after,
        'Order ' || v_order_number || ' placed'
      );
    end if;
  end loop;

  if v_total_deducted > 0 then
    update public.orders
    set inventory_state = 'deducted'
    where id = v_order_id;
  end if;

  insert into public.order_deliveries (
    order_id,
    fulfillment_type,
    delivery_status,
    dispatch_mode
  ) values (
    v_order_id,
    v_fulfillment,
    case when v_fulfillment = 'store_pickup' then 'awaiting_pickup_prep' else 'pending_dispatch' end,
    case when v_fulfillment = 'store_pickup' then 'customer_pickup' else null end
  );

  insert into public.order_status_history (
    order_id,
    from_status,
    to_status,
    note,
    actor_id
  ) values (
    v_order_id,
    null,
    'placed',
    case
      when v_fulfillment = 'store_pickup' then 'Showroom Pickup order placed (Gonal, Sakoli).'
      when p_payment_method = 'cod' then 'Order placed with Cash on Delivery.'
      else 'Order placed; awaiting verified payment confirmation.'
    end,
    p_user_id
  );

  insert into public.payments (
    order_id,
    provider,
    amount,
    currency,
    status,
    raw_payload
  ) values (
    v_order_id,
    p_payment_provider,
    v_total,
    'INR',
    'created',
    jsonb_build_object(
      'payment_method', p_payment_method,
      'order_number', v_order_number,
      'fulfillment_type', v_fulfillment
    )
  );

  delete from public.cart_items where cart_id = v_cart_id;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'total_amount', v_total,
    'payment_method', p_payment_method,
    'payment_status', v_payment_status,
    'order_status', 'placed',
    'fulfillment_type', v_fulfillment,
    'already_existed', false
  );
end;
$$;

revoke all on function public.create_order_atomic(
  uuid, text, text, text, jsonb, text, text, text, text, numeric, text, text, text
) from public, anon, authenticated;

grant execute on function public.create_order_atomic(
  uuid, text, text, text, jsonb, text, text, text, text, numeric, text, text, text
) to service_role;

-- Drop old 11-arg guest signature cleanly
drop function if exists public.create_guest_order_atomic(
  jsonb, text, text, text, jsonb, text, text, text, text, text, numeric
);

create or replace function public.create_guest_order_atomic(
  p_items jsonb,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_shipping_address jsonb,
  p_payment_method text,
  p_payment_provider text,
  p_notes text,
  p_idempotency_key text,
  p_guest_token_hash text,
  p_delivery_fee numeric default 0,
  p_fulfillment_type text default 'delivery',
  p_delivery_pricing_source text default 'area_rate',
  p_delivery_zone_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.orders%rowtype;
  v_item record;
  v_item_count integer := 0;
  v_subtotal numeric(12, 2) := 0;
  v_fulfillment text := case
    when p_fulfillment_type = 'store_pickup' then 'store_pickup'
    else 'delivery'
  end;
  v_pricing_source text := case
    when p_fulfillment_type = 'store_pickup' then 'pickup'
    when p_delivery_pricing_source in (
      'pickup', 'area_rate', 'area_free_threshold', 'product_override', 'custom_order_override'
    ) then p_delivery_pricing_source
    else 'area_rate'
  end;
  v_delivery_fee numeric(12, 2) := case
    when p_fulfillment_type = 'store_pickup' then 0
    else greatest(0, coalesce(p_delivery_fee, 0))
  end;
  v_total numeric(12, 2) := 0;
  v_order_id uuid;
  v_order_number text;
  v_payment_status text;
  v_clean_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_clean_hash text := nullif(trim(coalesce(p_guest_token_hash, '')), '');
  v_primary_image text;
  v_deduct_qty integer;
  v_total_deducted integer := 0;
  v_stock_before integer;
  v_stock_after integer;
  v_requested_count integer := 0;
begin
  if v_clean_key is null or length(v_clean_key) < 8 or length(v_clean_key) > 128 then
    raise exception 'INVALID_IDEMPOTENCY_KEY: Missing or invalid checkout key.';
  end if;

  if v_clean_hash is null or length(v_clean_hash) <> 64 then
    raise exception 'INVALID_TRACKING_TOKEN: Missing guest tracking token hash.';
  end if;

  if p_payment_method not in ('cod', 'upi', 'card') then
    raise exception 'INVALID_PAYMENT_METHOD: Unsupported payment method.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'CART_EMPTY: Your shopping cart is empty.';
  end if;

  perform pg_advisory_xact_lock(hashtext('guest:' || v_clean_key));

  select * into v_existing
  from public.orders
  where user_id is null
    and idempotency_key = v_clean_key
  limit 1;

  if found then
    return jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'subtotal', v_existing.subtotal,
      'delivery_fee', v_existing.delivery_fee,
      'total_amount', v_existing.total_amount,
      'payment_method', v_existing.payment_method,
      'payment_status', v_existing.payment_status,
      'order_status', v_existing.order_status,
      'fulfillment_type', v_existing.fulfillment_type,
      'already_existed', true
    );
  end if;

  select count(*) into v_requested_count
  from (
    select (elem ->> 'product_id')::uuid as product_id
    from jsonb_array_elements(p_items) as elem
    group by 1
  ) req;

  -- Pass 1: Lock inventory rows in deterministic product_id order and validate every item
  for v_item in
    with requested as (
      select
        (elem ->> 'product_id')::uuid as product_id,
        sum((elem ->> 'quantity')::integer)::integer as quantity
      from jsonb_array_elements(p_items) as elem
      group by 1
    )
    select
      r.product_id,
      r.quantity,
      p.name as product_name,
      p.sku as product_sku,
      p.status as product_status,
      p.selling_price,
      p.mrp,
      i.stock_qty,
      i.allow_backorder
    from requested r
    join public.products p on p.id = r.product_id
    join public.inventory i on i.product_id = r.product_id
    order by r.product_id asc
    for update of i
  loop
    v_item_count := v_item_count + 1;

    if v_item.product_status <> 'published' then
      raise exception 'PRODUCT_UNAVAILABLE: "%" is no longer available for purchase.', v_item.product_name;
    end if;

    if v_item.quantity <= 0 or v_item.quantity > 20 then
      raise exception 'INVALID_QUANTITY: Invalid quantity for "%".', v_item.product_name;
    end if;

    if (not v_item.allow_backorder) and v_item.stock_qty < v_item.quantity then
      raise exception 'INSUFFICIENT_STOCK: Only % unit(s) left for "%".', v_item.stock_qty, v_item.product_name;
    end if;

    v_subtotal := v_subtotal + round(v_item.selling_price * v_item.quantity, 2);
  end loop;

  if v_item_count = 0 then
    raise exception 'CART_EMPTY: Your shopping cart is empty.';
  end if;

  if v_item_count <> v_requested_count then
    raise exception 'PRODUCT_UNAVAILABLE: One or more appliances in your cart are no longer available.';
  end if;

  v_total := round(v_subtotal + v_delivery_fee, 2);
  v_payment_status := case when p_payment_method = 'cod' then 'unpaid' else 'pending' end;

  loop
    v_order_number :=
      'GNL-' ||
      to_char(now() at time zone 'Asia/Kolkata', 'YYYYMMDD') ||
      '-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (
      select 1 from public.orders where order_number = v_order_number
    );
  end loop;

  insert into public.orders (
    order_number,
    user_id,
    customer_name,
    customer_phone,
    customer_email,
    shipping_address_snapshot,
    subtotal,
    discount_amount,
    delivery_fee,
    total_amount,
    payment_method,
    payment_status,
    order_status,
    notes,
    idempotency_key,
    guest_access_token_hash,
    fulfillment_type,
    delivery_pricing_source,
    delivery_zone_name,
    inventory_state
  ) values (
    v_order_number,
    null,
    trim(p_customer_name),
    trim(p_customer_phone),
    nullif(trim(coalesce(p_customer_email, '')), ''),
    p_shipping_address,
    v_subtotal,
    0,
    v_delivery_fee,
    v_total,
    p_payment_method,
    v_payment_status,
    'placed',
    nullif(trim(coalesce(p_notes, '')), ''),
    v_clean_key,
    v_clean_hash,
    v_fulfillment,
    v_pricing_source,
    nullif(trim(coalesce(p_delivery_zone_name, '')), ''),
    'none'
  )
  returning id into v_order_id;

  -- Pass 2: Snapshot order_items + immediately deduct inventory + record movements
  for v_item in
    with requested as (
      select
        (elem ->> 'product_id')::uuid as product_id,
        sum((elem ->> 'quantity')::integer)::integer as quantity
      from jsonb_array_elements(p_items) as elem
      group by 1
    )
    select
      r.product_id,
      r.quantity,
      p.name as product_name,
      p.sku as product_sku,
      p.selling_price,
      p.mrp,
      i.stock_qty
    from requested r
    join public.products p on p.id = r.product_id
    join public.inventory i on i.product_id = r.product_id
    order by r.product_id asc
  loop
    select pi.url into v_primary_image
    from public.product_images pi
    where pi.product_id = v_item.product_id
    order by pi.is_primary desc, pi.sort_order asc
    limit 1;

    v_deduct_qty := least(v_item.stock_qty, v_item.quantity);
    v_stock_before := v_item.stock_qty;
    v_stock_after := v_item.stock_qty - v_deduct_qty;

    insert into public.order_items (
      order_id,
      product_id,
      product_title_snapshot,
      sku_snapshot,
      image_url_snapshot,
      unit_price,
      unit_mrp,
      quantity,
      line_total,
      stock_deducted_qty
    ) values (
      v_order_id,
      v_item.product_id,
      v_item.product_name,
      v_item.product_sku,
      v_primary_image,
      v_item.selling_price,
      v_item.mrp,
      v_item.quantity,
      round(v_item.selling_price * v_item.quantity, 2),
      v_deduct_qty
    );

    if v_deduct_qty > 0 then
      v_total_deducted := v_total_deducted + v_deduct_qty;

      update public.inventory
      set stock_qty = v_stock_after
      where product_id = v_item.product_id;

      insert into public.inventory_movements (
        product_id,
        delta,
        reason,
        reference_id,
        actor_id,
        stock_before,
        stock_after,
        note
      ) values (
        v_item.product_id,
        -v_deduct_qty,
        'order_placed',
        v_order_id,
        null,
        v_stock_before,
        v_stock_after,
        'Guest order ' || v_order_number || ' placed'
      );
    end if;
  end loop;

  if v_total_deducted > 0 then
    update public.orders
    set inventory_state = 'deducted'
    where id = v_order_id;
  end if;

  insert into public.order_deliveries (
    order_id,
    fulfillment_type,
    delivery_status,
    dispatch_mode
  ) values (
    v_order_id,
    v_fulfillment,
    case when v_fulfillment = 'store_pickup' then 'awaiting_pickup_prep' else 'pending_dispatch' end,
    case when v_fulfillment = 'store_pickup' then 'customer_pickup' else null end
  );

  insert into public.order_status_history (
    order_id,
    from_status,
    to_status,
    note,
    actor_id
  ) values (
    v_order_id,
    null,
    'placed',
    case
      when v_fulfillment = 'store_pickup' then 'Guest Showroom Pickup order placed (Gonal, Sakoli).'
      when p_payment_method = 'cod' then 'Guest order placed with Cash on Delivery.'
      else 'Guest order placed; awaiting verified payment confirmation.'
    end,
    null
  );

  insert into public.payments (
    order_id,
    provider,
    amount,
    currency,
    status,
    raw_payload
  ) values (
    v_order_id,
    p_payment_provider,
    v_total,
    'INR',
    'created',
    jsonb_build_object(
      'payment_method', p_payment_method,
      'order_number', v_order_number,
      'fulfillment_type', v_fulfillment,
      'is_guest', true
    )
  );

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'total_amount', v_total,
    'payment_method', p_payment_method,
    'payment_status', v_payment_status,
    'order_status', 'placed',
    'fulfillment_type', v_fulfillment,
    'already_existed', false
  );
end;
$$;

revoke all on function public.create_guest_order_atomic(
  jsonb, text, text, text, jsonb, text, text, text, text, text, numeric, text, text, text
) from public, anon, authenticated;

grant execute on function public.create_guest_order_atomic(
  jsonb, text, text, text, jsonb, text, text, text, text, text, numeric, text, text, text
) to service_role;

-- ----------------------------------------------------------------------------
-- 7. UPGRADED ORDER STATUS UPDATE RPC (EXACT-ONCE RESTOCK GUARD)
-- ----------------------------------------------------------------------------

create or replace function public.update_order_status_atomic(
  p_order_id uuid,
  p_next_status text,
  p_actor_id uuid,
  p_note text default null,
  p_restock_on_cancel boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_stock_before integer;
  v_stock_after integer;
  v_did_restock boolean := false;
  v_restore_qty integer;
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND: Order does not exist.';
  end if;

  if v_order.order_status = p_next_status then
    return jsonb_build_object(
      'order_id', v_order.id,
      'from_status', v_order.order_status,
      'to_status', p_next_status,
      'changed', false,
      'restocked', false
    );
  end if;

  update public.orders
  set order_status = p_next_status
  where id = p_order_id;

  -- Keep order_deliveries aligned on high-level terminal milestones
  if p_next_status = 'cancelled' then
    update public.order_deliveries
    set delivery_status = 'cancelled'
    where order_id = p_order_id;
  elsif p_next_status = 'delivered' then
    update public.order_deliveries
    set
      delivery_status = case
        when fulfillment_type = 'store_pickup' then 'picked_up'
        else 'delivered'
      end,
      delivered_at = coalesce(delivered_at, now())
    where order_id = p_order_id;
  elsif p_next_status = 'dispatched' then
    update public.order_deliveries
    set
      delivery_status = 'dispatched',
      dispatched_at = coalesce(dispatched_at, now())
    where order_id = p_order_id and fulfillment_type = 'delivery';
  elsif p_next_status = 'out_for_delivery' then
    update public.order_deliveries
    set delivery_status = 'out_for_delivery'
    where order_id = p_order_id and fulfillment_type = 'delivery';
  elsif p_next_status = 'delivery_failed' then
    update public.order_deliveries
    set
      delivery_status = 'failed_attempt',
      failed_at = now(),
      attempt_count = attempt_count + 1
    where order_id = p_order_id and fulfillment_type = 'delivery';
  end if;

  insert into public.order_status_history (
    order_id,
    from_status,
    to_status,
    note,
    actor_id
  ) values (
    p_order_id,
    v_order.order_status,
    p_next_status,
    nullif(trim(coalesce(p_note, '')), ''),
    p_actor_id
  );

  -- EXACT-ONCE restock guard: only when transitioning to cancelled AND
  -- inventory_state = 'deducted' AND restocked_at IS NULL.
  if p_restock_on_cancel
     and p_next_status = 'cancelled'
     and v_order.inventory_state = 'deducted'
     and v_order.restocked_at is null then
    for v_item in
      select oi.product_id, oi.quantity, oi.stock_deducted_qty, i.stock_qty
      from public.order_items oi
      join public.inventory i on i.product_id = oi.product_id
      where oi.order_id = p_order_id
        and oi.product_id is not null
      order by oi.product_id asc
      for update of i
    loop
      v_restore_qty := case
        when v_item.stock_deducted_qty > 0 then v_item.stock_deducted_qty
        else v_item.quantity
      end;

      if v_restore_qty > 0 then
        v_stock_before := v_item.stock_qty;
        v_stock_after := v_item.stock_qty + v_restore_qty;

        update public.inventory
        set stock_qty = v_stock_after
        where product_id = v_item.product_id;

        insert into public.inventory_movements (
          product_id,
          delta,
          reason,
          reference_id,
          actor_id,
          stock_before,
          stock_after,
          note
        ) values (
          v_item.product_id,
          v_restore_qty,
          'order_cancelled_restock',
          p_order_id,
          p_actor_id,
          v_stock_before,
          v_stock_after,
          'Restocked on cancellation of ' || v_order.order_number
        );

        v_did_restock := true;
      end if;
    end loop;

    if v_did_restock then
      update public.orders
      set
        inventory_state = 'restocked',
        restocked_at = now()
      where id = p_order_id;
    end if;
  end if;

  return jsonb_build_object(
    'order_id', v_order.id,
    'from_status', v_order.order_status,
    'to_status', p_next_status,
    'changed', true,
    'restocked', v_did_restock
  );
end;
$$;

revoke all on function public.update_order_status_atomic(
  uuid, text, uuid, text, boolean
) from public, anon, authenticated;

grant execute on function public.update_order_status_atomic(
  uuid, text, uuid, text, boolean
) to service_role;

-- ----------------------------------------------------------------------------
-- 8. NEW ATOMIC RPC: ORDER DELIVERY & PICKUP OPERATIONS
-- ----------------------------------------------------------------------------

create or replace function public.update_order_delivery_atomic(
  p_order_id uuid,
  p_delivery_status text,
  p_actor_id uuid,
  p_assigned_to_name text default null,
  p_assigned_to_phone text default null,
  p_dispatch_mode text default null,
  p_tracking_reference text default null,
  p_scheduled_date date default null,
  p_scheduled_slot text default null,
  p_failure_reason text default null,
  p_internal_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_delivery public.order_deliveries%rowtype;
  v_next_order_status text;
  v_history_note text;
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND: Order does not exist.';
  end if;

  if v_order.order_status in ('cancelled', 'returned', 'refunded') then
    raise exception 'ORDER_TERMINAL: Cannot update delivery on a cancelled, returned, or refunded order.';
  end if;

  -- Ensure order_deliveries row exists
  insert into public.order_deliveries (order_id, fulfillment_type, delivery_status)
  values (
    p_order_id,
    v_order.fulfillment_type,
    case when v_order.fulfillment_type = 'store_pickup' then 'awaiting_pickup_prep' else 'pending_dispatch' end
  )
  on conflict (order_id) do nothing;

  select * into v_delivery
  from public.order_deliveries
  where order_id = p_order_id
  for update;

  update public.order_deliveries
  set
    delivery_status = p_delivery_status,
    assigned_to_name = case
      when v_order.fulfillment_type = 'store_pickup' then null
      else nullif(trim(coalesce(p_assigned_to_name, '')), '')
    end,
    assigned_to_phone = case
      when v_order.fulfillment_type = 'store_pickup' then null
      else nullif(trim(coalesce(p_assigned_to_phone, '')), '')
    end,
    dispatch_mode = case
      when v_order.fulfillment_type = 'store_pickup' then 'customer_pickup'
      else nullif(trim(coalesce(p_dispatch_mode, '')), '')
    end,
    tracking_reference = nullif(trim(coalesce(p_tracking_reference, '')), ''),
    scheduled_date = p_scheduled_date,
    scheduled_slot = nullif(trim(coalesce(p_scheduled_slot, '')), ''),
    failure_reason = case
      when p_delivery_status = 'failed_attempt' then nullif(trim(coalesce(p_failure_reason, '')), '')
      when p_delivery_status in ('delivered', 'picked_up', 'out_for_delivery', 'dispatched') then null
      else failure_reason
    end,
    internal_notes = nullif(trim(coalesce(p_internal_notes, '')), ''),
    dispatched_at = case
      when p_delivery_status = 'dispatched' and dispatched_at is null then now()
      else dispatched_at
    end,
    delivered_at = case
      when p_delivery_status in ('delivered', 'picked_up') and delivered_at is null then now()
      else delivered_at
    end,
    failed_at = case
      when p_delivery_status = 'failed_attempt' then now()
      else failed_at
    end,
    attempt_count = case
      when p_delivery_status = 'failed_attempt' and v_delivery.delivery_status <> 'failed_attempt'
        then v_delivery.attempt_count + 1
      else v_delivery.attempt_count
    end
  where order_id = p_order_id;

  -- Conflict-free one-way sync to customer-facing `orders.order_status`
  -- NEVER modifies `orders.payment_status`!
  v_next_order_status := v_order.order_status;
  if p_delivery_status = 'assigned' and v_order.order_status in ('placed', 'confirmed') then
    v_next_order_status := 'processing';
  elsif p_delivery_status = 'ready_for_pickup' and v_order.order_status in ('placed', 'confirmed') then
    v_next_order_status := 'processing';
  elsif p_delivery_status = 'dispatched' then
    v_next_order_status := 'dispatched';
  elsif p_delivery_status = 'out_for_delivery' then
    v_next_order_status := 'out_for_delivery';
  elsif p_delivery_status in ('delivered', 'picked_up') then
    v_next_order_status := 'delivered';
  elsif p_delivery_status = 'failed_attempt' then
    v_next_order_status := 'delivery_failed';
  end if;

  if v_next_order_status <> v_order.order_status then
    update public.orders
    set order_status = v_next_order_status
    where id = p_order_id;
  end if;

  -- Append safe customer-visible timeline entry (never copies internal_notes)
  if p_delivery_status <> v_delivery.delivery_status then
    v_history_note := case p_delivery_status
      when 'assigned' then 'Delivery scheduled / assigned for dispatch.'
      when 'dispatched' then 'Order dispatched from Gonal showroom.'
      when 'out_for_delivery' then 'Order is out for delivery.'
      when 'delivered' then 'Order delivered to customer.'
      when 'failed_attempt' then
        'Delivery attempt failed' ||
        case when nullif(trim(coalesce(p_failure_reason, '')), '') is not null
          then ': ' || trim(p_failure_reason)
          else '.'
        end
      when 'returned_to_store' then 'Undelivered order returned to Gonal showroom.'
      when 'ready_for_pickup' then 'Order is ready for collection at Gonal showroom, Sakoli.'
      when 'picked_up' then 'Order collected by customer at Gonal showroom, Sakoli.'
      else 'Delivery status updated to ' || replace(p_delivery_status, '_', ' ') || '.'
    end;

    insert into public.order_status_history (
      order_id,
      from_status,
      to_status,
      note,
      actor_id
    ) values (
      p_order_id,
      v_order.order_status,
      v_next_order_status,
      v_history_note,
      p_actor_id
    );
  end if;

  return jsonb_build_object(
    'order_id', p_order_id,
    'delivery_status', p_delivery_status,
    'order_status', v_next_order_status
  );
end;
$$;

revoke all on function public.update_order_delivery_atomic(
  uuid, text, uuid, text, text, text, text, date, text, text, text
) from public, anon, authenticated;

grant execute on function public.update_order_delivery_atomic(
  uuid, text, uuid, text, text, text, text, date, text, text, text
) to service_role;

-- ----------------------------------------------------------------------------
-- 9. NEW ATOMIC RPC: CUSTOM ORDER DELIVERY CHARGE OVERRIDE (PORTER QUOTE)
-- ----------------------------------------------------------------------------

create or replace function public.override_order_delivery_fee_atomic(
  p_order_id uuid,
  p_new_delivery_fee numeric,
  p_actor_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_clean_fee numeric(12, 2) := round(greatest(0, coalesce(p_new_delivery_fee, 0)), 2);
  v_new_total numeric(12, 2);
  v_clean_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND: Order does not exist.';
  end if;

  if v_order.fulfillment_type = 'store_pickup' then
    raise exception 'PICKUP_ORDER: Showroom pickup orders always have ₹0 delivery charge.';
  end if;

  if v_order.payment_status = 'paid' then
    raise exception 'ORDER_ALREADY_PAID: Cannot change delivery charge after payment has been marked Paid.';
  end if;

  if v_order.order_status in ('delivered', 'cancelled', 'returned', 'refunded') then
    raise exception 'ORDER_TERMINAL: Cannot change delivery charge on a completed or cancelled order.';
  end if;

  v_new_total := greatest(0, round(v_order.subtotal - v_order.discount_amount + v_clean_fee, 2));

  update public.orders
  set
    delivery_fee = v_clean_fee,
    total_amount = v_new_total,
    delivery_pricing_source = 'custom_order_override',
    custom_delivery_note = v_clean_note
  where id = p_order_id;

  -- Keep pending/unpaid payment record amount aligned
  update public.payments
  set amount = v_new_total
  where order_id = p_order_id
    and status in ('created', 'authorized');

  insert into public.order_status_history (
    order_id,
    from_status,
    to_status,
    note,
    actor_id
  ) values (
    p_order_id,
    v_order.order_status,
    v_order.order_status,
    'Delivery charge updated from ₹' || trim(to_char(v_order.delivery_fee, 'FM999999990')) ||
      ' to ₹' || trim(to_char(v_clean_fee, 'FM999999990')) ||
      case when v_clean_note is not null then ' (' || v_clean_note || ')' else '' end,
    p_actor_id
  );

  return jsonb_build_object(
    'order_id', p_order_id,
    'old_delivery_fee', v_order.delivery_fee,
    'new_delivery_fee', v_clean_fee,
    'new_total_amount', v_new_total
  );
end;
$$;

revoke all on function public.override_order_delivery_fee_atomic(
  uuid, numeric, uuid, text
) from public, anon, authenticated;

grant execute on function public.override_order_delivery_fee_atomic(
  uuid, numeric, uuid, text
) to service_role;

-- ----------------------------------------------------------------------------
-- 10. NEW ATOMIC RPC: MANUAL INVENTORY ADJUSTMENT (DELTA OR RECOUNT)
-- ----------------------------------------------------------------------------

create or replace function public.adjust_inventory_atomic(
  p_product_id uuid,
  p_mode text, -- 'delta' or 'set'
  p_value integer,
  p_reason text,
  p_actor_id uuid,
  p_note text default null,
  p_low_stock_threshold integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.inventory%rowtype;
  v_product_name text;
  v_new_qty integer;
  v_delta integer;
  v_clean_reason text := coalesce(nullif(trim(p_reason), ''), 'manual_adjustment');
begin
  select name into v_product_name
  from public.products
  where id = p_product_id;

  if not found then
    raise exception 'PRODUCT_NOT_FOUND: Product does not exist.';
  end if;

  select * into v_inv
  from public.inventory
  where product_id = p_product_id
  for update;

  if not found then
    insert into public.inventory (product_id, stock_qty)
    values (p_product_id, 0)
    on conflict (product_id) do nothing;

    select * into v_inv
    from public.inventory
    where product_id = p_product_id
    for update;
  end if;

  if p_mode = 'set' then
    v_new_qty := p_value;
  elsif p_mode = 'delta' then
    v_new_qty := v_inv.stock_qty + p_value;
  else
    raise exception 'INVALID_MODE: Adjustment mode must be delta or set.';
  end if;

  if v_new_qty < 0 then
    raise exception 'INSUFFICIENT_STOCK: Stock for "%" cannot drop below 0 (current stock: %).', v_product_name, v_inv.stock_qty;
  end if;

  v_delta := v_new_qty - v_inv.stock_qty;

  update public.inventory
  set
    stock_qty = v_new_qty,
    low_stock_threshold = coalesce(
      case when p_low_stock_threshold is not null and p_low_stock_threshold >= 0
        then p_low_stock_threshold
        else null
      end,
      low_stock_threshold
    )
  where product_id = p_product_id;

  if v_delta <> 0 then
    insert into public.inventory_movements (
      product_id,
      delta,
      reason,
      actor_id,
      stock_before,
      stock_after,
      note
    ) values (
      p_product_id,
      v_delta,
      v_clean_reason,
      p_actor_id,
      v_inv.stock_qty,
      v_new_qty,
      nullif(trim(coalesce(p_note, '')), '')
    );
  end if;

  return jsonb_build_object(
    'product_id', p_product_id,
    'stock_before', v_inv.stock_qty,
    'stock_after', v_new_qty,
    'delta', v_delta
  );
end;
$$;

revoke all on function public.adjust_inventory_atomic(
  uuid, text, integer, text, uuid, text, integer
) from public, anon, authenticated;

grant execute on function public.adjust_inventory_atomic(
  uuid, text, integer, text, uuid, text, integer
) to service_role;

-- ----------------------------------------------------------------------------
-- 11. NEW ATOMIC RPC: QUICK IN-STORE SALE (OFFLINE SHOWROOM SYNC)
-- ----------------------------------------------------------------------------

create or replace function public.record_in_store_sale_atomic(
  p_product_id uuid,
  p_quantity integer,
  p_sale_amount numeric,
  p_actor_id uuid,
  p_actor_email text,
  p_customer_name text default null,
  p_invoice_ref text default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product record;
  v_inv public.inventory%rowtype;
  v_sale_id uuid;
  v_final_amount numeric(12, 2);
  v_stock_before integer;
  v_stock_after integer;
begin
  if p_quantity is null or p_quantity <= 0 or p_quantity > 100 then
    raise exception 'INVALID_QUANTITY: Quantity must be between 1 and 100.';
  end if;

  select
    p.id,
    p.name,
    p.sku,
    coalesce(b.name, p.brand_name_snapshot, '') as brand_name,
    p.selling_price
  into v_product
  from public.products p
  left join public.brands b on b.id = p.brand_id
  where p.id = p_product_id;

  if not found then
    raise exception 'PRODUCT_NOT_FOUND: Product does not exist.';
  end if;

  select * into v_inv
  from public.inventory
  where product_id = p_product_id
  for update;

  if not found or v_inv.stock_qty < p_quantity then
    raise exception 'INSUFFICIENT_STOCK: Only % unit(s) available in online stock for "%".', coalesce(v_inv.stock_qty, 0), v_product.name;
  end if;

  v_stock_before := v_inv.stock_qty;
  v_stock_after := v_inv.stock_qty - p_quantity;
  v_final_amount := case
    when p_sale_amount is not null and p_sale_amount >= 0
      then round(p_sale_amount, 2)
    else round(v_product.selling_price * p_quantity, 2)
  end;

  -- Deduct online stock immediately without changing permanent catalogue price
  update public.inventory
  set stock_qty = v_stock_after
  where product_id = p_product_id;

  insert into public.in_store_sales (
    product_id,
    product_title_snapshot,
    sku_snapshot,
    brand_name_snapshot,
    quantity,
    catalogue_unit_price,
    sale_amount,
    customer_name,
    invoice_ref,
    note,
    sold_by,
    sold_by_email
  ) values (
    v_product.id,
    v_product.name,
    v_product.sku,
    v_product.brand_name,
    p_quantity,
    v_product.selling_price,
    v_final_amount,
    nullif(trim(coalesce(p_customer_name, '')), ''),
    nullif(trim(coalesce(p_invoice_ref, '')), ''),
    nullif(trim(coalesce(p_note, '')), ''),
    p_actor_id,
    nullif(trim(coalesce(p_actor_email, '')), '')
  )
  returning id into v_sale_id;

  insert into public.inventory_movements (
    product_id,
    delta,
    reason,
    reference_id,
    actor_id,
    stock_before,
    stock_after,
    note
  ) values (
    v_product.id,
    -p_quantity,
    'in_store_sale',
    v_sale_id,
    p_actor_id,
    v_stock_before,
    v_stock_after,
    'In-store sale' ||
      case when nullif(trim(coalesce(p_invoice_ref, '')), '') is not null
        then ' (Ref: ' || trim(p_invoice_ref) || ')'
        else ''
      end ||
      ' — ₹' || trim(to_char(v_final_amount, 'FM999999990'))
  );

  return jsonb_build_object(
    'sale_id', v_sale_id,
    'product_id', v_product.id,
    'quantity', p_quantity,
    'sale_amount', v_final_amount,
    'stock_before', v_stock_before,
    'stock_after', v_stock_after
  );
end;
$$;

revoke all on function public.record_in_store_sale_atomic(
  uuid, integer, numeric, uuid, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.record_in_store_sale_atomic(
  uuid, integer, numeric, uuid, text, text, text, text
) to service_role;

-- ----------------------------------------------------------------------------
-- 12. UPGRADE SERVER VERIFICATION READER TO INCLUDE SAFE DELIVERY FIELDS
--     (NEVER RETURNS `internal_notes` TO GUESTS OR CUSTOMERS!)
-- ----------------------------------------------------------------------------

create or replace function public.get_order_for_server_verification(
  p_order_number text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_items jsonb;
  v_history jsonb;
  v_payments jsonb;
  v_delivery jsonb;
begin
  select * into v_order
  from public.orders
  where upper(order_number) = upper(trim(coalesce(p_order_number, '')))
  limit 1;

  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', oi.id,
      'product_id', oi.product_id,
      'product_title_snapshot', oi.product_title_snapshot,
      'sku_snapshot', oi.sku_snapshot,
      'image_url_snapshot', oi.image_url_snapshot,
      'unit_price', oi.unit_price,
      'unit_mrp', oi.unit_mrp,
      'quantity', oi.quantity,
      'line_total', oi.line_total
    ) order by oi.created_at asc
  ), '[]'::jsonb)
  into v_items
  from public.order_items oi
  where oi.order_id = v_order.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', osh.id,
      'from_status', osh.from_status,
      'to_status', osh.to_status,
      'note', osh.note,
      'actor_id', osh.actor_id,
      'created_at', osh.created_at
    ) order by osh.created_at desc
  ), '[]'::jsonb)
  into v_history
  from public.order_status_history osh
  where osh.order_id = v_order.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'provider', p.provider,
      'provider_order_id', p.provider_order_id,
      'provider_payment_id', p.provider_payment_id,
      'amount', p.amount,
      'currency', p.currency,
      'status', p.status,
      'verified_at', p.verified_at,
      'created_at', p.created_at
    ) order by p.created_at desc
  ), '[]'::jsonb)
  into v_payments
  from public.payments p
  where p.order_id = v_order.id;

  select jsonb_build_object(
    'fulfillment_type', od.fulfillment_type,
    'delivery_status', od.delivery_status,
    'dispatch_mode', od.dispatch_mode,
    'tracking_reference', od.tracking_reference,
    'scheduled_date', od.scheduled_date,
    'scheduled_slot', od.scheduled_slot,
    'dispatched_at', od.dispatched_at,
    'delivered_at', od.delivered_at
  )
  into v_delivery
  from public.order_deliveries od
  where od.order_id = v_order.id
  limit 1;

  return jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'user_id', v_order.user_id,
    'customer_name', v_order.customer_name,
    'customer_phone', v_order.customer_phone,
    'customer_email', v_order.customer_email,
    'shipping_address_snapshot', v_order.shipping_address_snapshot,
    'subtotal', v_order.subtotal,
    'discount_amount', v_order.discount_amount,
    'delivery_fee', v_order.delivery_fee,
    'total_amount', v_order.total_amount,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'order_status', v_order.order_status,
    'fulfillment_type', v_order.fulfillment_type,
    'delivery_pricing_source', v_order.delivery_pricing_source,
    'delivery_zone_name', v_order.delivery_zone_name,
    'notes', v_order.notes,
    'guest_access_token_hash', v_order.guest_access_token_hash,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'order_items', v_items,
    'order_status_history', v_history,
    'payments', v_payments,
    'delivery', v_delivery
  );
end;
$$;

revoke all on function public.get_order_for_server_verification(text)
  from public, anon, authenticated;

grant execute on function public.get_order_for_server_verification(text)
  to service_role;

-- ============================================================================
-- REVERSIBLE ROLLBACK REFERENCE (run manually ONLY if rolling back M9):
--   drop function if exists public.record_in_store_sale_atomic(uuid, integer, numeric, uuid, text, text, text, text);
--   drop function if exists public.adjust_inventory_atomic(uuid, text, integer, text, uuid, text, integer);
--   drop function if exists public.override_order_delivery_fee_atomic(uuid, numeric, uuid, text);
--   drop function if exists public.update_order_delivery_atomic(uuid, text, uuid, text, text, text, text, date, text, text, text);
--   drop table if exists public.in_store_sales;
--   drop table if exists public.order_deliveries;
--   drop table if exists public.delivery_pincodes;
--   drop table if exists public.delivery_zones;
--   drop table if exists public.delivery_settings;
--   -- Then re-run M5 (202612060004) & M6 (202612070005) RPC definitions if needed.
--   -- Existing products, inventory, orders, and order_items rows remain intact.
-- ============================================================================
