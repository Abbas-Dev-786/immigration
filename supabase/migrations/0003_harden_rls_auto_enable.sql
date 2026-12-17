-- IdentityGraph — Phase 6 hardening (Supabase advisor remediation)
--
-- Supabase's optional "automatic RLS" helper (`public.rls_auto_enable()`) is a
-- SECURITY DEFINER event-trigger function (event trigger `ensure_rls`) that is
-- only meant to be invoked by PostgreSQL when a new table is created in
-- `public`. Because it lives in the exposed `public` schema, PostgREST also
-- exposes it via `/rest/v1/rpc/rls_auto_enable`, which the Security Advisor
-- flags (`anon_security_definer_function_executable` /
-- `authenticated_security_definer_function_executable`).
--
-- Revoke EXECUTE from API roles so the RPC endpoint is no longer callable by
-- anon/authenticated. Event-trigger invocation is unaffected (trigger functions
-- are executed by the system, not by API roles), so automatic RLS for future
-- `public` tables keeps working. Idempotent and safe if the helper does not
-- exist in this project.
--
-- Run once in the Supabase SQL editor after 0002_single_running_run.sql.

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end
$$;
