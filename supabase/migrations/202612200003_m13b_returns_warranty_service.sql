-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M13-B: RETURNS, REPLACEMENTS, REFUNDS,
-- WARRANTY MANAGEMENT, INSTALLATION/SERVICE & PRIVATE EVIDENCE STORAGE
-- Migration: 202612200003_m13b_returns_warranty_service.sql
-- Run after: 202612200002_m13a_billing_invoices.sql
--
-- Safety & Integrity Guarantees:
--   1. Strictly additive on existing tables (`products`, `billing_settings`,
--      `order_items`). Zero destructive drops or breaking signature changes.
--   2. Reuses `public.inventory` and `public.inventory_movements` — ZERO
--      duplicate inventory tables.
--   3. Exact-once restocking enforced across BOTH cancellation (M9) and
--      returns (M13-B) via `orders.inventory_state` + `return_requests.stock_processed_at`.
--   4. Anti-duplicate & anti-over-refund guard: cumulative manual refunds per
--      order can NEVER exceed `orders.total_amount`, and completed refunds are locked.
--   5. Zero payment gateway / Razorpay changes (manual refund status tracking only).
--   6. Private Supabase Storage bucket `support-attachments` (`public = false`)
--      so customer evidence photos are NEVER publicly guessable.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE COLUMNS ON EXISTING TABLES
-- ----------------------------------------------------------------------------

alter table public.products
  add column if not exists is_returnable boolean not null default true,
  add column if not exists return_window_days integer
    check (return_window_days is null or (return_window_days >= 0 and return_window_days <= 365)),
  add column if not exists warranty_duration_months integer
    check (warranty_duration_months is null or (warranty_duration_months >= 0 and warranty_duration_months <= 240)),
  add column if not exists warranty_type text not null default 'manufacturer'
    check (warranty_type in ('none', 'manufacturer', 'seller', 'manufacturer_and_seller')),
  add column if not exists warranty_provider text,
  add column if not exists installation_mode text not null default 'not_required'
    check (installation_mode in ('not_required', 'brand_authorized', 'showroom_technician', 'optional')),
  add column if not exists installation_fee numeric(12, 2)
    check (installation_fee is null or installation_fee >= 0);

alter table public.billing_settings
  add column if not exists default_return_window_days integer not null default 7
    check (default_return_window_days >= 0 and default_return_window_days <= 365),
  add column if not exists warranty_start_policy text not null default 'invoice_then_delivery'
    check (warranty_start_policy in ('invoice_then_delivery', 'delivery_date', 'invoice_date', 'order_date'));

alter table public.order_items
  add column if not exists returned_qty integer not null default 0
    check (returned_qty >= 0);

-- ----------------------------------------------------------------------------
-- 2. PRIVATE STORAGE BUCKET FOR CUSTOMER EVIDENCE PHOTOS / BILLS
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'support-attachments',
  'support-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

-- Admins may inspect/upload private support attachments via authenticated client;
-- Customers & Guests upload/view strictly via server-validated routes using signed URLs.
drop policy if exists "Admins read support attachments" on storage.objects;
create policy "Admins read support attachments"
  on storage.objects for select
  using (bucket_id = 'support-attachments' and public.is_admin());

drop policy if exists "Admins upload support attachments" on storage.objects;
create policy "Admins upload support attachments"
  on storage.objects for insert
  with check (bucket_id = 'support-attachments' and public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. RETURNS, REPLACEMENTS & MANUAL REFUND TRACKING (M13.2)
-- ----------------------------------------------------------------------------

create table if not exists public.return_requests (
  id uuid primary key default gen_random_uuid(),
  return_number text not null unique,
  order_id uuid not null references public.orders(id) on delete cascade,
  order_number_snapshot text not null,
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_title_snapshot text not null,
  sku_snapshot text not null,
  user_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  request_type text not null check (request_type in ('return', 'replacement')),
  quantity integer not null check (quantity > 0 and quantity <= 20),
  reason_code text not null check (
    reason_code in (
      'damaged_in_transit',
      'defective_not_working',
      'wrong_item_delivered',
      'missing_parts',
      'other'
    )
  ),
  description text not null,
  evidence_paths jsonb not null default '[]'::jsonb,
  status text not null default 'requested' check (
    status in (
      'requested',
      'under_review',
      'info_requested',
      'approved',
      'rejected',
      'pickup_pending',
      'received',
      'resolved'
    )
  ),
  customer_visible_note text,
  admin_notes text,
  inspection_condition text check (
    inspection_condition is null
    or inspection_condition in ('resellable', 'damaged_defective', 'wrong_item')
  ),
  stock_action text not null default 'none' check (
    stock_action in ('none', 'restocked', 'replacement_dispatched', 'damaged_no_restock')
  ),
  stock_processed_at timestamptz,
  refund_status text not null default 'not_applicable' check (
    refund_status in ('not_applicable', 'pending', 'initiated', 'completed', 'rejected')
  ),
  refund_amount numeric(12, 2) not null default 0 check (refund_amount >= 0),
  refund_mode text check (
    refund_mode is null
    or refund_mode in ('cash_showroom', 'upi_manual', 'bank_transfer', 'store_credit')
  ),
  refund_reference text,
  refund_completed_at timestamptz,
  credit_note_id uuid references public.invoices(id) on delete set null,
  processed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.return_requests enable row level security;

create index if not exists idx_return_requests_status_created
  on public.return_requests(status, created_at desc);
create index if not exists idx_return_requests_order
  on public.return_requests(order_id, created_at desc);
create index if not exists idx_return_requests_user
  on public.return_requests(user_id, created_at desc);

create or replace trigger trg_return_requests_updated_at
  before update on public.return_requests
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. WARRANTY RECORDS & WARRANTY CLAIMS (M13.3)
-- ----------------------------------------------------------------------------

create table if not exists public.warranty_records (
  id uuid primary key default gen_random_uuid(),
  warranty_number text not null unique,
  order_id uuid not null references public.orders(id) on delete cascade,
  order_number_snapshot text not null,
  order_item_id uuid not null unique references public.order_items(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  product_title_snapshot text not null,
  sku_snapshot text not null,
  quantity integer not null default 1 check (quantity > 0),
  invoice_number_snapshot text,
  serial_number text,
  warranty_type text not null default 'manufacturer' check (
    warranty_type in ('none', 'manufacturer', 'seller', 'manufacturer_and_seller')
  ),
  warranty_provider text,
  duration_months integer not null default 0 check (duration_months >= 0),
  start_date date not null,
  end_date date,
  start_date_source text not null default 'delivery_date' check (
    start_date_source in ('invoice_date', 'delivery_date', 'order_date', 'manual_override')
  ),
  terms_snapshot text,
  expiry_reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.warranty_records enable row level security;

create index if not exists idx_warranty_records_user
  on public.warranty_records(user_id, created_at desc);
create index if not exists idx_warranty_records_order
  on public.warranty_records(order_id);
create index if not exists idx_warranty_records_end_date
  on public.warranty_records(end_date)
  where end_date is not null;

create or replace trigger trg_warranty_records_updated_at
  before update on public.warranty_records
  for each row execute function public.set_updated_at();

create table if not exists public.warranty_claims (
  id uuid primary key default gen_random_uuid(),
  claim_number text not null unique,
  warranty_record_id uuid not null references public.warranty_records(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  issue_description text not null,
  evidence_paths jsonb not null default '[]'::jsonb,
  status text not null default 'submitted' check (
    status in (
      'submitted',
      'under_review',
      'brand_service_logged',
      'in_repair',
      'resolved',
      'rejected'
    )
  ),
  brand_service_ref text,
  admin_notes text,
  resolution_note text,
  handled_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.warranty_claims enable row level security;

create index if not exists idx_warranty_claims_status_created
  on public.warranty_claims(status, created_at desc);
create index if not exists idx_warranty_claims_warranty
  on public.warranty_claims(warranty_record_id, created_at desc);
create index if not exists idx_warranty_claims_user
  on public.warranty_claims(user_id, created_at desc);

create or replace trigger trg_warranty_claims_updated_at
  before update on public.warranty_claims
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. INSTALLATION & SERVICE REQUESTS (M13.4)
-- ----------------------------------------------------------------------------

create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  request_number text not null unique,
  request_type text not null default 'installation' check (
    request_type in ('installation', 'demo', 'service')
  ),
  order_id uuid not null references public.orders(id) on delete cascade,
  order_number_snapshot text not null,
  order_item_id uuid references public.order_items(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  product_title_snapshot text not null,
  user_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  service_address_snapshot jsonb not null default '{}'::jsonb,
  preferred_date date,
  preferred_slot text,
  issue_description text,
  installation_mode_snapshot text not null default 'optional',
  service_fee numeric(12, 2) not null default 0 check (service_fee >= 0),
  fee_status text not null default 'free' check (
    fee_status in ('free', 'pending', 'collected', 'waived')
  ),
  assigned_technician_name text,
  assigned_technician_phone text,
  status text not null default 'requested' check (
    status in (
      'requested',
      'scheduled',
      'assigned',
      'in_progress',
      'completed',
      'cancelled'
    )
  ),
  service_notes text,
  completion_notes text,
  completed_at timestamptz,
  handled_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.service_requests enable row level security;

create index if not exists idx_service_requests_status_created
  on public.service_requests(status, created_at desc);
create index if not exists idx_service_requests_order
  on public.service_requests(order_id, created_at desc);
create index if not exists idx_service_requests_user
  on public.service_requests(user_id, created_at desc);

create or replace trigger trg_service_requests_updated_at
  before update on public.service_requests
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. RLS POLICIES & LEAST-PRIVILEGE GRANTS (ZERO ANON ACCESS!)
-- ----------------------------------------------------------------------------

-- return_requests
create policy "Customers view own return requests; admins view all"
  on public.return_requests for select
  using (public.is_admin() or (auth.uid() is not null and auth.uid() = user_id));

-- warranty_records
create policy "Customers view own warranties; admins view all"
  on public.warranty_records for select
  using (public.is_admin() or (auth.uid() is not null and auth.uid() = user_id));

create policy "Admins update warranty records"
  on public.warranty_records for update
  using (public.is_admin())
  with check (public.is_admin());

-- warranty_claims
create policy "Customers view own warranty claims; admins view all"
  on public.warranty_claims for select
  using (public.is_admin() or (auth.uid() is not null and auth.uid() = user_id));

create policy "Admins update warranty claims"
  on public.warranty_claims for update
  using (public.is_admin())
  with check (public.is_admin());

-- service_requests
create policy "Customers view own service requests; admins view all"
  on public.service_requests for select
  using (public.is_admin() or (auth.uid() is not null and auth.uid() = user_id));

create policy "Admins update service requests"
  on public.service_requests for update
  using (public.is_admin())
  with check (public.is_admin());

-- Authenticated grants
grant select on public.return_requests to authenticated;
grant select, update on
  public.warranty_records,
  public.warranty_claims,
  public.service_requests
to authenticated;

-- Service role grants (for atomic RPCs, customer/guest submission APIs, admin ops)
grant select, insert, update, delete on
  public.return_requests,
  public.warranty_records,
  public.warranty_claims,
  public.service_requests
to service_role;

-- ----------------------------------------------------------------------------
-- 7. SEED M10 NOTIFICATION RULES FOR M13-B EVENTS (SANDBOX MODE SAFE)
-- ----------------------------------------------------------------------------

insert into public.notification_event_rules (
  event_key, audience, label, description, whatsapp_enabled, email_enabled, in_app_enabled, sort_order
) values
  ('admin.return_requested', 'admin', 'New Return / Replacement Request', 'In-app alert when a customer submits a return or replacement request.', false, false, true, 109),
  ('admin.warranty_claim', 'admin', 'New Warranty Claim', 'In-app alert when a customer logs a warranty claim.', false, false, true, 110),
  ('admin.installation_requested', 'admin', 'New Installation / Service Request', 'In-app alert when a customer requests appliance installation or service.', false, false, true, 111),
  ('customer.warranty_expiring', 'customer', 'Warranty Expiry Reminder', 'Optional reminder before an appliance warranty expires.', false, true, false, 9)
on conflict (event_key) do nothing;

insert into public.notification_templates (
  event_key, email_subject, email_heading, email_body_intro, wa_template_name, wa_preview_body
) values (
  'customer.warranty_expiring',
  'Warranty Reminder: {{order_number}} — Gonal Showroom',
  'Your appliance warranty expires soon',
  'Hi {{customer_name}}, this is a friendly reminder that the warranty for your appliance from order {{order_number}} is approaching expiry. {{status_note}}',
  'gonal_warranty_reminder_v1',
  'Hi {{1}}, your Gonal appliance warranty for order {{2}} is expiring soon. {{3}}. Contact Gonal Showroom, Sakoli for assistance: {{4}}'
)
on conflict (event_key) do nothing;

-- ----------------------------------------------------------------------------
-- 8. ATOMIC SERVER-ONLY RPCs (EXACT-ONCE RESTOCKING & REFUND PROTECTION)
-- ----------------------------------------------------------------------------

-- 8a. Create return / replacement request with atomic quantity validation
create or replace function public.create_return_request_atomic(
  p_order_id uuid,
  p_order_item_id uuid,
  p_user_id uuid,
  p_request_type text,
  p_quantity integer,
  p_reason_code text,
  p_description text,
  p_evidence_paths jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_active_return_qty integer := 0;
  v_return_number text;
  v_return_id uuid;
  v_clean_desc text := trim(coalesce(p_description, ''));
begin
  if p_request_type not in ('return', 'replacement') then
    raise exception 'INVALID_TYPE: Request type must be return or replacement.';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'INVALID_QUANTITY: Return quantity must be at least 1.';
  end if;

  if length(v_clean_desc) < 8 then
    raise exception 'DESCRIPTION_REQUIRED: Please describe the issue (at least 8 characters).';
  end if;

  -- Lock order & order item rows so concurrent return submissions cannot exceed qty
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND: Order does not exist.';
  end if;

  if v_order.order_status = 'cancelled' then
    raise exception 'ORDER_CANCELLED: Cancelled orders cannot have a return or replacement request.';
  end if;

  if v_order.order_status not in ('delivered', 'return_requested') then
    raise exception 'ORDER_NOT_DELIVERED: Returns or replacements can only be requested after delivery or showroom pickup.';
  end if;

  select * into v_item
  from public.order_items
  where id = p_order_item_id
    and order_id = p_order_id
  for update;

  if not found then
    raise exception 'ITEM_NOT_FOUND: Order item does not belong to this order.';
  end if;

  select coalesce(sum(quantity), 0) into v_active_return_qty
  from public.return_requests
  where order_item_id = p_order_item_id
    and status <> 'rejected';

  if (v_active_return_qty + p_quantity) > v_item.quantity then
    raise exception 'EXCEEDS_PURCHASED_QTY: You can request at most % remaining unit(s) for this item.',
      greatest(0, v_item.quantity - v_active_return_qty);
  end if;

  loop
    v_return_number :=
      'RET-' ||
      to_char(now() at time zone 'Asia/Kolkata', 'YYYYMMDD') ||
      '-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (
      select 1 from public.return_requests where return_number = v_return_number
    );
  end loop;

  insert into public.return_requests (
    return_number,
    order_id,
    order_number_snapshot,
    order_item_id,
    product_id,
    product_title_snapshot,
    sku_snapshot,
    user_id,
    customer_name,
    customer_phone,
    customer_email,
    request_type,
    quantity,
    reason_code,
    description,
    evidence_paths,
    status,
    refund_status
  ) values (
    v_return_number,
    v_order.id,
    v_order.order_number,
    v_item.id,
    v_item.product_id,
    v_item.product_title_snapshot,
    v_item.sku_snapshot,
    coalesce(p_user_id, v_order.user_id),
    v_order.customer_name,
    v_order.customer_phone,
    v_order.customer_email,
    p_request_type,
    p_quantity,
    p_reason_code,
    v_clean_desc,
    coalesce(p_evidence_paths, '[]'::jsonb),
    'requested',
    case when p_request_type = 'return' then 'pending' else 'not_applicable' end
  )
  returning id into v_return_id;

  if v_order.order_status = 'delivered' then
    update public.orders
    set order_status = 'return_requested'
    where id = v_order.id;

    insert into public.order_status_history (
      order_id, from_status, to_status, note, actor_id
    ) values (
      v_order.id,
      'delivered',
      'return_requested',
      initcap(p_request_type) || ' requested (' || v_return_number || ') for ' || v_item.product_title_snapshot,
      p_user_id
    );
  end if;

  return jsonb_build_object(
    'id', v_return_id,
    'return_number', v_return_number,
    'order_number', v_order.order_number
  );
end;
$$;

revoke all on function public.create_return_request_atomic(
  uuid, uuid, uuid, text, integer, text, text, jsonb
) from public, anon, authenticated;

grant execute on function public.create_return_request_atomic(
  uuid, uuid, uuid, text, integer, text, text, jsonb
) to service_role;

-- 8b. Exact-once inventory processing for received returns / replacement dispatches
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

-- 8c. Manual refund status tracking (Owner/Manager only — zero payment gateway)
create or replace function public.record_manual_refund_atomic(
  p_return_request_id uuid,
  p_refund_status text,
  p_refund_amount numeric,
  p_refund_mode text,
  p_refund_reference text,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.return_requests%rowtype;
  v_order public.orders%rowtype;
  v_other_refunds numeric(12, 2) := 0;
  v_clean_amount numeric(12, 2) := round(greatest(0, coalesce(p_refund_amount, 0)), 2);
  v_total_completed numeric(12, 2) := 0;
begin
  if p_refund_status not in ('not_applicable', 'pending', 'initiated', 'completed', 'rejected') then
    raise exception 'INVALID_REFUND_STATUS: Unsupported refund status.';
  end if;

  select * into v_req
  from public.return_requests
  where id = p_return_request_id
  for update;

  if not found then
    raise exception 'RETURN_NOT_FOUND: Return request does not exist.';
  end if;

  -- Lock completed refunds so a refund can never be marked completed twice with a new amount
  if v_req.refund_status = 'completed' then
    raise exception 'REFUND_ALREADY_COMPLETED: Refund for % is already marked completed and locked.', v_req.return_number;
  end if;

  select * into v_order
  from public.orders
  where id = v_req.order_id
  for update;

  if p_refund_status in ('pending', 'initiated', 'completed') then
    if v_clean_amount <= 0 then
      raise exception 'INVALID_AMOUNT: Enter a refund amount greater than ₹0.';
    end if;

    select coalesce(sum(refund_amount), 0) into v_other_refunds
    from public.return_requests
    where order_id = v_order.id
      and id <> v_req.id
      and refund_status in ('pending', 'initiated', 'completed');

    if (v_other_refunds + v_clean_amount) > (v_order.total_amount + 0.01) then
      raise exception 'REFUND_EXCEEDS_ORDER: Cumulative refunds (₹%) cannot exceed order total (₹%).',
        trim(to_char(v_other_refunds + v_clean_amount, 'FM999999990.00')),
        trim(to_char(v_order.total_amount, 'FM999999990.00'));
    end if;
  end if;

  update public.return_requests
  set
    refund_status = p_refund_status,
    refund_amount = case
      when p_refund_status in ('not_applicable', 'rejected') then 0
      else v_clean_amount
    end,
    refund_mode = nullif(trim(coalesce(p_refund_mode, '')), ''),
    refund_reference = nullif(trim(coalesce(p_refund_reference, '')), ''),
    refund_completed_at = case
      when p_refund_status = 'completed' then now()
      else null
    end,
    processed_by = p_actor_id
  where id = v_req.id;

  if p_refund_status = 'completed' then
    select coalesce(sum(refund_amount), 0) into v_total_completed
    from public.return_requests
    where order_id = v_order.id
      and refund_status = 'completed';

    update public.orders
    set
      payment_status = case
        when v_total_completed >= (v_order.total_amount - 0.01) then 'refunded'
        else 'partial_refund'
      end,
      order_status = case
        when v_total_completed >= (v_order.total_amount - 0.01) then 'refunded'
        else order_status
      end
    where id = v_order.id;

    insert into public.order_status_history (
      order_id, from_status, to_status, note, actor_id
    ) values (
      v_order.id,
      v_order.order_status,
      case
        when v_total_completed >= (v_order.total_amount - 0.01) then 'refunded'
        else v_order.order_status
      end,
      'Manual refund of ₹' || trim(to_char(v_clean_amount, 'FM999999990.00')) ||
        ' recorded for ' || v_req.return_number ||
        case when nullif(trim(coalesce(p_refund_mode, '')), '') is not null
          then ' via ' || replace(p_refund_mode, '_', ' ')
          else ''
        end,
      p_actor_id
    );
  end if;

  return jsonb_build_object(
    'return_id', v_req.id,
    'refund_status', p_refund_status,
    'refund_amount', v_clean_amount
  );
end;
$$;

revoke all on function public.record_manual_refund_atomic(
  uuid, text, numeric, text, text, uuid
) from public, anon, authenticated;

grant execute on function public.record_manual_refund_atomic(
  uuid, text, numeric, text, text, uuid
) to service_role;

notify pgrst, 'reload schema';

-- ============================================================================
-- REVERSIBLE ROLLBACK REFERENCE (run manually ONLY if rolling back M13-B):
--   drop function if exists public.record_manual_refund_atomic(uuid, text, numeric, text, text, uuid);
--   drop function if exists public.process_return_inventory_atomic(uuid, text, text, uuid, text);
--   drop function if exists public.create_return_request_atomic(uuid, uuid, uuid, text, integer, text, text, jsonb);
--   drop table if exists public.service_requests;
--   drop table if exists public.warranty_claims;
--   drop table if exists public.warranty_records;
--   drop table if exists public.return_requests;
--   delete from public.notification_templates where event_key = 'customer.warranty_expiring';
--   delete from public.notification_event_rules where event_key in (
--     'admin.return_requested', 'admin.warranty_claim',
--     'admin.installation_requested', 'customer.warranty_expiring'
--   );
-- ============================================================================
