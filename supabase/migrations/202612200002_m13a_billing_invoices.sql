-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M13-A: GST INVOICES, RETAIL BILLING & CREDIT NOTES
-- Migration: 202612200002_m13a_billing_invoices.sql
-- Run after: 202612200001_m12_seo_fields_redirects.sql
--
-- Safety, Legal & Accounting Guarantees:
--   1. Strictly additive on existing tables (`products`, `orders`, `order_items`).
--      Zero changes to checkout totals, Razorpay/payment code, or stock logic.
--   2. Defaults safely to `unregistered_retail` (Retail Bill / Cash Memo) with
--      `gst_registration_confirmed = false` and `prices_include_gst = true`.
--      Regular GST or Composition GST cannot be enabled without explicit Owner
--      confirmation and a valid 15-character Indian GSTIN.
--   3. Sequential, gap-free, concurrency-safe numbering per Indian Financial
--      Year (Apr 1 – Mar 31 IST) via row-locked `public.billing_sequences`.
--   4. Database-enforced IMMUTABILITY trigger on `public.invoices`: once
--      `status = 'issued'`, financial/numbering/party fields CANNOT be altered
--      or deleted; corrections must be recorded via sequential Credit Notes.
--   5. Unique partial index ensures at most ONE issued invoice per order;
--      Credit Notes enforce cumulative credited amount <= parent grand_total.
--   6. Extensible nullable `in_store_sale_id` column ready for future showroom
--      counter billing without adding POS bloat today.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE TAX & BILLING COLUMNS ON EXISTING TABLES
-- ----------------------------------------------------------------------------

alter table public.products
  add column if not exists hsn_code text,
  add column if not exists gst_rate numeric(5, 2)
    check (gst_rate is null or (gst_rate >= 0 and gst_rate <= 100));

alter table public.orders
  add column if not exists billing_address_snapshot jsonb,
  add column if not exists customer_gstin text;

alter table public.order_items
  add column if not exists hsn_code_snapshot text,
  add column if not exists gst_rate_snapshot numeric(5, 2)
    check (gst_rate_snapshot is null or (gst_rate_snapshot >= 0 and gst_rate_snapshot <= 100));

-- ----------------------------------------------------------------------------
-- 2. CONFIGURABLE BILLING & GST SETTINGS (SINGLETON id = 1)
-- ----------------------------------------------------------------------------

create table if not exists public.billing_settings (
  id integer primary key check (id = 1),
  tax_regime text not null default 'unregistered_retail'
    check (tax_regime in ('unregistered_retail', 'gst_regular', 'gst_composition')),
  gst_registration_confirmed boolean not null default false,
  legal_name text not null default 'Gonal',
  trade_name text not null default 'Gonal',
  gstin text,
  registered_address text,
  state_name text not null default 'Maharashtra',
  state_code text not null default '27' check (state_code ~ '^[0-9]{2}$'),
  prices_include_gst boolean not null default true,
  default_gst_rate numeric(5, 2) not null default 0
    check (default_gst_rate >= 0 and default_gst_rate <= 100),
  invoice_prefix text not null default 'GNL'
    check (invoice_prefix ~ '^[A-Z0-9-]{2,12}$'),
  credit_note_prefix text not null default 'CN'
    check (credit_note_prefix ~ '^[A-Z0-9-]{2,12}$'),
  auto_generate_on_delivery boolean not null default false,
  delivery_sac_code text not null default '996812',
  delivery_gst_mode text not null default 'exempt'
    check (delivery_gst_mode in ('exempt', 'fixed_rate', 'highest_item_rate')),
  delivery_gst_rate numeric(5, 2) not null default 0
    check (delivery_gst_rate >= 0 and delivery_gst_rate <= 100),
  invoice_footer_notes text default 'Thank you for shopping with Gonal Showroom, Sakoli. Retain this bill for warranty and service assistance.',
  bank_details_text text,
  authorized_signatory_name text,
  updated_at timestamptz not null default now(),
  constraint chk_gst_regime_requires_confirmation check (
    tax_regime = 'unregistered_retail'
    or (
      gst_registration_confirmed = true
      and gstin is not null
      and gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$'
    )
  )
);

alter table public.billing_settings enable row level security;

create or replace trigger trg_billing_settings_updated_at
  before update on public.billing_settings
  for each row execute function public.set_updated_at();

insert into public.billing_settings (id)
values (1)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 3. CONCURRENCY-SAFE SEQUENTIAL NUMBERING TABLE (PER INDIAN FINANCIAL YEAR)
-- ----------------------------------------------------------------------------

create table if not exists public.billing_sequences (
  doc_type text not null check (doc_type in ('invoice', 'credit_note')),
  financial_year text not null check (financial_year ~ '^[0-9]{4}-[0-9]{2}$'),
  last_number integer not null default 0 check (last_number >= 0),
  updated_at timestamptz not null default now(),
  primary key (doc_type, financial_year)
);

alter table public.billing_sequences enable row level security;

create or replace trigger trg_billing_sequences_updated_at
  before update on public.billing_sequences
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. IMMUTABLE INVOICES & CREDIT NOTES LEDGER
-- ----------------------------------------------------------------------------

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique,
  doc_type text not null
    check (doc_type in ('retail_bill', 'bill_of_supply', 'tax_invoice', 'credit_note')),
  financial_year text not null check (financial_year ~ '^[0-9]{4}-[0-9]{2}$'),
  sequence_number integer check (sequence_number is null or sequence_number > 0),
  order_id uuid references public.orders(id) on delete set null,
  order_number_snapshot text,
  in_store_sale_id uuid references public.in_store_sales(id) on delete set null,
  parent_invoice_id uuid references public.invoices(id) on delete restrict,
  user_id uuid references public.profiles(id) on delete set null,
  status text not null default 'issued'
    check (status in ('issued', 'failed')),
  failure_reason text,
  idempotency_key text unique,
  tax_regime_snapshot text not null
    check (tax_regime_snapshot in ('unregistered_retail', 'gst_regular', 'gst_composition')),
  prices_include_gst_snapshot boolean not null default true,
  seller_snapshot jsonb not null default '{}'::jsonb,
  buyer_snapshot jsonb not null default '{}'::jsonb,
  place_of_supply_state text,
  place_of_supply_code text,
  is_interstate boolean not null default false,
  taxable_subtotal numeric(12, 2) not null default 0 check (taxable_subtotal >= 0),
  discount_total numeric(12, 2) not null default 0 check (discount_total >= 0),
  cgst_total numeric(12, 2) not null default 0 check (cgst_total >= 0),
  sgst_total numeric(12, 2) not null default 0 check (sgst_total >= 0),
  igst_total numeric(12, 2) not null default 0 check (igst_total >= 0),
  tax_total numeric(12, 2) not null default 0 check (tax_total >= 0),
  delivery_sac_code text,
  delivery_gst_rate numeric(5, 2) not null default 0 check (delivery_gst_rate >= 0),
  delivery_taxable numeric(12, 2) not null default 0 check (delivery_taxable >= 0),
  delivery_cgst numeric(12, 2) not null default 0 check (delivery_cgst >= 0),
  delivery_sgst numeric(12, 2) not null default 0 check (delivery_sgst >= 0),
  delivery_igst numeric(12, 2) not null default 0 check (delivery_igst >= 0),
  delivery_total numeric(12, 2) not null default 0 check (delivery_total >= 0),
  round_off numeric(12, 2) not null default 0,
  grand_total numeric(12, 2) not null default 0 check (grand_total >= 0),
  line_items_snapshot jsonb not null default '[]'::jsonb,
  credit_note_reason text,
  notes text,
  issued_at timestamptz,
  issued_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint chk_issued_requires_number check (
    status <> 'issued' or (invoice_number is not null and sequence_number is not null and issued_at is not null)
  ),
  constraint chk_credit_note_requires_parent check (
    doc_type <> 'credit_note' or parent_invoice_id is not null
  )
);

alter table public.invoices enable row level security;

-- At most ONE issued primary invoice per online order (race-proof)
create unique index if not exists idx_invoices_one_active_per_order
  on public.invoices(order_id)
  where order_id is not null and doc_type <> 'credit_note' and status = 'issued';

-- At most ONE issued primary invoice per in-store sale (future extensibility)
create unique index if not exists idx_invoices_one_active_per_in_store_sale
  on public.invoices(in_store_sale_id)
  where in_store_sale_id is not null and doc_type <> 'credit_note' and status = 'issued';

create index if not exists idx_invoices_order_created
  on public.invoices(order_id, created_at desc);

create index if not exists idx_invoices_user_created
  on public.invoices(user_id, created_at desc);

create index if not exists idx_invoices_parent
  on public.invoices(parent_invoice_id)
  where parent_invoice_id is not null;

create index if not exists idx_invoices_status_created
  on public.invoices(status, created_at desc);

-- Database-level IMMUTABILITY trigger: issued invoices/credit notes can NEVER
-- be edited or deleted. Corrections must be issued as sequential Credit Notes.
create or replace function public.enforce_invoice_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'issued' then
      raise exception 'INVOICE_IMMUTABLE: Issued invoice "%" cannot be deleted. Issue a Credit Note instead.', old.invoice_number;
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.status = 'issued' then
    raise exception 'INVOICE_IMMUTABLE: Issued invoice "%" is immutable and cannot be modified. Issue a Credit Note instead.', old.invoice_number;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_invoices_immutable on public.invoices;
create trigger trg_invoices_immutable
  before update or delete on public.invoices
  for each row execute function public.enforce_invoice_immutability();

-- ----------------------------------------------------------------------------
-- 5. RLS POLICIES & LEAST-PRIVILEGE GRANTS
-- ----------------------------------------------------------------------------

-- billing_settings: admins read; owners/managers update; zero anon access
create policy "Admins read billing settings"
  on public.billing_settings for select
  using (public.is_admin());

create policy "Managers and owners update billing settings"
  on public.billing_settings for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

-- billing_sequences: owners/managers view; mutations via atomic service RPCs
create policy "Admins read billing sequences"
  on public.billing_sequences for select
  using (public.is_admin());

-- invoices: customers read own ISSUED invoices; admins read all; writes strictly via service_role RPCs
create policy "Customers read own issued invoices; admins read all"
  on public.invoices for select
  using (
    public.is_admin()
    or (auth.uid() is not null and auth.uid() = user_id and status = 'issued')
  );

-- Authenticated least-privilege grants (ZERO anon access!)
grant select, update on public.billing_settings to authenticated;
grant select on public.billing_sequences to authenticated;
grant select on public.invoices to authenticated;

-- Service-role grants for server-side atomic RPCs, guest download verification, & PDF generation
grant select, insert, update, delete on
  public.billing_settings,
  public.billing_sequences,
  public.invoices
to service_role;

-- ----------------------------------------------------------------------------
-- 6. SEED M10 ADMIN ALERT RULE FOR INVOICE GENERATION FAILURES
-- ----------------------------------------------------------------------------

insert into public.notification_event_rules (
  event_key, audience, label, description, whatsapp_enabled, email_enabled, in_app_enabled, sort_order
) values (
  'admin.invoice_failed',
  'admin',
  'Invoice Generation Failed',
  'In-app alert when automatic or manual invoice generation fails so Admin can retry.',
  false,
  false,
  true,
  108
)
on conflict (event_key) do nothing;

-- ----------------------------------------------------------------------------
-- 7. ATOMIC SERVER-ONLY RPCs (CONCURRENCY-SAFE & GAP-FREE)
-- ----------------------------------------------------------------------------

-- 7a. Issue a sequential, immutable primary invoice for an order (idempotent)
create or replace function public.issue_invoice_atomic(
  p_order_id uuid,
  p_doc_type text,
  p_financial_year text,
  p_prefix text,
  p_tax_regime text,
  p_prices_include_gst boolean,
  p_seller_snapshot jsonb,
  p_buyer_snapshot jsonb,
  p_place_of_supply_state text,
  p_place_of_supply_code text,
  p_is_interstate boolean,
  p_taxable_subtotal numeric,
  p_discount_total numeric,
  p_cgst_total numeric,
  p_sgst_total numeric,
  p_igst_total numeric,
  p_tax_total numeric,
  p_delivery_sac_code text,
  p_delivery_gst_rate numeric,
  p_delivery_taxable numeric,
  p_delivery_cgst numeric,
  p_delivery_sgst numeric,
  p_delivery_igst numeric,
  p_delivery_total numeric,
  p_round_off numeric,
  p_grand_total numeric,
  p_line_items_snapshot jsonb,
  p_notes text default null,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_existing public.invoices%rowtype;
  v_clean_prefix text := upper(trim(coalesce(p_prefix, 'GNL')));
  v_next_seq integer;
  v_invoice_number text;
  v_invoice_id uuid;
begin
  if p_doc_type not in ('retail_bill', 'bill_of_supply', 'tax_invoice') then
    raise exception 'INVALID_DOC_TYPE: Unsupported invoice document type.';
  end if;

  if p_financial_year is null or p_financial_year !~ '^[0-9]{4}-[0-9]{2}$' then
    raise exception 'INVALID_FINANCIAL_YEAR: Financial year must be in YYYY-YY format.';
  end if;

  -- Lock the order row first so concurrent clicks/auto-triggers serialize cleanly
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND: Order does not exist.';
  end if;

  -- Idempotency check: if an issued primary invoice already exists, return it
  -- WITHOUT incrementing billing_sequences!
  select * into v_existing
  from public.invoices
  where order_id = p_order_id
    and doc_type <> 'credit_note'
    and status = 'issued'
  limit 1;

  if found then
    return jsonb_build_object(
      'invoice_id', v_existing.id,
      'invoice_number', v_existing.invoice_number,
      'doc_type', v_existing.doc_type,
      'already_existed', true
    );
  end if;

  -- Lock & atomically increment the Financial Year sequence row
  insert into public.billing_sequences (doc_type, financial_year, last_number)
  values ('invoice', p_financial_year, 0)
  on conflict (doc_type, financial_year) do nothing;

  select last_number + 1 into v_next_seq
  from public.billing_sequences
  where doc_type = 'invoice' and financial_year = p_financial_year
  for update;

  update public.billing_sequences
  set last_number = v_next_seq
  where doc_type = 'invoice' and financial_year = p_financial_year;

  v_invoice_number := v_clean_prefix || '/' || p_financial_year || '/' || lpad(v_next_seq::text, 4, '0');

  -- Clear any old failed-attempt marker rows for this order now that generation succeeded
  delete from public.invoices
  where order_id = p_order_id
    and doc_type <> 'credit_note'
    and status = 'failed';

  insert into public.invoices (
    invoice_number,
    doc_type,
    financial_year,
    sequence_number,
    order_id,
    order_number_snapshot,
    user_id,
    status,
    tax_regime_snapshot,
    prices_include_gst_snapshot,
    seller_snapshot,
    buyer_snapshot,
    place_of_supply_state,
    place_of_supply_code,
    is_interstate,
    taxable_subtotal,
    discount_total,
    cgst_total,
    sgst_total,
    igst_total,
    tax_total,
    delivery_sac_code,
    delivery_gst_rate,
    delivery_taxable,
    delivery_cgst,
    delivery_sgst,
    delivery_igst,
    delivery_total,
    round_off,
    grand_total,
    line_items_snapshot,
    notes,
    issued_at,
    issued_by
  ) values (
    v_invoice_number,
    p_doc_type,
    p_financial_year,
    v_next_seq,
    v_order.id,
    v_order.order_number,
    v_order.user_id,
    'issued',
    p_tax_regime,
    p_prices_include_gst,
    coalesce(p_seller_snapshot, '{}'::jsonb),
    coalesce(p_buyer_snapshot, '{}'::jsonb),
    p_place_of_supply_state,
    p_place_of_supply_code,
    coalesce(p_is_interstate, false),
    round(greatest(0, coalesce(p_taxable_subtotal, 0)), 2),
    round(greatest(0, coalesce(p_discount_total, 0)), 2),
    round(greatest(0, coalesce(p_cgst_total, 0)), 2),
    round(greatest(0, coalesce(p_sgst_total, 0)), 2),
    round(greatest(0, coalesce(p_igst_total, 0)), 2),
    round(greatest(0, coalesce(p_tax_total, 0)), 2),
    p_delivery_sac_code,
    round(greatest(0, coalesce(p_delivery_gst_rate, 0)), 2),
    round(greatest(0, coalesce(p_delivery_taxable, 0)), 2),
    round(greatest(0, coalesce(p_delivery_cgst, 0)), 2),
    round(greatest(0, coalesce(p_delivery_sgst, 0)), 2),
    round(greatest(0, coalesce(p_delivery_igst, 0)), 2),
    round(greatest(0, coalesce(p_delivery_total, 0)), 2),
    round(coalesce(p_round_off, 0), 2),
    round(greatest(0, coalesce(p_grand_total, 0)), 2),
    coalesce(p_line_items_snapshot, '[]'::jsonb),
    nullif(trim(coalesce(p_notes, '')), ''),
    now(),
    p_actor_id
  )
  returning id into v_invoice_id;

  return jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'doc_type', p_doc_type,
    'already_existed', false
  );
end;
$$;

revoke all on function public.issue_invoice_atomic(
  uuid, text, text, text, text, boolean, jsonb, jsonb, text, text, boolean,
  numeric, numeric, numeric, numeric, numeric, numeric,
  text, numeric, numeric, numeric, numeric, numeric, numeric,
  numeric, numeric, jsonb, text, uuid
) from public, anon, authenticated;

grant execute on function public.issue_invoice_atomic(
  uuid, text, text, text, text, boolean, jsonb, jsonb, text, text, boolean,
  numeric, numeric, numeric, numeric, numeric, numeric,
  text, numeric, numeric, numeric, numeric, numeric, numeric,
  numeric, numeric, jsonb, text, uuid
) to service_role;

-- 7b. Issue a sequential, immutable Credit Note against an issued Invoice
create or replace function public.issue_credit_note_atomic(
  p_parent_invoice_id uuid,
  p_financial_year text,
  p_prefix text,
  p_taxable_subtotal numeric,
  p_cgst_total numeric,
  p_sgst_total numeric,
  p_igst_total numeric,
  p_tax_total numeric,
  p_delivery_taxable numeric,
  p_delivery_cgst numeric,
  p_delivery_sgst numeric,
  p_delivery_igst numeric,
  p_delivery_total numeric,
  p_round_off numeric,
  p_grand_total numeric,
  p_line_items_snapshot jsonb,
  p_reason text,
  p_idempotency_key text default null,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent public.invoices%rowtype;
  v_existing public.invoices%rowtype;
  v_already_credited numeric(12, 2);
  v_clean_amount numeric(12, 2) := round(coalesce(p_grand_total, 0), 2);
  v_clean_prefix text := upper(trim(coalesce(p_prefix, 'CN')));
  v_clean_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_clean_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_next_seq integer;
  v_cn_number text;
  v_cn_id uuid;
begin
  if v_clean_amount <= 0 then
    raise exception 'INVALID_AMOUNT: Credit Note amount must be greater than ₹0.';
  end if;

  if v_clean_reason is null then
    raise exception 'REASON_REQUIRED: Please enter a reason for issuing this Credit Note.';
  end if;

  if v_clean_key is not null then
    select * into v_existing
    from public.invoices
    where idempotency_key = v_clean_key
    limit 1;

    if found then
      return jsonb_build_object(
        'invoice_id', v_existing.id,
        'invoice_number', v_existing.invoice_number,
        'already_existed', true
      );
    end if;
  end if;

  -- Lock parent invoice row to prevent concurrent over-crediting
  select * into v_parent
  from public.invoices
  where id = p_parent_invoice_id
  for update;

  if not found or v_parent.status <> 'issued' or v_parent.doc_type = 'credit_note' then
    raise exception 'PARENT_INVOICE_INVALID: Credit Notes can only be issued against an issued invoice.';
  end if;

  select coalesce(sum(grand_total), 0) into v_already_credited
  from public.invoices
  where parent_invoice_id = p_parent_invoice_id
    and doc_type = 'credit_note'
    and status = 'issued';

  if (v_already_credited + v_clean_amount) > (v_parent.grand_total + 0.01) then
    raise exception 'CREDIT_EXCEEDS_INVOICE: Total credited amount (₹%) cannot exceed parent invoice total (₹%).',
      trim(to_char(v_already_credited + v_clean_amount, 'FM999999990.00')),
      trim(to_char(v_parent.grand_total, 'FM999999990.00'));
  end if;

  -- Lock & increment Credit Note FY sequence
  insert into public.billing_sequences (doc_type, financial_year, last_number)
  values ('credit_note', p_financial_year, 0)
  on conflict (doc_type, financial_year) do nothing;

  select last_number + 1 into v_next_seq
  from public.billing_sequences
  where doc_type = 'credit_note' and financial_year = p_financial_year
  for update;

  update public.billing_sequences
  set last_number = v_next_seq
  where doc_type = 'credit_note' and financial_year = p_financial_year;

  v_cn_number := v_clean_prefix || '/' || p_financial_year || '/' || lpad(v_next_seq::text, 4, '0');

  insert into public.invoices (
    invoice_number,
    doc_type,
    financial_year,
    sequence_number,
    order_id,
    order_number_snapshot,
    in_store_sale_id,
    parent_invoice_id,
    user_id,
    status,
    idempotency_key,
    tax_regime_snapshot,
    prices_include_gst_snapshot,
    seller_snapshot,
    buyer_snapshot,
    place_of_supply_state,
    place_of_supply_code,
    is_interstate,
    taxable_subtotal,
    discount_total,
    cgst_total,
    sgst_total,
    igst_total,
    tax_total,
    delivery_sac_code,
    delivery_gst_rate,
    delivery_taxable,
    delivery_cgst,
    delivery_sgst,
    delivery_igst,
    delivery_total,
    round_off,
    grand_total,
    line_items_snapshot,
    credit_note_reason,
    issued_at,
    issued_by
  ) values (
    v_cn_number,
    'credit_note',
    p_financial_year,
    v_next_seq,
    v_parent.order_id,
    v_parent.order_number_snapshot,
    v_parent.in_store_sale_id,
    v_parent.id,
    v_parent.user_id,
    'issued',
    v_clean_key,
    v_parent.tax_regime_snapshot,
    v_parent.prices_include_gst_snapshot,
    v_parent.seller_snapshot,
    v_parent.buyer_snapshot,
    v_parent.place_of_supply_state,
    v_parent.place_of_supply_code,
    v_parent.is_interstate,
    round(greatest(0, coalesce(p_taxable_subtotal, 0)), 2),
    0,
    round(greatest(0, coalesce(p_cgst_total, 0)), 2),
    round(greatest(0, coalesce(p_sgst_total, 0)), 2),
    round(greatest(0, coalesce(p_igst_total, 0)), 2),
    round(greatest(0, coalesce(p_tax_total, 0)), 2),
    v_parent.delivery_sac_code,
    v_parent.delivery_gst_rate,
    round(greatest(0, coalesce(p_delivery_taxable, 0)), 2),
    round(greatest(0, coalesce(p_delivery_cgst, 0)), 2),
    round(greatest(0, coalesce(p_delivery_sgst, 0)), 2),
    round(greatest(0, coalesce(p_delivery_igst, 0)), 2),
    round(greatest(0, coalesce(p_delivery_total, 0)), 2),
    round(coalesce(p_round_off, 0), 2),
    v_clean_amount,
    coalesce(p_line_items_snapshot, '[]'::jsonb),
    v_clean_reason,
    now(),
    p_actor_id
  )
  returning id into v_cn_id;

  return jsonb_build_object(
    'invoice_id', v_cn_id,
    'invoice_number', v_cn_number,
    'already_existed', false
  );
end;
$$;

revoke all on function public.issue_credit_note_atomic(
  uuid, text, text, numeric, numeric, numeric, numeric, numeric,
  numeric, numeric, numeric, numeric, numeric, numeric, numeric,
  jsonb, text, text, uuid
) from public, anon, authenticated;

grant execute on function public.issue_credit_note_atomic(
  uuid, text, text, numeric, numeric, numeric, numeric, numeric,
  numeric, numeric, numeric, numeric, numeric, numeric, numeric,
  jsonb, text, text, uuid
) to service_role;

-- 7c. Record an invoice generation failure WITHOUT consuming a sequence number
create or replace function public.record_invoice_failure_atomic(
  p_order_id uuid,
  p_financial_year text,
  p_tax_regime text,
  p_failure_reason text,
  p_actor_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_failed_id uuid;
begin
  select * into v_order
  from public.orders
  where id = p_order_id;

  if not found then
    raise exception 'ORDER_NOT_FOUND: Order does not exist.';
  end if;

  -- Remove older failed marker for the same order so only the latest failure shows
  delete from public.invoices
  where order_id = p_order_id
    and doc_type <> 'credit_note'
    and status = 'failed';

  insert into public.invoices (
    doc_type,
    financial_year,
    order_id,
    order_number_snapshot,
    user_id,
    status,
    failure_reason,
    tax_regime_snapshot,
    grand_total,
    issued_by
  ) values (
    case
      when p_tax_regime = 'gst_regular' then 'tax_invoice'
      when p_tax_regime = 'gst_composition' then 'bill_of_supply'
      else 'retail_bill'
    end,
    p_financial_year,
    v_order.id,
    v_order.order_number,
    v_order.user_id,
    'failed',
    left(coalesce(nullif(trim(p_failure_reason), ''), 'Unknown invoice generation error.'), 500),
    coalesce(p_tax_regime, 'unregistered_retail'),
    v_order.total_amount,
    p_actor_id
  )
  returning id into v_failed_id;

  return v_failed_id;
end;
$$;

revoke all on function public.record_invoice_failure_atomic(
  uuid, text, text, text, uuid
) from public, anon, authenticated;

grant execute on function public.record_invoice_failure_atomic(
  uuid, text, text, text, uuid
) to service_role;

-- 7d. Safely advance a Financial Year starting sequence floor (NEVER moves backwards)
create or replace function public.set_billing_sequence_floor_atomic(
  p_doc_type text,
  p_financial_year text,
  p_next_number integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_last integer;
  v_target_last integer := greatest(0, coalesce(p_next_number, 1) - 1);
begin
  if p_doc_type not in ('invoice', 'credit_note') then
    raise exception 'INVALID_DOC_TYPE: Sequence doc_type must be invoice or credit_note.';
  end if;

  if p_financial_year is null or p_financial_year !~ '^[0-9]{4}-[0-9]{2}$' then
    raise exception 'INVALID_FINANCIAL_YEAR: Financial year must be in YYYY-YY format.';
  end if;

  insert into public.billing_sequences (doc_type, financial_year, last_number)
  values (p_doc_type, p_financial_year, 0)
  on conflict (doc_type, financial_year) do nothing;

  select last_number into v_current_last
  from public.billing_sequences
  where doc_type = p_doc_type and financial_year = p_financial_year
  for update;

  if v_target_last < v_current_last then
    raise exception 'SEQUENCE_CANNOT_DECREASE: Next number cannot be set below % (already issued up to %).',
      v_current_last + 1, v_current_last;
  end if;

  update public.billing_sequences
  set last_number = v_target_last
  where doc_type = p_doc_type and financial_year = p_financial_year;

  return jsonb_build_object(
    'doc_type', p_doc_type,
    'financial_year', p_financial_year,
    'last_number', v_target_last,
    'next_number', v_target_last + 1
  );
end;
$$;

revoke all on function public.set_billing_sequence_floor_atomic(
  text, text, integer
) from public, anon, authenticated;

grant execute on function public.set_billing_sequence_floor_atomic(
  text, text, integer
) to service_role;

notify pgrst, 'reload schema';

-- ============================================================================
-- REVERSIBLE ROLLBACK REFERENCE (run manually ONLY if rolling back M13-A):
--   drop function if exists public.set_billing_sequence_floor_atomic(text, text, integer);
--   drop function if exists public.record_invoice_failure_atomic(uuid, text, text, text, uuid);
--   drop function if exists public.issue_credit_note_atomic(
--     uuid, text, text, numeric, numeric, numeric, numeric, numeric,
--     numeric, numeric, numeric, numeric, numeric, numeric, numeric,
--     jsonb, text, text, uuid
--   );
--   drop function if exists public.issue_invoice_atomic(
--     uuid, text, text, text, text, boolean, jsonb, jsonb, text, text, boolean,
--     numeric, numeric, numeric, numeric, numeric, numeric,
--     text, numeric, numeric, numeric, numeric, numeric, numeric,
--     numeric, numeric, jsonb, text, uuid
--   );
--   drop trigger if exists trg_invoices_immutable on public.invoices;
--   drop function if exists public.enforce_invoice_immutability();
--   drop table if exists public.invoices;
--   drop table if exists public.billing_sequences;
--   drop table if exists public.billing_settings;
--   delete from public.notification_event_rules where event_key = 'admin.invoice_failed';
--   -- Existing products, orders, order_items, inventory, payments remain intact.
-- ============================================================================
