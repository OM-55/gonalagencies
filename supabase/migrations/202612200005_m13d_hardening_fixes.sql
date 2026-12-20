-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M13.8 PRODUCTION AUDIT HARDENING FIXES
-- Migration: 202612200005_m13d_hardening_fixes.sql
-- Run after: 202612200004_m13c_support_tickets.sql
--
-- Fixes verified in M13 Production Acceptance Audit:
--   1. [HIGH] Cross-flow double-restock guard: `update_order_status_atomic`
--      now subtracts `order_items.returned_qty` when restocking on cancel, and
--      `process_return_inventory_atomic` marks `orders.inventory_state = 'restocked'`
--      once all order items are returned — blocking Return -> Cancel double restock.
--   2. [HIGH] Explicit `service_role` grants: `SELECT` on `user_roles` & `roles`
--      (so Admin Support Ticket staff assignment dropdown always loads) and
--      `UPDATE` on `orders` (so return status transitions sync `order_status`).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXPLICIT SERVICE_ROLE GRANTS (ZERO CHANGE TO ANON OR AUTHENTICATED RLS)
-- ----------------------------------------------------------------------------

grant select on public.user_roles, public.roles to service_role;
grant update on public.orders to service_role;

-- ----------------------------------------------------------------------------
-- 2. HARDEN `update_order_status_atomic` TO NEVER RESTOCK ALREADY-RETURNED QTY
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
  v_base_qty integer;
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

  -- EXACT-ONCE cross-flow restock guard:
  --   1) Only when transitioning to cancelled AND inventory_state = 'deducted' AND restocked_at IS NULL.
  --   2) Subtracts `order_items.returned_qty` so units already processed by a return are NEVER restocked twice.
  if p_restock_on_cancel
     and p_next_status = 'cancelled'
     and v_order.inventory_state = 'deducted'
     and v_order.restocked_at is null then
    for v_item in
      select oi.product_id, oi.quantity, oi.stock_deducted_qty, coalesce(oi.returned_qty, 0) as returned_qty, i.stock_qty
      from public.order_items oi
      join public.inventory i on i.product_id = oi.product_id
      where oi.order_id = p_order_id
        and oi.product_id is not null
      order by oi.product_id asc
      for update of i
    loop
      v_base_qty := case
        when v_item.stock_deducted_qty > 0 then v_item.stock_deducted_qty
        else v_item.quantity
      end;
      v_restore_qty := greatest(0, v_base_qty - v_item.returned_qty);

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
-- 3. HARDEN `process_return_inventory_atomic` TO MARK ORDER RESTOCKED WHEN FULL
-- ----------------------------------------------------------------------------

create or replace function public.process_return_inventory_atomic(
  p_return_request_id uuid,
  p_action text, -- 'restocked' | 'damaged_no_restock' | 'replacement_dispatched'
  p_condition text, -- 'resellable' | 'damaged_defective' | 'wrong_item'
  p_actor_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.return_requests%rowtype;
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_inv public.inventory%rowtype;
  v_stock_before integer := 0;
  v_stock_after integer := 0;
  v_delta integer := 0;
  v_reason text;
  v_unreturned_items integer := 0;
begin
  if p_action not in ('restocked', 'damaged_no_restock', 'replacement_dispatched') then
    raise exception 'INVALID_ACTION: Unsupported return stock action.';
  end if;

  select * into v_req
  from public.return_requests
  where id = p_return_request_id
  for update;

  if not found then
    raise exception 'RETURN_NOT_FOUND: Return request does not exist.';
  end if;

  -- EXACT-ONCE GUARD #1: never process inventory twice for the same return request
  if v_req.stock_processed_at is not null or v_req.stock_action <> 'none' then
    raise exception 'STOCK_ALREADY_PROCESSED: Inventory has already been processed (%) for %.',
      v_req.stock_action, v_req.return_number;
  end if;

  select * into v_order
  from public.orders
  where id = v_req.order_id
  for update;

  -- EXACT-ONCE GUARD #2: never restock an order that was already restocked on cancellation
  if p_action = 'restocked' and v_order.inventory_state = 'restocked' then
    raise exception 'ORDER_ALREADY_RESTOCKED: This order was already restocked previously and cannot be restocked again.';
  end if;

  select * into v_item
  from public.order_items
  where id = v_req.order_item_id
  for update;

  if v_req.product_id is not null then
    select * into v_inv
    from public.inventory
    where product_id = v_req.product_id
    for update;

    if found then
      v_stock_before := v_inv.stock_qty;

      if p_action = 'restocked' then
        if p_condition <> 'resellable' then
          raise exception 'CONDITION_MISMATCH: Only resellable returned units may be added back to sellable stock.';
        end if;
        v_delta := v_req.quantity;
        v_stock_after := v_stock_before + v_delta;
        v_reason := 'return_restock';

        update public.inventory
        set stock_qty = v_stock_after
        where product_id = v_req.product_id;

      elsif p_action = 'replacement_dispatched' then
        if v_stock_before < v_req.quantity then
          raise exception 'INSUFFICIENT_STOCK: Only % unit(s) available in stock to dispatch replacement.', v_stock_before;
        end if;
        v_delta := -v_req.quantity;
        v_stock_after := v_stock_before + v_delta;
        v_reason := 'replacement_dispatch';

        update public.inventory
        set stock_qty = v_stock_after
        where product_id = v_req.product_id;

      else
        -- damaged_no_restock: log 0-delta audit movement so damaged goods are NOT resold
        v_delta := 0;
        v_stock_after := v_stock_before;
        v_reason := 'return_damaged_writeoff';
      end if;

      insert into public.inventory_movements (
        product_id, delta, reason, reference_id, actor_id, stock_before, stock_after, note
      ) values (
        v_req.product_id,
        v_delta,
        v_reason,
        v_req.id,
        p_actor_id,
        v_stock_before,
        v_stock_after,
        coalesce(
          nullif(trim(coalesce(p_note, '')), ''),
          v_req.return_number || ' (' || replace(p_action, '_', ' ') || ')'
        )
      );
    end if;
  end if;

  if p_action in ('restocked', 'damaged_no_restock') then
    update public.order_items
    set returned_qty = least(quantity, returned_qty + v_req.quantity)
    where id = v_req.order_item_id;

    -- If every unit across the entire order has now been returned/processed,
    -- lock `orders.inventory_state = 'restocked'` so a later cancel can never double-restock.
    select count(*) into v_unreturned_items
    from public.order_items
    where order_id = v_order.id
      and returned_qty < quantity;

    if v_unreturned_items = 0 then
      update public.orders
      set
        inventory_state = 'restocked',
        restocked_at = coalesce(restocked_at, now())
      where id = v_order.id;
    end if;
  end if;

  update public.return_requests
  set
    inspection_condition = p_condition,
    stock_action = p_action,
    stock_processed_at = now(),
    status = case when status in ('approved', 'pickup_pending') then 'received' else status end,
    processed_by = p_actor_id
  where id = v_req.id;

  return jsonb_build_object(
    'return_id', v_req.id,
    'stock_action', p_action,
    'delta', v_delta,
    'stock_before', v_stock_before,
    'stock_after', v_stock_after
  );
end;
$$;

revoke all on function public.process_return_inventory_atomic(
  uuid, text, text, uuid, text
) from public, anon, authenticated;

grant execute on function public.process_return_inventory_atomic(
  uuid, text, text, uuid, text
) to service_role;

notify pgrst, 'reload schema';
