-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M10 CUSTOMER NOTIFICATIONS & ADMIN ALERTS
-- Migration: 202612070007_m10_notifications.sql
-- Run after:
--   202612020001_initial_schema.sql
--   202612020002_rls_and_storage.sql
--   202612060003_table_grants.sql
--   202612060004_m5_checkout_atomic.sql
--   202612070005_m6_guest_checkout.sql
--   202612070006_m9_delivery_inventory.sql
--
-- Safety & Compatibility Guarantees:
--   1. Strictly additive. Zero destructive drops on existing tables.
--   2. Defaults strictly to `sandbox` mode on both WhatsApp & Email so zero
--      real external messages or charges can ever fire without explicit Owner
--      activation and live credentials.
--   3. `create_order_atomic` & `create_guest_order_atomic` add trailing
--      DEFAULT true consent flags so currently live M9 checkout works with
--      zero downtime.
--   4. PII-minimal logging: `notification_logs` stores ONLY masked contact
--      strings and SHA-256 hashes (never raw customer phone numbers/emails).
--   5. All new tables enable RLS immediately with least-privilege GRANTs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE CONSENT COLUMNS ON EXISTING TABLES
-- ----------------------------------------------------------------------------

alter table public.profiles
  add column if not exists whatsapp_opt_in boolean not null default true,
  add column if not exists email_opt_in boolean not null default true;

alter table public.orders
  add column if not exists whatsapp_opt_in boolean not null default true,
  add column if not exists email_opt_in boolean not null default true;

-- ----------------------------------------------------------------------------
-- 2. NOTIFICATION SETTINGS (SINGLETON id = 1; DEFAULTS TO SANDBOX MODE)
-- ----------------------------------------------------------------------------

create table if not exists public.notification_settings (
  id integer primary key check (id = 1),
  whatsapp_mode text not null default 'sandbox'
    check (whatsapp_mode in ('sandbox', 'live')),
  email_mode text not null default 'sandbox'
    check (email_mode in ('sandbox', 'live')),
  whatsapp_provider text not null default 'sandbox'
    check (whatsapp_provider in ('sandbox', 'meta_cloud')),
  email_provider text not null default 'sandbox'
    check (email_provider in ('sandbox', 'resend')),
  admin_alert_whatsapp text,
  admin_alert_email text,
  max_retry_attempts integer not null default 3 check (max_retry_attempts between 1 and 10),
  simulate_failure_next boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.notification_settings enable row level security;

create or replace trigger trg_notification_settings_updated_at
  before update on public.notification_settings
  for each row execute function public.set_updated_at();

insert into public.notification_settings (id)
values (1)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 3. NOTIFICATION EVENT RULES (ALL 8 CUSTOMER EVENTS + 7 ADMIN ALERTS)
-- ----------------------------------------------------------------------------

create table if not exists public.notification_event_rules (
  event_key text primary key,
  audience text not null check (audience in ('customer', 'admin')),
  label text not null,
  description text not null,
  whatsapp_enabled boolean not null default true,
  email_enabled boolean not null default true,
  in_app_enabled boolean not null default false,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.notification_event_rules enable row level security;

create or replace trigger trg_notification_event_rules_updated_at
  before update on public.notification_event_rules
  for each row execute function public.set_updated_at();

insert into public.notification_event_rules (
  event_key, audience, label, description, whatsapp_enabled, email_enabled, in_app_enabled, sort_order
) values
  -- 8 Customer Order & Pickup Events
  ('customer.order_placed', 'customer', 'Order Placed', 'Sent immediately after successful guest or registered checkout.', true, true, false, 1),
  ('customer.order_confirmed', 'customer', 'Order Confirmed', 'Sent when Gonal showroom confirms the order.', true, true, false, 2),
  ('customer.order_dispatched', 'customer', 'Order Dispatched', 'Sent when the appliance is dispatched via Porter or showroom vehicle.', true, true, false, 3),
  ('customer.order_out_for_delivery', 'customer', 'Out for Delivery', 'Sent when the order is on the way to the customer address.', true, true, false, 4),
  ('customer.order_delivered', 'customer', 'Order Delivered', 'Sent upon successful home delivery.', true, true, false, 5),
  ('customer.order_cancelled', 'customer', 'Order Cancelled', 'Sent when an order is cancelled with status note.', true, true, false, 6),
  ('customer.pickup_ready', 'customer', 'Pickup Ready (Sakoli)', 'Sent when a showroom pickup order is ready for collection at Gonal, Sakoli.', true, true, false, 7),
  ('customer.pickup_collected', 'customer', 'Pickup Collected', 'Sent after the customer collects their order at the Sakoli showroom.', true, true, false, 8),
  -- 7 Admin Operational Alerts
  ('admin.new_order', 'admin', 'New Order Alert', 'Alert showroom team whenever a new online order is placed.', false, false, true, 101),
  ('admin.order_cancelled', 'admin', 'Order Cancelled Alert', 'Alert when an order is cancelled.', false, false, true, 102),
  ('admin.delivery_failed', 'admin', 'Delivery Failed Alert', 'Critical alert when a delivery attempt fails.', false, false, true, 103),
  ('admin.orders_awaiting_action', 'admin', 'Orders Awaiting Action', 'Alert for placed orders pending confirmation.', false, false, true, 104),
  ('admin.low_stock', 'admin', 'Low-Stock Product Alert', 'Alert when online stock drops to or below threshold.', false, false, true, 105),
  ('admin.out_of_stock', 'admin', 'Out-of-Stock Alert', 'Critical alert when online stock hits 0 units.', false, false, true, 106),
  ('admin.notification_failed', 'admin', 'Failed Notification Alert', 'In-app alert when a customer notification fails delivery.', false, false, true, 107)
on conflict (event_key) do nothing;

-- ----------------------------------------------------------------------------
-- 4. NOTIFICATION TEMPLATES (EMAIL EDITABLE + WHATSAPP META APPROVAL GUARD)
-- ----------------------------------------------------------------------------

create table if not exists public.notification_templates (
  event_key text primary key references public.notification_event_rules(event_key) on delete cascade,
  email_subject text not null,
  email_heading text not null,
  email_body_intro text not null,
  email_footer_note text not null default 'Thank you for shopping with Gonal Showroom, Sakoli (near Bhandara, Maharashtra).',
  wa_template_name text not null,
  wa_language_code text not null default 'en',
  wa_approval_status text not null default 'draft'
    check (wa_approval_status in ('draft', 'pending_meta_approval', 'approved')),
  wa_preview_body text not null,
  updated_at timestamptz not null default now()
);

alter table public.notification_templates enable row level security;

create or replace trigger trg_notification_templates_updated_at
  before update on public.notification_templates
  for each row execute function public.set_updated_at();

insert into public.notification_templates (
  event_key, email_subject, email_heading, email_body_intro, wa_template_name, wa_preview_body
) values
  (
    'customer.order_placed',
    'Order Confirmed: {{order_number}} — Gonal',
    'Thank you, {{customer_name}}! Your order is placed.',
    'We have received your order {{order_number}} totaling {{total_amount}}. Our Sakoli showroom team is reviewing your order now.',
    'gonal_order_placed_v1',
    'Hi {{1}}, your Gonal order {{2}} ({{3}}) for {{4}} has been placed. Status: {{5}}. Track here: {{6}}'
  ),
  (
    'customer.order_confirmed',
    'Order {{order_number}} Confirmed by Gonal Showroom',
    'Your order {{order_number}} is confirmed!',
    'Good news {{customer_name}} — our showroom team has confirmed your order {{order_number}} and is preparing your appliance.',
    'gonal_order_confirmed_v1',
    'Hi {{1}}, your Gonal order {{2}} has been confirmed by our Sakoli showroom. Current status: {{3}}. Track: {{4}}'
  ),
  (
    'customer.order_dispatched',
    'Order {{order_number}} Dispatched — Gonal',
    'Your appliance is on its way!',
    'Hi {{customer_name}}, your order {{order_number}} has been dispatched from Gonal Showroom, Sakoli. {{delivery_info}}',
    'gonal_order_dispatched_v1',
    'Hi {{1}}, your Gonal order {{2}} has been dispatched. {{3}}. Track live status: {{4}}'
  ),
  (
    'customer.order_out_for_delivery',
    'Out for Delivery: Order {{order_number}} — Gonal',
    'Arriving soon — Out for Delivery',
    'Hi {{customer_name}}, your order {{order_number}} is out for delivery today. {{delivery_info}}',
    'gonal_order_ofd_v1',
    'Hi {{1}}, your Gonal order {{2}} is Out for Delivery! {{3}}. Track: {{4}}'
  ),
  (
    'customer.order_delivered',
    'Delivered: Order {{order_number}} — Gonal',
    'Your order has been delivered',
    'Hi {{customer_name}}, your order {{order_number}} ({{total_amount}}) has been delivered. Keep your invoice safe for brand warranty & showroom support.',
    'gonal_order_delivered_v1',
    'Hi {{1}}, your Gonal order {{2}} has been delivered! Thank you for choosing Gonal Showroom, Sakoli. Support: {{3}}'
  ),
  (
    'customer.order_cancelled',
    'Order Cancelled: {{order_number}} — Gonal',
    'Order {{order_number}} has been cancelled',
    'Hi {{customer_name}}, your order {{order_number}} has been cancelled. {{status_note}} Contact our Sakoli showroom if you need assistance.',
    'gonal_order_cancelled_v1',
    'Hi {{1}}, your Gonal order {{2}} has been cancelled. {{3}}. For assistance, contact Gonal Showroom, Sakoli: {{4}}'
  ),
  (
    'customer.pickup_ready',
    'Ready for Collection at Sakoli Showroom: {{order_number}}',
    'Your order is ready for showroom pickup!',
    'Hi {{customer_name}}, your order {{order_number}} is packed and ready for collection at Gonal Showroom, Sakoli (near Bhandara). Please carry your order number and mobile number.',
    'gonal_pickup_ready_v1',
    'Hi {{1}}, your Gonal order {{2}} is READY for Free Showroom Pickup at Gonal Showroom, Sakoli! Carry your Order # & mobile. Details: {{3}}'
  ),
  (
    'customer.pickup_collected',
    'Order Collected: {{order_number}} — Gonal Showroom',
    'Thank you for visiting Gonal Showroom, Sakoli!',
    'Hi {{customer_name}}, your pickup order {{order_number}} ({{total_amount}}) has been marked collected. Reach out anytime for warranty or installation guidance.',
    'gonal_pickup_collected_v1',
    'Hi {{1}}, thank you for collecting your Gonal order {{2}} at our Sakoli showroom! For warranty/support: {{3}}'
  )
on conflict (event_key) do nothing;

-- ----------------------------------------------------------------------------
-- 5. PII-MINIMAL IDEMPOTENT NOTIFICATION LOGS & RETRY QUEUE
-- ----------------------------------------------------------------------------

create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  event_key text not null,
  audience text not null check (audience in ('customer', 'admin')),
  channel text not null check (channel in ('whatsapp', 'email')),
  provider text not null,
  order_id uuid references public.orders(id) on delete set null,
  order_number text,
  product_id uuid references public.products(id) on delete set null,
  recipient_masked text not null,
  recipient_hash text not null,
  template_key text,
  rendered_summary text,
  context_snapshot jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (
      status in (
        'pending',
        'sent',
        'delivered',
        'read',
        'failed',
        'skipped_opt_out',
        'simulated'
      )
    ),
  provider_message_id text,
  provider_status text,
  error_message text,
  attempt_count integer not null default 1 check (attempt_count >= 0),
  last_attempt_at timestamptz not null default now(),
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notification_logs enable row level security;

create index if not exists idx_notification_logs_created
  on public.notification_logs(created_at desc);

create index if not exists idx_notification_logs_status
  on public.notification_logs(status, created_at desc);

create index if not exists idx_notification_logs_order
  on public.notification_logs(order_id);

create index if not exists idx_notification_logs_provider_msg
  on public.notification_logs(provider_message_id)
  where provider_message_id is not null;

create or replace trigger trg_notification_logs_updated_at
  before update on public.notification_logs
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. IN-APP ADMIN OPERATIONAL ALERTS INBOX
-- ----------------------------------------------------------------------------

create table if not exists public.admin_alerts (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text unique,
  alert_type text not null,
  severity text not null default 'info'
    check (severity in ('info', 'warning', 'critical')),
  title text not null,
  message text not null,
  entity_type text,
  entity_id text,
  action_href text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.admin_alerts enable row level security;

create index if not exists idx_admin_alerts_unread
  on public.admin_alerts(is_read, created_at desc);

-- ----------------------------------------------------------------------------
-- 7. GLOBAL OPT-OUT REGISTRY (GUEST + REGISTERED WHATSAPP STOP / EMAIL OPT-OUT)
-- ----------------------------------------------------------------------------

create table if not exists public.notification_opt_outs (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('whatsapp', 'email')),
  contact_hash text not null,
  contact_masked text not null,
  source text not null default 'customer'
    check (source in ('checkout', 'account', 'whatsapp_stop', 'admin', 'customer')),
  created_at timestamptz not null default now(),
  unique (channel, contact_hash)
);

alter table public.notification_opt_outs enable row level security;

create index if not exists idx_notification_opt_outs_lookup
  on public.notification_opt_outs(channel, contact_hash);

-- ----------------------------------------------------------------------------
-- 8. RLS POLICIES & LEAST-PRIVILEGE GRANTS
-- ----------------------------------------------------------------------------

-- notification_settings
create policy "Admins read notification settings"
  on public.notification_settings for select
  using (public.is_admin());

create policy "Managers and owners update notification settings"
  on public.notification_settings for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

-- notification_event_rules
create policy "Admins read notification event rules"
  on public.notification_event_rules for select
  using (public.is_admin());

create policy "Managers and owners update notification event rules"
  on public.notification_event_rules for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

-- notification_templates
create policy "Admins read notification templates"
  on public.notification_templates for select
  using (public.is_admin());

create policy "Managers and owners update notification templates"
  on public.notification_templates for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

-- notification_logs (read-only for admins; writes strictly server service_role)
create policy "Admins read notification logs"
  on public.notification_logs for select
  using (public.is_admin());

-- admin_alerts (admins read & mark read; inserts strictly server service_role)
create policy "Admins read admin alerts"
  on public.admin_alerts for select
  using (public.is_admin());

create policy "Admins update read state on admin alerts"
  on public.admin_alerts for update
  using (public.is_admin())
  with check (public.is_admin());

-- notification_opt_outs (admins read; owners/managers can remove opt-out if requested)
create policy "Admins read notification opt outs"
  on public.notification_opt_outs for select
  using (public.is_admin());

create policy "Managers and owners manage notification opt outs"
  on public.notification_opt_outs for delete
  using (public.is_owner_or_manager());

-- Least-privilege table grants (ZERO anon access to any notification table!)
grant select, update on
  public.notification_settings,
  public.notification_event_rules,
  public.notification_templates,
  public.admin_alerts
to authenticated;

grant select on public.notification_logs to authenticated;
grant select, delete on public.notification_opt_outs to authenticated;

-- ----------------------------------------------------------------------------
-- 9. UPGRADE ORDER CREATION RPCs WITH CONSENT FLAGS (ZERO-DOWNTIME DEFAULTS)
-- ----------------------------------------------------------------------------

drop function if exists public.create_order_atomic(
  uuid, text, text, text, jsonb, text, text, text, text, numeric, text, text, text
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
  p_delivery_zone_name text default null,
  p_whatsapp_opt_in boolean default true,
  p_email_opt_in boolean default true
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
    inventory_state,
    whatsapp_opt_in,
    email_opt_in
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
    'none',
    coalesce(p_whatsapp_opt_in, true),
    coalesce(p_email_opt_in, true)
  )
  returning id into v_order_id;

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
  uuid, text, text, text, jsonb, text, text, text, text, numeric, text, text, text, boolean, boolean
) from public, anon, authenticated;

grant execute on function public.create_order_atomic(
  uuid, text, text, text, jsonb, text, text, text, text, numeric, text, text, text, boolean, boolean
) to service_role;

drop function if exists public.create_guest_order_atomic(
  jsonb, text, text, text, jsonb, text, text, text, text, text, numeric, text, text, text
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
  p_delivery_zone_name text default null,
  p_whatsapp_opt_in boolean default true,
  p_email_opt_in boolean default true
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
    inventory_state,
    whatsapp_opt_in,
    email_opt_in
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
    'none',
    coalesce(p_whatsapp_opt_in, true),
    coalesce(p_email_opt_in, true)
  )
  returning id into v_order_id;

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
  jsonb, text, text, text, jsonb, text, text, text, text, text, numeric, text, text, text, boolean, boolean
) from public, anon, authenticated;

grant execute on function public.create_guest_order_atomic(
  jsonb, text, text, text, jsonb, text, text, text, text, text, numeric, text, text, text, boolean, boolean
) to service_role;

-- ============================================================================
-- REVERSIBLE ROLLBACK REFERENCE (run manually ONLY if rolling back M10):
--   drop table if exists public.notification_opt_outs;
--   drop table if exists public.admin_alerts;
--   drop table if exists public.notification_logs;
--   drop table if exists public.notification_templates;
--   drop table if exists public.notification_event_rules;
--   drop table if exists public.notification_settings;
--   -- Re-run M9 create_order_atomic / create_guest_order_atomic if desired.
--   -- Existing profiles, orders, inventory, and delivery data remain intact.
-- ============================================================================
