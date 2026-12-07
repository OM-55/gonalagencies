-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M6 GUEST CHECKOUT & SECURE ORDER TRACKING RPCs
-- Run after:
--   202612020001_initial_schema.sql
--   202612020002_rls_and_storage.sql
--   202612060003_table_grants.sql
--   202612060004_m5_checkout_atomic.sql
--
-- Security guarantees:
--   1. ZERO existing RLS policies or table grants are weakened or modified.
--      Guest orders (`user_id is null`) remain completely unreadable via anon
--      or other customer JWTs; only admins (`is_admin()`) or verified server
--      RPC checks (order_number + token hash or verified phone) can read them.
--   2. Client-supplied prices & payment statuses are NEVER trusted; prices are
--      always read live from `public.products` inside an ACID transaction.
--   3. Guest idempotency index prevents duplicate guest orders on retries.
--   4. Only orders with `user_id is null` can be claimed by a registered user
--      after verified phone or email match (`claim_guest_order_atomic`).
-- ============================================================================

-- 1. Store SHA-256 hash of guest tracking token (never store raw token)
alter table public.orders
  add column if not exists guest_access_token_hash text;

-- 2. Partial unique index for guest idempotency (since NULL != NULL in PG unique indexes)
create unique index if not exists idx_orders_guest_idempotency
  on public.orders(idempotency_key)
  where user_id is null and idempotency_key is not null;

-- 3. Atomic server-only GUEST order creation + stock lock/deduction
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
  p_delivery_fee numeric default 0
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
  v_delivery_fee numeric(12, 2) := greatest(0, coalesce(p_delivery_fee, 0));
  v_total numeric(12, 2) := 0;
  v_order_id uuid;
  v_order_number text;
  v_payment_status text;
  v_clean_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_clean_hash text := nullif(trim(coalesce(p_guest_token_hash, '')), '');
  v_primary_image text;
  v_deduct_qty integer;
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

  -- Serialize concurrent retries for the exact same guest idempotency_key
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
      'already_existed', true
    );
  end if;

  -- Count distinct requested product IDs so missing/deleted products fail loudly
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

  -- Generate collision-safe IST date-prefixed order number using pg_catalog gen_random_uuid()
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
    guest_access_token_hash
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
    v_clean_hash
  )
  returning id into v_order_id;

  -- Pass 2: Snapshot order_items + deduct inventory + record inventory_movements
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

    insert into public.order_items (
      order_id,
      product_id,
      product_title_snapshot,
      sku_snapshot,
      image_url_snapshot,
      unit_price,
      unit_mrp,
      quantity,
      line_total
    ) values (
      v_order_id,
      v_item.product_id,
      v_item.product_name,
      v_item.product_sku,
      v_primary_image,
      v_item.selling_price,
      v_item.mrp,
      v_item.quantity,
      round(v_item.selling_price * v_item.quantity, 2)
    );

    v_deduct_qty := least(v_item.stock_qty, v_item.quantity);
    if v_deduct_qty > 0 then
      update public.inventory
      set stock_qty = stock_qty - v_deduct_qty
      where product_id = v_item.product_id;

      insert into public.inventory_movements (
        product_id,
        delta,
        reason,
        reference_id,
        actor_id
      ) values (
        v_item.product_id,
        -v_deduct_qty,
        'order_placed',
        v_order_id,
        null
      );
    end if;
  end loop;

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
    'already_existed', false
  );
end;
$$;

revoke all on function public.create_guest_order_atomic(
  jsonb, text, text, text, jsonb, text, text, text, text, text, numeric
) from public, anon, authenticated;

grant execute on function public.create_guest_order_atomic(
  jsonb, text, text, text, jsonb, text, text, text, text, text, numeric
) to service_role;

-- 4. Server-only verified guest order reader (strictly called after server token/phone check)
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
    'notes', v_order.notes,
    'guest_access_token_hash', v_order.guest_access_token_hash,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'order_items', v_items,
    'order_status_history', v_history,
    'payments', v_payments
  );
end;
$$;

revoke all on function public.get_order_for_server_verification(text)
  from public, anon, authenticated;

grant execute on function public.get_order_for_server_verification(text)
  to service_role;

-- 5. Securely associate an eligible guest order (`user_id is null`) with a registered customer
create or replace function public.claim_guest_order_atomic(
  p_user_id uuid,
  p_order_number text,
  p_phone_last10 text,
  p_user_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_order_phone_last10 text;
  v_clean_phone text := right(regexp_replace(coalesce(p_phone_last10, ''), '[^0-9]', '', 'g'), 10);
  v_clean_email text := lower(trim(coalesce(p_user_email, '')));
  v_phone_match boolean := false;
  v_email_match boolean := false;
begin
  if p_user_id is null then
    raise exception 'UNAUTHORIZED: Sign in required to link a guest order.';
  end if;

  select * into v_order
  from public.orders
  where upper(order_number) = upper(trim(coalesce(p_order_number, '')))
  for update;

  if not found then
    raise exception 'ORDER_NOT_MATCHED: Order not found or verification details did not match.';
  end if;

  -- Already linked to this same user -> idempotent success
  if v_order.user_id = p_user_id then
    return jsonb_build_object(
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'already_linked', true
    );
  end if;

  -- Never allow stealing an order that already belongs to another customer!
  if v_order.user_id is not null then
    raise exception 'ORDER_NOT_MATCHED: Order not found or verification details did not match.';
  end if;

  v_order_phone_last10 := right(regexp_replace(coalesce(v_order.customer_phone, ''), '[^0-9]', '', 'g'), 10);

  v_phone_match := length(v_clean_phone) = 10 and v_order_phone_last10 = v_clean_phone;
  v_email_match := v_clean_email <> '' and lower(trim(coalesce(v_order.customer_email, ''))) = v_clean_email;

  if not (v_phone_match or v_email_match) then
    raise exception 'ORDER_NOT_MATCHED: Order not found or verification details did not match.';
  end if;

  update public.orders
  set user_id = p_user_id
  where id = v_order.id
    and user_id is null;

  insert into public.order_status_history (
    order_id,
    from_status,
    to_status,
    note,
    actor_id
  ) values (
    v_order.id,
    v_order.order_status,
    v_order.order_status,
    'Guest order securely linked to customer account.',
    p_user_id
  );

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'already_linked', false
  );
end;
$$;

revoke all on function public.claim_guest_order_atomic(uuid, text, text, text)
  from public, anon, authenticated;

grant execute on function public.claim_guest_order_atomic(uuid, text, text, text)
  to service_role;

-- ============================================================================
-- REVERSIBLE ROLLBACK REFERENCE (run manually ONLY if rolling back M6):
--   drop function if exists public.claim_guest_order_atomic(uuid, text, text, text);
--   drop function if exists public.get_order_for_server_verification(text);
--   drop function if exists public.create_guest_order_atomic(jsonb, text, text, text, jsonb, text, text, text, text, text, numeric);
--   drop index if exists public.idx_orders_guest_idempotency;
--   alter table public.orders drop column if exists guest_access_token_hash;
-- ============================================================================
