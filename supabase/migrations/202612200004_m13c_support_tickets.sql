-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M13-C: CUSTOMER SUPPORT & COMPLAINTS CENTRE
-- Migration: 202612200004_m13c_support_tickets.sql
-- Run after: 202612200003_m13b_returns_warranty_service.sql
--
-- Security & Isolation Guarantees:
--   1. Strictly additive — zero destructive changes to M1–M13-B tables.
--   2. Strict per-customer RLS on `support_tickets`: Customer A can NEVER
--      read Customer B's tickets or any guest tickets.
--   3. Strict internal-note isolation on `support_ticket_messages`: RLS
--      enforces `is_internal_note = false` for non-admin callers at the
--      database layer so internal staff notes can NEVER leak to customers.
--   4. Guest ticket lookup uses SHA-256 token hash + constant-time 10-digit
--      mobile matching on the server (zero `anon` table access).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SUPPORT TICKETS TABLE (ALL 8 M13.5 CATEGORIES)
-- ----------------------------------------------------------------------------

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null unique,
  user_id uuid references public.profiles(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  order_number_snapshot text,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  guest_access_token_hash text,
  category text not null check (
    category in (
      'order_issue',
      'delivery_issue',
      'product_issue',
      'warranty',
      'installation',
      'return_replacement',
      'payment',
      'other'
    )
  ),
  priority text not null default 'normal' check (
    priority in ('low', 'normal', 'high', 'urgent')
  ),
  status text not null default 'open' check (
    status in (
      'open',
      'in_progress',
      'awaiting_customer',
      'escalated',
      'resolved',
      'closed'
    )
  ),
  subject text not null,
  assigned_to uuid references public.profiles(id) on delete set null,
  assigned_to_name text,
  escalated_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.support_tickets enable row level security;

create index if not exists idx_support_tickets_status_updated
  on public.support_tickets(status, last_message_at desc);
create index if not exists idx_support_tickets_user
  on public.support_tickets(user_id, last_message_at desc);
create index if not exists idx_support_tickets_order
  on public.support_tickets(order_id)
  where order_id is not null;
create index if not exists idx_support_tickets_assigned
  on public.support_tickets(assigned_to, status)
  where assigned_to is not null;

create or replace trigger trg_support_tickets_updated_at
  before update on public.support_tickets
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. SUPPORT TICKET CONVERSATION MESSAGES (WITH INTERNAL STAFF NOTE GUARD)
-- ----------------------------------------------------------------------------

create table if not exists public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  sender_role text not null check (sender_role in ('customer', 'admin', 'system')),
  sender_id uuid references public.profiles(id) on delete set null,
  sender_name text not null,
  body text not null,
  is_internal_note boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.support_ticket_messages enable row level security;

create index if not exists idx_support_ticket_messages_ticket
  on public.support_ticket_messages(ticket_id, created_at asc);

-- ----------------------------------------------------------------------------
-- 3. HARDENED RLS POLICIES & LEAST-PRIVILEGE GRANTS (ZERO ANON ACCESS!)
-- ----------------------------------------------------------------------------

create policy "Customers view own support tickets; admins view all"
  on public.support_tickets for select
  using (public.is_admin() or (auth.uid() is not null and auth.uid() = user_id));

create policy "Admins update support tickets"
  on public.support_tickets for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Customers view non-internal messages on own tickets; admins view all"
  on public.support_ticket_messages for select
  using (
    public.is_admin()
    or (
      is_internal_note = false
      and auth.uid() is not null
      and exists (
        select 1
        from public.support_tickets t
        where t.id = support_ticket_messages.ticket_id
          and t.user_id = auth.uid()
      )
    )
  );

create policy "Admins insert ticket messages"
  on public.support_ticket_messages for insert
  with check (public.is_admin());

-- Authenticated grants (ZERO anon access!)
grant select, update on public.support_tickets to authenticated;
grant select, insert on public.support_ticket_messages to authenticated;

-- Service role grants for validated customer/guest ticket APIs & admin actions
grant select, insert, update, delete on
  public.support_tickets,
  public.support_ticket_messages
to service_role;

-- ----------------------------------------------------------------------------
-- 4. SEED M10 ADMIN ALERT RULES FOR SUPPORT TICKETS (SANDBOX MODE SAFE)
-- ----------------------------------------------------------------------------

insert into public.notification_event_rules (
  event_key, audience, label, description, whatsapp_enabled, email_enabled, in_app_enabled, sort_order
) values
  ('admin.new_ticket', 'admin', 'New Customer Support Ticket', 'In-app alert when a customer or guest raises a support ticket.', false, false, true, 112),
  ('admin.ticket_escalated', 'admin', 'Escalated Support Ticket', 'Critical in-app alert when a support ticket is escalated for Owner/Manager review.', false, false, true, 113)
on conflict (event_key) do nothing;

notify pgrst, 'reload schema';

-- ============================================================================
-- REVERSIBLE ROLLBACK REFERENCE (run manually ONLY if rolling back M13-C):
--   drop table if exists public.support_ticket_messages;
--   drop table if exists public.support_tickets;
--   delete from public.notification_event_rules where event_key in (
--     'admin.new_ticket', 'admin.ticket_escalated'
--   );
-- ============================================================================
