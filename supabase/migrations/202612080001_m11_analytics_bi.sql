-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M11: ANALYTICS & BUSINESS INTELLIGENCE
-- Migration: 202612080001_m11_analytics_bi.sql
-- Run after: 202612070008_m10_service_role_grants.sql
--
-- Design & Security Guarantees:
--   1. Strictly additive. Zero destructive changes to existing tables.
--   2. Reuses existing `orders`, `order_items`, `order_deliveries`, `products`,
--      `inventory`, `inventory_movements`, `in_store_sales`, `categories`,
--      `brands`, and `profiles`. Zero duplicate fact tables.
--   3. Adds optional nullable `cost_price` on `products` (and snapshot columns)
--      so Cost-Based Inventory Valuation & Estimated Gross Profit unlock only
--      when reliable cost prices exist.
--   4. Adds 5 justified read-performance indexes for IST date-range BI queries.
--   5. Provides 4 read-only, IST (`Asia/Kolkata`) server-aggregated RPCs
--      strictly restricted to `owner` & `manager` (`public.is_owner_or_manager()`).
--      Zero raw customer PII (phone/email/address) is ever returned.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE OPTIONAL COST-PRICE COLUMNS (NULLABLE — ZERO BREAKING IMPACT)
-- ----------------------------------------------------------------------------

alter table public.products
  add column if not exists cost_price numeric(12, 2)
    check (cost_price is null or cost_price >= 0);

alter table public.order_items
  add column if not exists unit_cost_snapshot numeric(12, 2)
    check (unit_cost_snapshot is null or unit_cost_snapshot >= 0);

alter table public.in_store_sales
  add column if not exists unit_cost_snapshot numeric(12, 2)
    check (unit_cost_snapshot is null or unit_cost_snapshot >= 0);

-- ----------------------------------------------------------------------------
-- 2. JUSTIFIED ANALYTICS INDEXES
-- ----------------------------------------------------------------------------

create index if not exists idx_orders_created_at_desc
  on public.orders(created_at desc);

create index if not exists idx_orders_fulfillment_created
  on public.orders(fulfillment_type, created_at desc);

create index if not exists idx_orders_payment_method_status
  on public.orders(payment_method, payment_status, created_at desc);

create index if not exists idx_order_items_product_id
  on public.order_items(product_id);

create index if not exists idx_inventory_movements_created_reason
  on public.inventory_movements(created_at desc, reason);

-- Ensure service_role also has read access to supporting tables for server exports
grant select on
  public.categories,
  public.brands,
  public.in_store_sales,
  public.inventory_movements,
  public.profiles,
  public.payments
to service_role;

-- ----------------------------------------------------------------------------
-- 3. RPC 1: SALES, ORDERS, COD & FINANCIAL ANALYTICS (IST Asia/Kolkata)
-- ----------------------------------------------------------------------------

create or replace function public.get_analytics_sales_orders_rpc(
  p_start_date date,
  p_end_date date,
  p_granularity text default 'day',
  p_status text default null,
  p_fulfillment text default null,
  p_category_id uuid default null,
  p_brand_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_gran text := case
    when p_granularity in ('day', 'week', 'month') then p_granularity
    else 'day'
  end;
  v_days integer := greatest(1, (p_end_date - p_start_date) + 1);
  v_prev_start date := p_start_date - v_days;
  v_prev_end date := p_start_date - 1;
  v_current jsonb;
  v_previous jsonb;
  v_status_breakdown jsonb;
  v_trends jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_owner_or_manager() then
    raise exception 'FORBIDDEN: Analytics access is restricted to owners and managers.';
  end if;

  -- Current period KPIs & Financial Breakdown
  with scoped_orders as (
    select
      o.id,
      o.subtotal,
      o.discount_amount,
      o.delivery_fee,
      o.total_amount,
      o.payment_method,
      o.payment_status,
      o.order_status,
      o.fulfillment_type,
      (o.created_at at time zone 'Asia/Kolkata')::date as ist_date,
      od.delivery_status
    from public.orders o
    left join public.order_deliveries od on od.order_id = o.id
    where (o.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and (p_status is null or p_status = '' or o.order_status = p_status)
      and (p_fulfillment is null or p_fulfillment = '' or o.fulfillment_type = p_fulfillment)
      and (
        (p_category_id is null and p_brand_id is null)
        or exists (
          select 1
          from public.order_items oi
          join public.products pr on pr.id = oi.product_id
          where oi.order_id = o.id
            and (p_category_id is null or pr.category_id = p_category_id)
            and (p_brand_id is null or pr.brand_id = p_brand_id)
        )
      )
  ),
  item_metrics as (
    select
      coalesce(sum(greatest(0, oi.unit_mrp - oi.unit_price) * oi.quantity), 0)::numeric(14, 2) as mrp_savings,
      coalesce(sum(oi.quantity), 0)::integer as total_valid_units,
      coalesce(
        sum(
          case
            when coalesce(oi.unit_cost_snapshot, pr.cost_price) is not null
              then (oi.unit_price - coalesce(oi.unit_cost_snapshot, pr.cost_price)) * oi.quantity
            else 0
          end
        ),
        0
      )::numeric(14, 2) as estimated_gross_profit,
      coalesce(
        sum(
          case
            when coalesce(oi.unit_cost_snapshot, pr.cost_price) is not null
              then oi.line_total
            else 0
          end
        ),
        0
      )::numeric(14, 2) as cost_covered_revenue,
      coalesce(
        sum(
          case
            when coalesce(oi.unit_cost_snapshot, pr.cost_price) is not null
              then oi.quantity
            else 0
          end
        ),
        0
      )::integer as cost_covered_units
    from public.order_items oi
    join scoped_orders so on so.id = oi.order_id
    left join public.products pr on pr.id = oi.product_id
    where so.order_status not in ('cancelled', 'returned', 'refunded')
      and (p_category_id is null or pr.category_id = p_category_id)
      and (p_brand_id is null or pr.brand_id = p_brand_id)
  ),
  showroom_metrics as (
    select
      coalesce(sum(s.sale_amount), 0)::numeric(14, 2) as showroom_revenue,
      coalesce(sum(s.quantity), 0)::integer as showroom_units,
      count(*)::integer as showroom_count
    from public.in_store_sales s
    left join public.products pr on pr.id = s.product_id
    where (s.sold_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and (p_category_id is null or pr.category_id = p_category_id)
      and (p_brand_id is null or pr.brand_id = p_brand_id)
  ),
  order_agg as (
    select
      count(*)::integer as total_orders_count,
      count(*) filter (where order_status not in ('cancelled', 'returned', 'refunded'))::integer as valid_orders_count,
      coalesce(sum(subtotal) filter (where order_status not in ('cancelled', 'returned', 'refunded')), 0)::numeric(14, 2) as gross_product_sales,
      coalesce(sum(discount_amount) filter (where order_status not in ('cancelled', 'returned', 'refunded')), 0)::numeric(14, 2) as discounts,
      coalesce(sum(delivery_fee) filter (where order_status not in ('cancelled', 'returned', 'refunded')), 0)::numeric(14, 2) as delivery_charges,
      coalesce(sum(total_amount) filter (where order_status not in ('cancelled', 'returned', 'refunded')), 0)::numeric(14, 2) as net_order_value,
      coalesce(sum(total_amount) filter (where order_status = 'delivered'), 0)::numeric(14, 2) as delivered_revenue,
      coalesce(sum(total_amount) filter (where payment_method = 'cod' and payment_status = 'paid' and order_status not in ('cancelled', 'returned', 'refunded')), 0)::numeric(14, 2) as cod_collected_amount,
      count(*) filter (where payment_method = 'cod' and payment_status = 'paid' and order_status not in ('cancelled', 'returned', 'refunded'))::integer as cod_collected_count,
      coalesce(sum(total_amount) filter (where payment_method = 'cod' and payment_status in ('unpaid', 'pending') and order_status not in ('cancelled', 'returned', 'refunded')), 0)::numeric(14, 2) as cod_outstanding_amount,
      count(*) filter (where payment_method = 'cod' and payment_status in ('unpaid', 'pending') and order_status not in ('cancelled', 'returned', 'refunded'))::integer as cod_outstanding_count,
      coalesce(sum(total_amount) filter (where order_status = 'cancelled'), 0)::numeric(14, 2) as cancelled_order_value,
      count(*) filter (where order_status = 'cancelled')::integer as cancelled_order_count,
      coalesce(sum(total_amount) filter (where order_status in ('returned', 'refunded') or payment_status = 'refunded'), 0)::numeric(14, 2) as refunded_order_value,
      count(*) filter (where order_status in ('returned', 'refunded') or payment_status = 'refunded')::integer as refunded_order_count,
      count(*) filter (where payment_status = 'partial_refund')::integer as partial_refund_count,
      -- Status breakdown counts
      count(*) filter (where order_status = 'placed')::integer as st_pending,
      count(*) filter (where order_status = 'confirmed')::integer as st_confirmed,
      count(*) filter (where order_status = 'processing')::integer as st_processing,
      count(*) filter (where order_status = 'dispatched')::integer as st_dispatched,
      count(*) filter (where order_status = 'out_for_delivery')::integer as st_out_for_delivery,
      count(*) filter (where order_status = 'delivered')::integer as st_delivered,
      count(*) filter (where order_status = 'delivery_failed' or delivery_status = 'failed_attempt')::integer as st_failed_deliveries,
      count(*) filter (where order_status in ('return_requested', 'returned'))::integer as st_returned,
      count(*) filter (where order_status = 'refunded')::integer as st_refunded,
      count(*) filter (where fulfillment_type = 'store_pickup')::integer as st_pickup_orders,
      count(*) filter (where fulfillment_type = 'delivery')::integer as st_delivery_orders,
      count(*) filter (where payment_method = 'cod')::integer as st_cod_orders
    from scoped_orders
  )
  select
    jsonb_build_object(
      'grossProductSales', oa.gross_product_sales,
      'mrpSavings', im.mrp_savings,
      'discounts', oa.discounts,
      'deliveryCharges', oa.delivery_charges,
      'netOrderValue', oa.net_order_value,
      'deliveredRevenue', oa.delivered_revenue,
      'validOrdersCount', oa.valid_orders_count,
      'totalOrdersCount', oa.total_orders_count,
      'averageOrderValue', case when oa.valid_orders_count > 0 then round(oa.net_order_value / oa.valid_orders_count, 2) else 0 end,
      'showroomSalesRevenue', sm.showroom_revenue,
      'showroomSalesUnits', sm.showroom_units,
      'showroomSalesCount', sm.showroom_count,
      'combinedStoreRevenue', (oa.net_order_value + sm.showroom_revenue),
      'codCollectedAmount', oa.cod_collected_amount,
      'codCollectedCount', oa.cod_collected_count,
      'codOutstandingAmount', oa.cod_outstanding_amount,
      'codOutstandingCount', oa.cod_outstanding_count,
      'cancelledOrderValue', oa.cancelled_order_value,
      'cancelledOrderCount', oa.cancelled_order_count,
      'refundedOrderValue', oa.refunded_order_value,
      'refundedOrderCount', oa.refunded_order_count,
      'partialRefundCount', oa.partial_refund_count,
      'estimatedGrossProfit', case when im.cost_covered_units > 0 then im.estimated_gross_profit else null end,
      'costCoveredRevenue', im.cost_covered_revenue,
      'costCoveredUnits', im.cost_covered_units,
      'totalValidUnits', im.total_valid_units
    ),
    jsonb_build_object(
      'totalOrders', oa.total_orders_count,
      'pending', oa.st_pending,
      'confirmed', oa.st_confirmed,
      'processing', oa.st_processing,
      'dispatched', oa.st_dispatched,
      'outForDelivery', oa.st_out_for_delivery,
      'delivered', oa.st_delivered,
      'cancelled', oa.cancelled_order_count,
      'failedDeliveries', oa.st_failed_deliveries,
      'returned', oa.st_returned,
      'refunded', oa.st_refunded,
      'pickupOrders', oa.st_pickup_orders,
      'deliveryOrders', oa.st_delivery_orders,
      'codOrders', oa.st_cod_orders
    )
  into v_current, v_status_breakdown
  from order_agg oa, item_metrics im, showroom_metrics sm;

  -- Previous equivalent period KPIs for period-over-period comparison
  with prev_orders as (
    select
      o.subtotal,
      o.total_amount,
      o.order_status
    from public.orders o
    where (o.created_at at time zone 'Asia/Kolkata')::date between v_prev_start and v_prev_end
      and (p_status is null or p_status = '' or o.order_status = p_status)
      and (p_fulfillment is null or p_fulfillment = '' or o.fulfillment_type = p_fulfillment)
      and (
        (p_category_id is null and p_brand_id is null)
        or exists (
          select 1
          from public.order_items oi
          join public.products pr on pr.id = oi.product_id
          where oi.order_id = o.id
            and (p_category_id is null or pr.category_id = p_category_id)
            and (p_brand_id is null or pr.brand_id = p_brand_id)
        )
      )
  ),
  prev_showroom as (
    select
      coalesce(sum(s.sale_amount), 0)::numeric(14, 2) as showroom_revenue
    from public.in_store_sales s
    left join public.products pr on pr.id = s.product_id
    where (s.sold_at at time zone 'Asia/Kolkata')::date between v_prev_start and v_prev_end
      and (p_category_id is null or pr.category_id = p_category_id)
      and (p_brand_id is null or pr.brand_id = p_brand_id)
  ),
  prev_agg as (
    select
      count(*) filter (where order_status not in ('cancelled', 'returned', 'refunded'))::integer as valid_orders_count,
      coalesce(sum(subtotal) filter (where order_status not in ('cancelled', 'returned', 'refunded')), 0)::numeric(14, 2) as gross_product_sales,
      coalesce(sum(total_amount) filter (where order_status not in ('cancelled', 'returned', 'refunded')), 0)::numeric(14, 2) as net_order_value,
      coalesce(sum(total_amount) filter (where order_status = 'delivered'), 0)::numeric(14, 2) as delivered_revenue
    from prev_orders
  )
  select jsonb_build_object(
    'startDate', v_prev_start,
    'endDate', v_prev_end,
    'grossProductSales', pa.gross_product_sales,
    'netOrderValue', pa.net_order_value,
    'deliveredRevenue', pa.delivered_revenue,
    'validOrdersCount', pa.valid_orders_count,
    'averageOrderValue', case when pa.valid_orders_count > 0 then round(pa.net_order_value / pa.valid_orders_count, 2) else 0 end,
    'showroomSalesRevenue', ps.showroom_revenue,
    'combinedStoreRevenue', (pa.net_order_value + ps.showroom_revenue)
  )
  into v_previous
  from prev_agg pa, prev_showroom ps;

  -- Full time-series trend (day / week / month in IST)
  with buckets as (
    select
      case
        when v_gran = 'month' then gs::date
        when v_gran = 'week' then gs::date
        else gs::date
      end as bucket_date
    from generate_series(
      case
        when v_gran = 'month' then date_trunc('month', p_start_date::timestamp)
        when v_gran = 'week' then date_trunc('week', p_start_date::timestamp)
        else p_start_date::timestamp
      end,
      case
        when v_gran = 'month' then date_trunc('month', p_end_date::timestamp)
        when v_gran = 'week' then date_trunc('week', p_end_date::timestamp)
        else p_end_date::timestamp
      end,
      case
        when v_gran = 'month' then interval '1 month'
        when v_gran = 'week' then interval '1 week'
        else interval '1 day'
      end
    ) as gs
  ),
  order_buckets as (
    select
      case
        when v_gran = 'month' then date_trunc('month', (o.created_at at time zone 'Asia/Kolkata'))::date
        when v_gran = 'week' then date_trunc('week', (o.created_at at time zone 'Asia/Kolkata'))::date
        else (o.created_at at time zone 'Asia/Kolkata')::date
      end as bucket_date,
      coalesce(sum(o.total_amount) filter (where o.order_status not in ('cancelled', 'returned', 'refunded')), 0)::numeric(14, 2) as online_revenue,
      coalesce(sum(o.total_amount) filter (where o.order_status = 'delivered'), 0)::numeric(14, 2) as delivered_revenue,
      count(*) filter (where o.order_status not in ('cancelled', 'returned', 'refunded'))::integer as valid_orders,
      count(*) filter (where o.order_status = 'cancelled')::integer as cancelled_orders
    from public.orders o
    where (o.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and (p_status is null or p_status = '' or o.order_status = p_status)
      and (p_fulfillment is null or p_fulfillment = '' or o.fulfillment_type = p_fulfillment)
      and (
        (p_category_id is null and p_brand_id is null)
        or exists (
          select 1
          from public.order_items oi
          join public.products pr on pr.id = oi.product_id
          where oi.order_id = o.id
            and (p_category_id is null or pr.category_id = p_category_id)
            and (p_brand_id is null or pr.brand_id = p_brand_id)
        )
      )
    group by 1
  ),
  showroom_buckets as (
    select
      case
        when v_gran = 'month' then date_trunc('month', (s.sold_at at time zone 'Asia/Kolkata'))::date
        when v_gran = 'week' then date_trunc('week', (s.sold_at at time zone 'Asia/Kolkata'))::date
        else (s.sold_at at time zone 'Asia/Kolkata')::date
      end as bucket_date,
      coalesce(sum(s.sale_amount), 0)::numeric(14, 2) as showroom_revenue
    from public.in_store_sales s
    left join public.products pr on pr.id = s.product_id
    where (s.sold_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and (p_category_id is null or pr.category_id = p_category_id)
      and (p_brand_id is null or pr.brand_id = p_brand_id)
    group by 1
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'bucketDate', b.bucket_date,
        'label', case
          when v_gran = 'month' then to_char(b.bucket_date, 'Mon YYYY')
          when v_gran = 'week' then 'Wk ' || to_char(b.bucket_date, 'DD Mon')
          else to_char(b.bucket_date, 'DD Mon')
        end,
        'onlineRevenue', coalesce(ob.online_revenue, 0),
        'deliveredRevenue', coalesce(ob.delivered_revenue, 0),
        'showroomRevenue', coalesce(sb.showroom_revenue, 0),
        'validOrders', coalesce(ob.valid_orders, 0),
        'cancelledOrders', coalesce(ob.cancelled_orders, 0)
      )
      order by b.bucket_date asc
    ),
    '[]'::jsonb
  )
  into v_trends
  from buckets b
  left join order_buckets ob on ob.bucket_date = b.bucket_date
  left join showroom_buckets sb on sb.bucket_date = b.bucket_date;

  return jsonb_build_object(
    'granularity', v_gran,
    'startDate', p_start_date,
    'endDate', p_end_date,
    'current', v_current,
    'previous', v_previous,
    'statusBreakdown', v_status_breakdown,
    'trends', v_trends
  );
end;
$$;

revoke all on function public.get_analytics_sales_orders_rpc(date, date, text, text, text, uuid, uuid) from public, anon;
grant execute on function public.get_analytics_sales_orders_rpc(date, date, text, text, text, uuid, uuid) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. RPC 2: PRODUCT, CATEGORY & BRAND ANALYTICS (IST Asia/Kolkata)
-- ----------------------------------------------------------------------------

create or replace function public.get_analytics_products_rpc(
  p_start_date date,
  p_end_date date,
  p_category_id uuid default null,
  p_brand_id uuid default null,
  p_status text default null,
  p_fulfillment text default null,
  p_product_id uuid default null,
  p_granularity text default 'day'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_gran text := case
    when p_granularity in ('day', 'week', 'month') then p_granularity
    else 'day'
  end;
  v_summary jsonb;
  v_top_qty jsonb;
  v_top_rev jsonb;
  v_categories jsonb;
  v_brands jsonb;
  v_slow_moving jsonb;
  v_product_trend jsonb;
  v_total_rev numeric(14, 2) := 0;
  v_earliest_order_days integer := 0;
  v_eligible_slow_count integer := 0;
  v_has_history boolean := false;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_owner_or_manager() then
    raise exception 'FORBIDDEN: Analytics access is restricted to owners and managers.';
  end if;

  -- Summary & total product revenue over valid online orders
  with valid_items as (
    select
      oi.product_id,
      oi.product_title_snapshot,
      oi.sku_snapshot,
      oi.quantity,
      oi.line_total,
      oi.order_id,
      pr.category_id,
      coalesce(c.name, 'Uncategorized') as category_name,
      pr.brand_id,
      coalesce(nullif(b.name, ''), nullif(pr.brand_name_snapshot, ''), 'Unbranded') as brand_name
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.products pr on pr.id = oi.product_id
    left join public.categories c on c.id = pr.category_id
    left join public.brands b on b.id = pr.brand_id
    where (o.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and o.order_status not in ('cancelled', 'returned', 'refunded')
      and (p_status is null or p_status = '' or o.order_status = p_status)
      and (p_fulfillment is null or p_fulfillment = '' or o.fulfillment_type = p_fulfillment)
      and (p_category_id is null or pr.category_id = p_category_id)
      and (p_brand_id is null or pr.brand_id = p_brand_id)
  )
  select
    coalesce(sum(line_total), 0)::numeric(14, 2),
    jsonb_build_object(
      'totalUnitsSold', coalesce(sum(quantity), 0)::integer,
      'totalProductRevenue', coalesce(sum(line_total), 0)::numeric(14, 2),
      'averageSellingPrice', case when coalesce(sum(quantity), 0) > 0 then round(sum(line_total) / sum(quantity), 2) else 0 end,
      'activeSkusSold', count(distinct coalesce(product_id::text, sku_snapshot))::integer
    )
  into v_total_rev, v_summary
  from valid_items;

  -- Top 10 by Quantity & Top 10 by Revenue
  with prod_agg as (
    select
      oi.product_id,
      max(oi.product_title_snapshot) as product_name,
      max(oi.sku_snapshot) as sku,
      max(coalesce(c.name, 'Uncategorized')) as category_name,
      max(coalesce(nullif(b.name, ''), nullif(pr.brand_name_snapshot, ''), 'Unbranded')) as brand_name,
      sum(oi.quantity)::integer as units_sold,
      sum(oi.line_total)::numeric(14, 2) as revenue,
      round(sum(oi.line_total) / nullif(sum(oi.quantity), 0), 2) as asp,
      coalesce(max(inv.stock_qty), 0)::integer as current_stock
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.products pr on pr.id = oi.product_id
    left join public.categories c on c.id = pr.category_id
    left join public.brands b on b.id = pr.brand_id
    left join public.inventory inv on inv.product_id = oi.product_id
    where (o.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and o.order_status not in ('cancelled', 'returned', 'refunded')
      and (p_status is null or p_status = '' or o.order_status = p_status)
      and (p_fulfillment is null or p_fulfillment = '' or o.fulfillment_type = p_fulfillment)
      and (p_category_id is null or pr.category_id = p_category_id)
      and (p_brand_id is null or pr.brand_id = p_brand_id)
    group by oi.product_id, oi.sku_snapshot
  )
  select
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'productId', q.product_id,
            'name', q.product_name,
            'sku', q.sku,
            'categoryName', q.category_name,
            'brandName', q.brand_name,
            'unitsSold', q.units_sold,
            'revenue', q.revenue,
            'asp', coalesce(q.asp, 0),
            'currentStock', q.current_stock
          )
          order by q.units_sold desc, q.revenue desc
        )
        from (select * from prod_agg order by units_sold desc, revenue desc limit 10) q
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'productId', r.product_id,
            'name', r.product_name,
            'sku', r.sku,
            'categoryName', r.category_name,
            'brandName', r.brand_name,
            'unitsSold', r.units_sold,
            'revenue', r.revenue,
            'asp', coalesce(r.asp, 0),
            'currentStock', r.current_stock
          )
          order by r.revenue desc, r.units_sold desc
        )
        from (select * from prod_agg order by revenue desc, units_sold desc limit 10) r
      ),
      '[]'::jsonb
    )
  into v_top_qty, v_top_rev;

  -- Category-wise breakdown
  with cat_agg as (
    select
      pr.category_id,
      coalesce(c.name, 'Uncategorized') as category_name,
      sum(oi.quantity)::integer as units_sold,
      count(distinct oi.order_id)::integer as order_count,
      sum(oi.line_total)::numeric(14, 2) as revenue
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.products pr on pr.id = oi.product_id
    left join public.categories c on c.id = pr.category_id
    where (o.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and o.order_status not in ('cancelled', 'returned', 'refunded')
      and (p_status is null or p_status = '' or o.order_status = p_status)
      and (p_fulfillment is null or p_fulfillment = '' or o.fulfillment_type = p_fulfillment)
      and (p_category_id is null or pr.category_id = p_category_id)
      and (p_brand_id is null or pr.brand_id = p_brand_id)
    group by pr.category_id, coalesce(c.name, 'Uncategorized')
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'categoryId', ca.category_id,
        'categoryName', ca.category_name,
        'unitsSold', ca.units_sold,
        'orderCount', ca.order_count,
        'revenue', ca.revenue,
        'sharePercent', case when v_total_rev > 0 then round((ca.revenue / v_total_rev) * 100, 1) else 0 end
      )
      order by ca.revenue desc
    ),
    '[]'::jsonb
  )
  into v_categories
  from cat_agg ca;

  -- Brand-wise breakdown
  with brand_agg as (
    select
      pr.brand_id,
      coalesce(nullif(b.name, ''), nullif(pr.brand_name_snapshot, ''), 'Unbranded') as brand_name,
      sum(oi.quantity)::integer as units_sold,
      count(distinct oi.order_id)::integer as order_count,
      sum(oi.line_total)::numeric(14, 2) as revenue
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.products pr on pr.id = oi.product_id
    left join public.brands b on b.id = pr.brand_id
    where (o.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and o.order_status not in ('cancelled', 'returned', 'refunded')
      and (p_status is null or p_status = '' or o.order_status = p_status)
      and (p_fulfillment is null or p_fulfillment = '' or o.fulfillment_type = p_fulfillment)
      and (p_category_id is null or pr.category_id = p_category_id)
      and (p_brand_id is null or pr.brand_id = p_brand_id)
    group by pr.brand_id, coalesce(nullif(b.name, ''), nullif(pr.brand_name_snapshot, ''), 'Unbranded')
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'brandId', ba.brand_id,
        'brandName', ba.brand_name,
        'unitsSold', ba.units_sold,
        'orderCount', ba.order_count,
        'revenue', ba.revenue,
        'sharePercent', case when v_total_rev > 0 then round((ba.revenue / v_total_rev) * 100, 1) else 0 end
      )
      order by ba.revenue desc
    ),
    '[]'::jsonb
  )
  into v_brands
  from brand_agg ba;

  -- Slow-Moving Guardrail: require >= 30 days of store order history AND >= 30 days product age
  select
    coalesce(
      extract(day from ((now() at time zone 'Asia/Kolkata') - min(created_at at time zone 'Asia/Kolkata')))::integer,
      0
    )
  into v_earliest_order_days
  from public.orders
  where order_status not in ('cancelled', 'returned', 'refunded');

  select count(*)::integer
  into v_eligible_slow_count
  from public.products pr
  join public.inventory inv on inv.product_id = pr.id
  where pr.status = 'published'
    and inv.stock_qty > 0
    and pr.created_at <= now() - interval '30 days'
    and (p_category_id is null or pr.category_id = p_category_id)
    and (p_brand_id is null or pr.brand_id = p_brand_id);

  v_has_history := (v_earliest_order_days >= 30 and v_eligible_slow_count > 0);

  if v_has_history then
    with recent_30d as (
      select
        oi.product_id,
        sum(oi.quantity)::integer as units_30d
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where o.order_status not in ('cancelled', 'returned', 'refunded')
        and o.created_at >= now() - interval '30 days'
      group by oi.product_id
    ),
    showroom_30d as (
      select
        s.product_id,
        sum(s.quantity)::integer as units_30d
      from public.in_store_sales s
      where s.sold_at >= now() - interval '30 days'
      group by s.product_id
    ),
    candidates as (
      select
        pr.id as product_id,
        pr.name,
        pr.sku,
        coalesce(c.name, 'Uncategorized') as category_name,
        coalesce(nullif(b.name, ''), nullif(pr.brand_name_snapshot, ''), 'Unbranded') as brand_name,
        inv.stock_qty,
        (coalesce(r.units_30d, 0) + coalesce(sh.units_30d, 0))::integer as units_sold_30d,
        extract(day from (now() - pr.created_at))::integer as days_listed,
        (inv.stock_qty * pr.selling_price)::numeric(14, 2) as tied_retail_value
      from public.products pr
      join public.inventory inv on inv.product_id = pr.id
      left join public.categories c on c.id = pr.category_id
      left join public.brands b on b.id = pr.brand_id
      left join recent_30d r on r.product_id = pr.id
      left join showroom_30d sh on sh.product_id = pr.id
      where pr.status = 'published'
        and inv.stock_qty > 0
        and pr.created_at <= now() - interval '30 days'
        and (p_category_id is null or pr.category_id = p_category_id)
        and (p_brand_id is null or pr.brand_id = p_brand_id)
        and (coalesce(r.units_30d, 0) + coalesce(sh.units_30d, 0)) <= 1
      order by units_sold_30d asc, tied_retail_value desc
      limit 10
    )
    select jsonb_build_object(
      'hasSufficientHistory', true,
      'storeHistoryDays', v_earliest_order_days,
      'minRequiredDays', 30,
      'eligibleSkuCount', v_eligible_slow_count,
      'items', coalesce(
        (
          select jsonb_agg(
            jsonb_build_object(
              'productId', c.product_id,
              'name', c.name,
              'sku', c.sku,
              'categoryName', c.category_name,
              'brandName', c.brand_name,
              'stockQty', c.stock_qty,
              'unitsSold30d', c.units_sold_30d,
              'daysListed', c.days_listed,
              'tiedRetailValue', c.tied_retail_value
            )
          )
          from candidates c
        ),
        '[]'::jsonb
      )
    )
    into v_slow_moving;
  else
    v_slow_moving := jsonb_build_object(
      'hasSufficientHistory', false,
      'storeHistoryDays', v_earliest_order_days,
      'minRequiredDays', 30,
      'eligibleSkuCount', v_eligible_slow_count,
      'items', '[]'::jsonb
    );
  end if;

  -- Product Performance Over Time (selected product or overall filtered products)
  with buckets as (
    select gs::date as bucket_date
    from generate_series(
      case
        when v_gran = 'month' then date_trunc('month', p_start_date::timestamp)
        when v_gran = 'week' then date_trunc('week', p_start_date::timestamp)
        else p_start_date::timestamp
      end,
      case
        when v_gran = 'month' then date_trunc('month', p_end_date::timestamp)
        when v_gran = 'week' then date_trunc('week', p_end_date::timestamp)
        else p_end_date::timestamp
      end,
      case
        when v_gran = 'month' then interval '1 month'
        when v_gran = 'week' then interval '1 week'
        else interval '1 day'
      end
    ) as gs
  ),
  item_buckets as (
    select
      case
        when v_gran = 'month' then date_trunc('month', (o.created_at at time zone 'Asia/Kolkata'))::date
        when v_gran = 'week' then date_trunc('week', (o.created_at at time zone 'Asia/Kolkata'))::date
        else (o.created_at at time zone 'Asia/Kolkata')::date
      end as bucket_date,
      coalesce(sum(oi.quantity), 0)::integer as units_sold,
      coalesce(sum(oi.line_total), 0)::numeric(14, 2) as revenue
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.products pr on pr.id = oi.product_id
    where (o.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and o.order_status not in ('cancelled', 'returned', 'refunded')
      and (p_status is null or p_status = '' or o.order_status = p_status)
      and (p_fulfillment is null or p_fulfillment = '' or o.fulfillment_type = p_fulfillment)
      and (p_category_id is null or pr.category_id = p_category_id)
      and (p_brand_id is null or pr.brand_id = p_brand_id)
      and (p_product_id is null or oi.product_id = p_product_id)
    group by 1
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'bucketDate', b.bucket_date,
        'label', case
          when v_gran = 'month' then to_char(b.bucket_date, 'Mon YYYY')
          when v_gran = 'week' then 'Wk ' || to_char(b.bucket_date, 'DD Mon')
          else to_char(b.bucket_date, 'DD Mon')
        end,
        'unitsSold', coalesce(ib.units_sold, 0),
        'revenue', coalesce(ib.revenue, 0)
      )
      order by b.bucket_date asc
    ),
    '[]'::jsonb
  )
  into v_product_trend
  from buckets b
  left join item_buckets ib on ib.bucket_date = b.bucket_date;

  return jsonb_build_object(
    'summary', v_summary,
    'topByQuantity', v_top_qty,
    'topByRevenue', v_top_rev,
    'categories', v_categories,
    'brands', v_brands,
    'slowMoving', v_slow_moving,
    'productTrend', v_product_trend
  );
end;
$$;

revoke all on function public.get_analytics_products_rpc(date, date, uuid, uuid, text, text, uuid, text) from public, anon;
grant execute on function public.get_analytics_products_rpc(date, date, uuid, uuid, text, text, uuid, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. RPC 3: INVENTORY ANALYTICS & ONLINE VS SHOWROOM COMPARISON
-- ----------------------------------------------------------------------------

create or replace function public.get_analytics_inventory_rpc(
  p_start_date date,
  p_end_date date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_summary jsonb;
  v_warnings jsonb;
  v_channel_comp jsonb;
  v_movements_by_reason jsonb;
  v_recent_movements jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_owner_or_manager() then
    raise exception 'FORBIDDEN: Analytics access is restricted to owners and managers.';
  end if;

  -- Stock health & valuation (retail value always shown; cost value only when cost_price exists)
  select jsonb_build_object(
    'totalUnitsInStock', coalesce(sum(inv.stock_qty), 0)::integer,
    'totalSkus', count(*)::integer,
    'publishedSkus', count(*) filter (where pr.status = 'published')::integer,
    'lowStockCount', count(*) filter (where inv.stock_qty > 0 and inv.stock_qty <= inv.low_stock_threshold)::integer,
    'outOfStockCount', count(*) filter (where inv.stock_qty <= 0)::integer,
    'retailStockValue', coalesce(sum(inv.stock_qty * pr.selling_price), 0)::numeric(14, 2),
    'costStockValue', case
      when count(*) filter (where pr.cost_price is not null) > 0
        then coalesce(sum(case when pr.cost_price is not null then inv.stock_qty * pr.cost_price else 0 end), 0)::numeric(14, 2)
      else null
    end,
    'costCoveredSkus', count(*) filter (where pr.cost_price is not null)::integer
  )
  into v_summary
  from public.products pr
  join public.inventory inv on inv.product_id = pr.id
  where pr.status <> 'archived';

  -- Low-stock & out-of-stock warnings list
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'productId', w.id,
        'name', w.name,
        'sku', w.sku,
        'categoryName', w.category_name,
        'brandName', w.brand_name,
        'stockQty', w.stock_qty,
        'lowStockThreshold', w.low_stock_threshold,
        'sellingPrice', w.selling_price,
        'costPrice', w.cost_price,
        'status', w.status
      )
      order by w.stock_qty asc, w.name asc
    ),
    '[]'::jsonb
  )
  into v_warnings
  from (
    select
      pr.id,
      pr.name,
      pr.sku,
      coalesce(c.name, 'Uncategorized') as category_name,
      coalesce(nullif(b.name, ''), nullif(pr.brand_name_snapshot, ''), 'Unbranded') as brand_name,
      inv.stock_qty,
      inv.low_stock_threshold,
      pr.selling_price,
      pr.cost_price,
      pr.status
    from public.products pr
    join public.inventory inv on inv.product_id = pr.id
    left join public.categories c on c.id = pr.category_id
    left join public.brands b on b.id = pr.brand_id
    where pr.status <> 'archived'
      and inv.stock_qty <= inv.low_stock_threshold
    order by inv.stock_qty asc, pr.name asc
    limit 25
  ) w;

  -- Online vs Physical Showroom Sales (zero double-counting: orders vs in_store_sales)
  with online_sales as (
    select
      coalesce(sum(oi.quantity), 0)::integer as units,
      coalesce(sum(oi.line_total), 0)::numeric(14, 2) as revenue
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where (o.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
      and o.order_status not in ('cancelled', 'returned', 'refunded')
  ),
  showroom_sales as (
    select
      coalesce(sum(s.quantity), 0)::integer as units,
      coalesce(sum(s.sale_amount), 0)::numeric(14, 2) as revenue
    from public.in_store_sales s
    where (s.sold_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
  )
  select jsonb_build_object(
    'onlineUnits', os.units,
    'onlineRevenue', os.revenue,
    'showroomUnits', ss.units,
    'showroomRevenue', ss.revenue,
    'totalUnits', (os.units + ss.units),
    'totalRevenue', (os.revenue + ss.revenue)
  )
  into v_channel_comp
  from online_sales os, showroom_sales ss;

  -- Stock movements grouped by reason (operational ledger, distinct from sales)
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'reason', m.reason,
        'movementCount', m.movement_count,
        'netDelta', m.net_delta,
        'unitsAdded', m.units_added,
        'unitsDeducted', m.units_deducted
      )
      order by m.movement_count desc
    ),
    '[]'::jsonb
  )
  into v_movements_by_reason
  from (
    select
      im.reason,
      count(*)::integer as movement_count,
      coalesce(sum(im.delta), 0)::integer as net_delta,
      coalesce(sum(case when im.delta > 0 then im.delta else 0 end), 0)::integer as units_added,
      coalesce(sum(case when im.delta < 0 then abs(im.delta) else 0 end), 0)::integer as units_deducted
    from public.inventory_movements im
    where (im.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
    group by im.reason
  ) m;

  -- Latest 25 movements in range
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', rm.id,
        'productName', rm.product_name,
        'sku', rm.sku,
        'delta', rm.delta,
        'reason', rm.reason,
        'stockBefore', rm.stock_before,
        'stockAfter', rm.stock_after,
        'note', rm.note,
        'createdAt', rm.created_at
      )
      order by rm.created_at desc
    ),
    '[]'::jsonb
  )
  into v_recent_movements
  from (
    select
      im.id,
      coalesce(pr.name, 'Product') as product_name,
      coalesce(pr.sku, 'N/A') as sku,
      im.delta,
      im.reason,
      im.stock_before,
      im.stock_after,
      im.note,
      im.created_at
    from public.inventory_movements im
    left join public.products pr on pr.id = im.product_id
    where (im.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
    order by im.created_at desc
    limit 25
  ) rm;

  return jsonb_build_object(
    'summary', v_summary,
    'warnings', v_warnings,
    'channelComparison', v_channel_comp,
    'movementsByReason', v_movements_by_reason,
    'recentMovements', v_recent_movements
  );
end;
$$;

revoke all on function public.get_analytics_inventory_rpc(date, date) from public, anon;
grant execute on function public.get_analytics_inventory_rpc(date, date) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. RPC 4: PRIVACY-PRESERVING CUSTOMER ANALYTICS (AGGREGATES ONLY, ZERO PII)
-- ----------------------------------------------------------------------------

create or replace function public.get_analytics_customers_rpc(
  p_start_date date,
  p_end_date date,
  p_granularity text default 'day'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_gran text := case
    when p_granularity in ('day', 'week', 'month') then p_granularity
    else 'day'
  end;
  v_summary jsonb;
  v_trends jsonb;
  v_new_signups integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_owner_or_manager() then
    raise exception 'FORBIDDEN: Analytics access is restricted to owners and managers.';
  end if;

  -- Registered customer account signups in range (excluding admin roles)
  select count(*)::integer
  into v_new_signups
  from public.profiles p
  where (p.created_at at time zone 'Asia/Kolkata')::date between p_start_date and p_end_date
    and not exists (
      select 1
      from public.user_roles ur
      join public.roles r on r.id = ur.role_id
      where ur.user_id = p.id
        and r.name in ('owner', 'manager', 'staff')
    );

  -- Customer summary & repeat rate (normalized buyer key stays strictly inside SQL)
  with valid_orders as (
    select
      o.id,
      o.user_id,
      o.total_amount,
      (o.created_at at time zone 'Asia/Kolkata')::date as ist_date,
      coalesce(
        'u:' || o.user_id::text,
        'g:' || right(regexp_replace(coalesce(o.customer_phone, ''), '\D', '', 'g'), 10)
      ) as buyer_key
    from public.orders o
    where o.order_status not in ('cancelled', 'returned', 'refunded')
  ),
  buyer_lifetime as (
    select
      buyer_key,
      min(ist_date) as first_order_date,
      count(*)::integer as lifetime_orders
    from valid_orders
    group by buyer_key
  ),
  period_orders as (
    select
      vo.*,
      bl.first_order_date,
      bl.lifetime_orders
    from valid_orders vo
    join buyer_lifetime bl on bl.buyer_key = vo.buyer_key
    where vo.ist_date between p_start_date and p_end_date
  ),
  period_buyers as (
    select
      buyer_key,
      min(first_order_date) as first_order_date,
      max(lifetime_orders) as lifetime_orders
    from period_orders
    group by buyer_key
  )
  select jsonb_build_object(
    'totalUniqueBuyers', (select count(*)::integer from period_buyers),
    'newCustomers', (select count(*)::integer from period_buyers where first_order_date between p_start_date and p_end_date),
    'returningCustomers', (select count(*)::integer from period_buyers where first_order_date < p_start_date),
    'guestOrders', coalesce(count(*) filter (where user_id is null), 0)::integer,
    'guestRevenue', coalesce(sum(total_amount) filter (where user_id is null), 0)::numeric(14, 2),
    'registeredOrders', coalesce(count(*) filter (where user_id is not null), 0)::integer,
    'registeredRevenue', coalesce(sum(total_amount) filter (where user_id is not null), 0)::numeric(14, 2),
    'averageOrderValue', case when count(*) > 0 then round(sum(total_amount) / count(*), 2) else 0 end,
    'repeatBuyersCount', (select count(*)::integer from period_buyers where lifetime_orders >= 2),
    'repeatPurchaseRate', case
      when (select count(*) from period_buyers) > 0
        then round(((select count(*)::numeric from period_buyers where lifetime_orders >= 2) / (select count(*)::numeric from period_buyers)) * 100, 1)
      else 0
    end,
    'newRegisteredSignups', v_new_signups
  )
  into v_summary
  from period_orders;

  -- Customer purchase trend (New vs Returning, Guest vs Registered per bucket)
  with buckets as (
    select gs::date as bucket_date
    from generate_series(
      case
        when v_gran = 'month' then date_trunc('month', p_start_date::timestamp)
        when v_gran = 'week' then date_trunc('week', p_start_date::timestamp)
        else p_start_date::timestamp
      end,
      case
        when v_gran = 'month' then date_trunc('month', p_end_date::timestamp)
        when v_gran = 'week' then date_trunc('week', p_end_date::timestamp)
        else p_end_date::timestamp
      end,
      case
        when v_gran = 'month' then interval '1 month'
        when v_gran = 'week' then interval '1 week'
        else interval '1 day'
      end
    ) as gs
  ),
  valid_orders as (
    select
      o.user_id,
      (o.created_at at time zone 'Asia/Kolkata')::date as ist_date,
      coalesce(
        'u:' || o.user_id::text,
        'g:' || right(regexp_replace(coalesce(o.customer_phone, ''), '\D', '', 'g'), 10)
      ) as buyer_key
    from public.orders o
    where o.order_status not in ('cancelled', 'returned', 'refunded')
  ),
  buyer_first as (
    select buyer_key, min(ist_date) as first_date
    from valid_orders
    group by buyer_key
  ),
  bucket_agg as (
    select
      case
        when v_gran = 'month' then date_trunc('month', vo.ist_date::timestamp)::date
        when v_gran = 'week' then date_trunc('week', vo.ist_date::timestamp)::date
        else vo.ist_date
      end as bucket_date,
      count(distinct vo.buyer_key) filter (
        where case
          when v_gran = 'month' then date_trunc('month', bf.first_date::timestamp)::date = date_trunc('month', vo.ist_date::timestamp)::date
          when v_gran = 'week' then date_trunc('week', bf.first_date::timestamp)::date = date_trunc('week', vo.ist_date::timestamp)::date
          else bf.first_date = vo.ist_date
        end
      )::integer as new_customers,
      count(distinct vo.buyer_key) filter (
        where case
          when v_gran = 'month' then date_trunc('month', bf.first_date::timestamp)::date < date_trunc('month', vo.ist_date::timestamp)::date
          when v_gran = 'week' then date_trunc('week', bf.first_date::timestamp)::date < date_trunc('week', vo.ist_date::timestamp)::date
          else bf.first_date < vo.ist_date
        end
      )::integer as returning_customers,
      count(*) filter (where vo.user_id is null)::integer as guest_orders,
      count(*) filter (where vo.user_id is not null)::integer as registered_orders
    from valid_orders vo
    join buyer_first bf on bf.buyer_key = vo.buyer_key
    where vo.ist_date between p_start_date and p_end_date
    group by 1
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'bucketDate', b.bucket_date,
        'label', case
          when v_gran = 'month' then to_char(b.bucket_date, 'Mon YYYY')
          when v_gran = 'week' then 'Wk ' || to_char(b.bucket_date, 'DD Mon')
          else to_char(b.bucket_date, 'DD Mon')
        end,
        'newCustomers', coalesce(ba.new_customers, 0),
        'returningCustomers', coalesce(ba.returning_customers, 0),
        'guestOrders', coalesce(ba.guest_orders, 0),
        'registeredOrders', coalesce(ba.registered_orders, 0)
      )
      order by b.bucket_date asc
    ),
    '[]'::jsonb
  )
  into v_trends
  from buckets b
  left join bucket_agg ba on ba.bucket_date = b.bucket_date;

  return jsonb_build_object(
    'summary', v_summary,
    'trends', v_trends
  );
end;
$$;

revoke all on function public.get_analytics_customers_rpc(date, date, text) from public, anon;
grant execute on function public.get_analytics_customers_rpc(date, date, text) to authenticated, service_role;

notify pgrst, 'reload schema';
