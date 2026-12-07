-- ============================================================================
-- GONAL E-COMMERCE PLATFORM — M10 SERVICE_ROLE TABLE GRANTS
-- Migration: 202612070008_m10_service_role_grants.sql
-- Run after: 202612070007_m10_notifications.sql
--
-- Grants `service_role` table access to the 6 new M10 notification tables so
-- server-side notification dispatchers, guest order notifications, webhook
-- handlers, and Admin Notification Center can read/write safely.
-- Zero change to `anon` (still 0 access) or `authenticated` RLS policies.
-- ============================================================================

grant select, insert, update, delete on
  public.notification_settings,
  public.notification_event_rules,
  public.notification_templates,
  public.notification_logs,
  public.admin_alerts,
  public.notification_opt_outs
to service_role;

grant select on
  public.orders,
  public.order_items,
  public.order_deliveries,
  public.products,
  public.inventory,
  public.store_settings
to service_role;

notify pgrst, 'reload schema';
