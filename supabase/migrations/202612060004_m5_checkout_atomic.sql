-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M5 CHECKOUT IDEMPOTENCY & ATOMIC ORDER RPCs
-- Run after:
--   202612020001_initial_schema.sql
--   202612020002_rls_and_storage.sql
--   202612060003_table_grants.sql
--
-- Security guarantees:
--   1. ZERO existing RLS policies or table grants are weakened or modified.
--   2. Order placement & stock deduction run inside a single ACID transaction
--      executable ONLY by `service_role` (after server-side auth checks).
--   3. Client-supplied prices & payment statuses are NEVER trusted; prices are
--      always read live from `public.products` and initial payment_status is
--      strictly `unpaid` (COD) or `pending` (online/UPI pending verification).
--   4. Idempotency key prevents duplicate orders on retries/double-clicks.
-- ============================================================================

-- 1. Idempotency key on orders to prevent duplicate order creation
alter table public.orders
  add column if not exists idempotency_key text;

create unique index if not exists idx_orders_user_idempotency
  on public.orders(user_id, idempotency_key)
  where idempotency_key is not null;

-- 2. Provider-independent payment provider allowlist (backward compatible)
alter table public.payments
  drop constraint if exists payments_provider_check;

alter table public.payments
  add constraint payments_provider_check
  check (
    provider in (
      'cod',
      'upi_manual',
      'upi_psp',
      'razorpay',
      'cashfree',
      'payu',
      'phonepe',
      'manual'
    )
  );

-- 3. Atomic server-only order creation + stock lock/deduction + cart clear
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
  p_delivery_fee numeric default 0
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
  v_delivery_fee numeric(12, 2) := greatest(0, coalesce(p_delivery_fee, 0));
  v_total numeric(12, 2) := 0;
  v_order_id uuid;
  v_order_number text;
  v_payment_status text;
  v_clean_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_primary_image text;
  v_deduct_qty integer;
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
    idempotency_key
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
    v_clean_key
  )
  returning id into v_order_id;

  -- Pass 2: Snapshot order_items + deduct inventory + record inventory_movements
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
        p_user_id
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
      'order_number', v_order_number
    )
  );

  -- Clear user's cart after successful order creation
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
    'already_existed', false
  );
end;
$$;

revoke all on function public.create_order_atomic(
  uuid, text, text, text, jsonb, text, text, text, text, numeric
) from public, anon, authenticated;

grant execute on function public.create_order_atomic(
  uuid, text, text, text, jsonb, text, text, text, text, numeric
) to service_role;

-- 4. Atomic admin/staff order status update (with optional restock on cancel)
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
      'changed', false
    );
  end if;

  update public.orders
  set order_status = p_next_status
  where id = p_order_id;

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

  -- Restock only when transitioning into cancelled for the first time
  if p_restock_on_cancel
     and p_next_status = 'cancelled'
     and v_order.order_status <> 'cancelled' then
    for v_item in
      select product_id, quantity
      from public.order_items
      where order_id = p_order_id
        and product_id is not null
      order by product_id asc
    loop
      update public.inventory
      set stock_qty = stock_qty + v_item.quantity
      where product_id = v_item.product_id;

      insert into public.inventory_movements (
        product_id,
        delta,
        reason,
        reference_id,
        actor_id
      ) values (
        v_item.product_id,
        v_item.quantity,
        'order_cancelled_restock',
        p_order_id,
        p_actor_id
      );
    end loop;
  end if;

  return jsonb_build_object(
    'order_id', v_order.id,
    'from_status', v_order.order_status,
    'to_status', p_next_status,
    'changed', true
  );
end;
$$;

revoke all on function public.update_order_status_atomic(
  uuid, text, uuid, text, boolean
) from public, anon, authenticated;

grant execute on function public.update_order_status_atomic(
  uuid, text, uuid, text, boolean
) to service_role;

-- 5. Atomic owner/manager payment verification (updates orders + payments + history)
create or replace function public.verify_order_payment_atomic(
  p_order_id uuid,
  p_provider text,
  p_provider_payment_id text,
  p_actor_id uuid,
  p_note text default null,
  p_raw_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_payment_id uuid;
  v_now timestamptz := now();
  v_clean_ref text := trim(coalesce(p_provider_payment_id, ''));
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND: Order does not exist.';
  end if;

  if v_order.payment_status = 'paid' then
    return jsonb_build_object(
      'order_id', v_order.id,
      'already_paid', true,
      'provider_payment_id', v_clean_ref
    );
  end if;

  if v_clean_ref = '' then
    v_clean_ref := 'MANUAL-' || v_order.order_number;
  end if;

  update public.orders
  set payment_status = 'paid'
  where id = p_order_id;

  select id into v_payment_id
  from public.payments
  where order_id = p_order_id
  order by created_at desc
  limit 1;

  if v_payment_id is not null then
    update public.payments
    set
      status = 'captured',
      provider_payment_id = v_clean_ref,
      verified_at = v_now,
      raw_payload = coalesce(p_raw_payload, '{}'::jsonb)
    where id = v_payment_id;
  else
    insert into public.payments (
      order_id,
      provider,
      provider_payment_id,
      amount,
      currency,
      status,
      verified_at,
      raw_payload
    ) values (
      p_order_id,
      coalesce(nullif(trim(p_provider), ''), 'manual'),
      v_clean_ref,
      v_order.total_amount,
      'INR',
      'captured',
      v_now,
      coalesce(p_raw_payload, '{}'::jsonb)
    );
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
    v_order.order_status,
    'Payment verified as Paid (Ref: ' || v_clean_ref || ')' ||
      case
        when nullif(trim(coalesce(p_note, '')), '') is not null
          then ' — ' || trim(p_note)
        else ''
      end,
    p_actor_id
  );

  return jsonb_build_object(
    'order_id', v_order.id,
    'already_paid', false,
    'provider_payment_id', v_clean_ref
  );
end;
$$;

revoke all on function public.verify_order_payment_atomic(
  uuid, text, text, uuid, text, jsonb
) from public, anon, authenticated;

grant execute on function public.verify_order_payment_atomic(
  uuid, text, text, uuid, text, jsonb
) to service_role;

-- ============================================================================
-- REVERSIBLE ROLLBACK REFERENCE (run manually ONLY if rolling back M5):
--   drop function if exists public.verify_order_payment_atomic(uuid, text, text, uuid, text, jsonb);
--   drop function if exists public.update_order_status_atomic(uuid, text, uuid, text, boolean);
--   drop function if exists public.create_order_atomic(uuid, text, text, text, jsonb, text, text, text, text, numeric);
--   drop index if exists public.idx_orders_user_idempotency;
--   alter table public.orders drop column if exists idempotency_key;
-- ============================================================================
