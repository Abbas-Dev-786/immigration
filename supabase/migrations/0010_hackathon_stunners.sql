-- IdentityGraph — grounded AI review artifacts
--
-- Adds append-only records for case-scoped Q&A, adaptive intake follow-up
-- rounds, and pre-submission Red Team reviews. Every model output stores its
-- pinned model and prompt/schema versions so the consultant can audit it.
-- Writes happen only through ownership-checked server routes using the secret
-- key; authenticated users can read only rows under their own cases.

create table public.case_questions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 500),
  status text not null check (status in ('answered', 'insufficient_evidence', 'rejected', 'not_generated')),
  answer text,
  citations jsonb not null default '[]'::jsonb,
  reason text,
  model_id text not null,
  prompt_version text not null,
  schema_version text not null,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  attempts integer check (attempts is null or attempts >= 0),
  usage jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.intake_follow_up_rounds (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  intake_session_id uuid not null references public.intake_sessions(id) on delete cascade,
  status text not null check (status in ('valid', 'rejected', 'not_generated')),
  follow_ups jsonb not null default '[]'::jsonb,
  cited_question_keys text[] not null default '{}'::text[],
  reason text,
  model_id text not null,
  prompt_version text not null,
  schema_version text not null,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  attempts integer check (attempts is null or attempts >= 0),
  usage jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.red_team_reviews (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  status text not null check (status in ('valid', 'rejected', 'not_generated')),
  advocate_summary text not null default '',
  challenger_summary text not null default '',
  advocate_citation_ids text[] not null default '{}'::text[],
  challenger_citation_ids text[] not null default '{}'::text[],
  reason text,
  model_id text not null,
  prompt_version text not null,
  schema_version text not null,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  attempts integer check (attempts is null or attempts >= 0),
  usage jsonb,
  created_by uuid references auth.users(id) on delete set null,
  generated_at timestamptz not null default now()
);

create index case_questions_case_id_idx on public.case_questions (case_id, created_at desc);
create index intake_follow_up_rounds_case_id_idx on public.intake_follow_up_rounds (case_id, created_at desc);
create index intake_follow_up_rounds_session_id_idx on public.intake_follow_up_rounds (intake_session_id);
create index red_team_reviews_case_id_idx on public.red_team_reviews (case_id, generated_at desc);

alter table public.case_questions enable row level security;
alter table public.intake_follow_up_rounds enable row level security;
alter table public.red_team_reviews enable row level security;

create policy case_questions_select_own on public.case_questions
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = case_questions.case_id and c.owner_id = (select auth.uid())
    )
  );

create policy intake_follow_up_rounds_select_own on public.intake_follow_up_rounds
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = intake_follow_up_rounds.case_id and c.owner_id = (select auth.uid())
    )
  );

create policy red_team_reviews_select_own on public.red_team_reviews
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = red_team_reviews.case_id and c.owner_id = (select auth.uid())
    )
  );

grant select on public.case_questions, public.intake_follow_up_rounds, public.red_team_reviews to authenticated;
