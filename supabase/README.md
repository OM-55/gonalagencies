# Gonal Supabase Setup Guide (Mumbai `ap-south-1`)

## 1. Create Supabase Project
1. Create a project in **Asia South (Mumbai — `ap-south-1`)** so database latency matches Vercel `bom1`.
2. Copy `.env.example` to `.env.local` and paste:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (keep strictly server-only; also add all 3 in Vercel Environment Variables).

## 2. Run SQL Migrations
In Supabase Dashboard → **SQL Editor**, run these three files in order:
1. `supabase/migrations/202612020001_initial_schema.sql`
2. `supabase/migrations/202612020002_rls_and_storage.sql`
3. `supabase/migrations/202612060003_table_grants.sql`

## 3. Create & Promote the First Store Owner Account
1. In Supabase Dashboard → **Authentication → Users → Add User**, create your owner account (email + strong password, Auto Confirm User checked).
2. Run this SQL once in SQL Editor (replace with your owner email):

```sql
insert into public.user_roles (user_id, role_id)
select p.id, r.id
from public.profiles p
cross join public.roles r
where lower(p.email) = lower('owner@yourdomain.com')
  and r.name = 'owner'
on conflict do nothing;
```

3. Sign in at `/admin/login`.
