-- Rohtrello · advisor clean-up (2026-12-01).
-- public.rls_auto_enable() is Supabase's own event-trigger function (the
-- ensure_rls trigger turns on row-level security for new tables). It is not
-- an API for the app, so nobody needs to call it through /rest/v1/rpc.
-- The event trigger keeps working: Postgres runs it itself.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
