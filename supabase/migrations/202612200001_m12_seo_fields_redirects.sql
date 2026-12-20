-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M12: ADMIN SEO FIELDS & SLUG REDIRECTS
-- Migration: 202612200001_m12_seo_fields_redirects.sql
-- Run after: 202612080001_m11_analytics_bi.sql
--
-- Safety & Compatibility Guarantees:
--   1. Strictly additive nullable columns (`seo_title`, `seo_description`,
--      `og_image_url`) on `public.products` and `public.categories`.
--   2. Adds `public.seo_redirects` for loop-free 301 redirects when an admin
--      updates a product or category slug (preserving Google rankings & links).
--   3. Preserves all existing RLS policies; grants read-only access on
--      `seo_redirects` to `anon` and `authenticated`, and writes strictly to
--      `owner` & `manager` (`public.is_owner_or_manager()`).
-- ============================================================================

-- 1. Optional Admin SEO metadata fields on products & categories
alter table public.products
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists og_image_url text;

alter table public.categories
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists og_image_url text;

-- 2. Loop-free SEO 301 Redirect registry (populated automatically on slug rename)
create table if not exists public.seo_redirects (
  old_path text primary key check (old_path ~ '^/' and length(old_path) <= 240),
  new_path text not null check (new_path ~ '^/' and length(new_path) <= 240 and new_path <> old_path),
  status_code integer not null default 301 check (status_code in (301, 308)),
  entity_type text not null default 'product' check (entity_type in ('product', 'category', 'page')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.seo_redirects enable row level security;

create or replace trigger trg_seo_redirects_updated_at
  before update on public.seo_redirects
  for each row execute function public.set_updated_at();

create policy "Public read seo redirects"
  on public.seo_redirects for select
  using (true);

create policy "Managers and owners insert seo redirects"
  on public.seo_redirects for insert
  with check (public.is_owner_or_manager());

create policy "Managers and owners update seo redirects"
  on public.seo_redirects for update
  using (public.is_owner_or_manager())
  with check (public.is_owner_or_manager());

create policy "Managers and owners delete seo redirects"
  on public.seo_redirects for delete
  using (public.is_owner_or_manager());

grant select on public.seo_redirects to anon;
grant select, insert, update, delete on public.seo_redirects to authenticated, service_role;

notify pgrst, 'reload schema';
