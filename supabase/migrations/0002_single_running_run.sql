-- IdentityGraph — Phase 6 hardening
-- At most one `running` processing run per case. Two concurrent POST
-- /process requests can no longer both start a run (check-then-act race);
-- the second insert fails with unique_violation (23505), which the server
-- maps to 409 RUN_IN_PROGRESS.
--
-- Run once in the Supabase SQL editor after 0001_init.sql.

create unique index if not exists processing_runs_one_running_per_case
  on public.processing_runs (case_id)
  where status = 'running';
