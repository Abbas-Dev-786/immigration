-- IdentityGraph — adversarial cross-examination records
--
-- Each row is an immutable snapshot of one Advocate/Prosecutor review. It
-- never mutates the deterministic candidate match, and no UPDATE/DELETE
-- policies are created for authenticated users.
--
-- Run once in the Supabase SQL editor after 0003_harden_rls_auto_enable.sql.

create table public.cross_examinations (
  id uuid primary key default gen_random_uuid(),
  candidate_match_id uuid not null references public.candidate_matches(id) on delete cascade,
  status text not null check (status in ('valid', 'rejected', 'not_generated')),
  advocate_summary text not null,
  prosecutor_summary text not null,
  advocate_fact_ids text[] not null default '{}',
  prosecutor_fact_ids text[] not null default '{}',
  reason text,
  generated_at timestamptz not null default now(),
  model_id text not null,
  prompt_version text not null,
  schema_version text not null
);

create index cross_examinations_candidate_match_id_idx
  on public.cross_examinations (candidate_match_id, generated_at desc);

alter table public.cross_examinations enable row level security;

-- The case owner can read cross-examinations through the owning candidate.
create policy cross_examinations_select_own on public.cross_examinations
  for select to authenticated
  using (
    exists (
      select 1
      from public.candidate_matches cm
      join public.cases c on c.id = cm.case_id
      where cm.id = cross_examinations.candidate_match_id
        and c.owner_id = (select auth.uid())
    )
  );

-- The case owner can create a cross-examination for their own candidate.
-- There are deliberately no UPDATE or DELETE policies: the record is append-only.
create policy cross_examinations_insert_own on public.cross_examinations
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.candidate_matches cm
      join public.cases c on c.id = cm.case_id
      where cm.id = cross_examinations.candidate_match_id
        and c.owner_id = (select auth.uid())
    )
  );

grant select, insert on public.cross_examinations to authenticated;
