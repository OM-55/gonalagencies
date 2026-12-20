-- ============================================================================
-- GONAL M14 — PRODUCTION READINESS, RATE LIMITING & SYSTEM ERROR LOGS
-- Purely additive migration. Preserves all M1-M13 tables, policies, and data.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Serverless-Safe Sliding/Fixed-Window Rate Limit Buckets
--    Accessible ONLY via service_role and the atomic RPC below.
-- ----------------------------------------------------------------------------
create table if not exists public.api_rate_limits (
  bucket_key text primary key check (char_length(bucket_key) between 3 and 180),
  hit_count integer not null default 0 check (hit_count >= 0),
  window_started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_api_rate_limits_updated_at
  on public.api_rate_limits (updated_at);

alter table public.api_rate_limits enable row level security;

revoke all on table public.api_rate_limits from public, anon, authenticated;
grant all on table public.api_rate_limits to service_role;

create or replace function public.check_rate_limit_atomic(
  p_bucket_key text,
  p_max_requests integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer,
  current_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_count integer;
  v_window_start timestamptz;
  v_retry integer;
begin
  if p_bucket_key is null or char_length(trim(p_bucket_key)) < 3 then
    raise exception 'Invalid rate limit bucket key';
  end if;
  if p_max_requests is null or p_max_requests < 1 then
    raise exception 'p_max_requests must be >= 1';
  end if;
  if p_window_seconds is null or p_window_seconds < 1 then
    raise exception 'p_window_seconds must be >= 1';
  end if;

  -- Insert initial row if absent, then lock the single bucket row
  insert into public.api_rate_limits (bucket_key, hit_count, window_started_at, updated_at)
  values (p_bucket_key, 0, v_now, v_now)
  on conflict (bucket_key) do nothing;

  select arl.hit_count, arl.window_started_at
  into v_count, v_window_start
  from public.api_rate_limits arl
  where arl.bucket_key = p_bucket_key
  for update;

  -- Opportunistic bounded pruning of stale buckets (> 24h old)
  delete from public.api_rate_limits
  where ctid in (
    select ctid
    from public.api_rate_limits
    where updated_at < v_now - interval '24 hours'
    limit 50
  );

  -- Window expired -> reset to 1
  if v_window_start + make_interval(secs => p_window_seconds) <= v_now then
    v_count := 1;
    v_window_start := v_now;
    update public.api_rate_limits
    set hit_count = v_count,
        window_started_at = v_window_start,
        updated_at = v_now
    where bucket_key = p_bucket_key;

    return query select true, greatest(p_max_requests - v_count, 0), 0, v_count;
    return;
  end if;

  -- Within window & under limit -> increment
  if v_count < p_max_requests then
    v_count := v_count + 1;
    update public.api_rate_limits
    set hit_count = v_count,
        updated_at = v_now
    where bucket_key = p_bucket_key;

    return query select true, greatest(p_max_requests - v_count, 0), 0, v_count;
    return;
  end if;

  -- Limit exceeded
  v_retry := greatest(
    1,
    ceil(extract(epoch from (v_window_start + make_interval(secs => p_window_seconds) - v_now)))::integer
  );

  update public.api_rate_limits
  set updated_at = v_now
  where bucket_key = p_bucket_key;

  return query select false, 0, v_retry, v_count;
end;
$$;

revoke all on function public.check_rate_limit_atomic(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit_atomic(text, integer, integer) to service_role;

-- ----------------------------------------------------------------------------
-- 2. Centralized PII-Safe Server Error Logs (for M14.3 /admin/system-health)
--    Visible & manageable strictly by owner and manager roles.
-- ----------------------------------------------------------------------------
create table if not exists public.system_error_logs (
  id uuid primary key default gen_random_uuid(),
  severity text not null default 'error' check (severity in ('warn', 'error', 'critical')),
  source text not null check (char_length(source) between 1 and 64),
  route text,
  message text not null check (char_length(message) between 1 and 1000),
  error_code text,
  context jsonb not null default '{}'::jsonb,
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_system_error_logs_created_at
  on public.system_error_logs (created_at desc);

create index if not exists idx_system_error_logs_unresolved
  on public.system_error_logs (created_at desc)
  where resolved_at is null;

alter table public.system_error_logs enable row level security;

drop policy if exists "Owners and managers read system_error_logs" on public.system_error_logs;
create policy "Owners and managers read system_error_logs"
  on public.system_error_logs
  for select
  to authenticated
  using (public.is_owner_or_manager());

drop policy if exists "Owners and managers update system_error_logs" on public.system_error_logs;
create policy "Owners and managers update system_error_logs"
  on public.system_error_logs
  for update
  to authenticated
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

drop policy if exists "Owners and managers delete system_error_logs" on public.system_error_logs;
create policy "Owners and managers delete system_error_logs"
  on public.system_error_logs
  for delete
  to authenticated
  using (public.is_owner_or_manager());

revoke all on table public.system_error_logs from public, anon;
grant select, update, delete on table public.system_error_logs to authenticated;
grant all on table public.system_error_logs to service_role;
