-- IdentityGraph — AI-guided intake and playbook snapshots
--
-- Cases snapshot a versioned playbook key. Public intake sessions are scoped
-- to a case and resolved only through a high-entropy token whose SHA-256 hash
-- is stored here. Answers and AI summaries remain consultant-review data.

alter table public.cases
  add column playbook_key text,
  add column playbook_version text;

create table public.intake_sessions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  playbook_key text not null,
  playbook_version text not null,
  token_hash text not null unique check (char_length(token_hash) = 64),
  status text not null default 'open' check (status in ('open', 'completed', 'revoked', 'expired')),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  completed_at timestamptz,
  summary jsonb,
  summary_status text not null default 'not_generated' check (summary_status in ('not_generated', 'valid', 'rejected')),
  summary_cited_keys text[] not null default '{}'::text[],
  summary_reason text,
  created_by uuid references auth.users(id) on delete set null,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.intake_answers (
  id uuid primary key default gen_random_uuid(),
  intake_session_id uuid not null references public.intake_sessions(id) on delete cascade,
  question_key text not null,
  answer_text text not null,
  answered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (intake_session_id, question_key)
);

create index intake_sessions_case_id_idx on public.intake_sessions (case_id, created_at desc);
create index intake_sessions_active_idx on public.intake_sessions (case_id, expires_at) where revoked_at is null;
create index intake_answers_session_id_idx on public.intake_answers (intake_session_id);

create trigger intake_sessions_set_updated_at before update on public.intake_sessions
  for each row execute function public.set_updated_at();
create trigger intake_answers_set_updated_at before update on public.intake_answers
  for each row execute function public.set_updated_at();

alter table public.intake_sessions enable row level security;
alter table public.intake_answers enable row level security;

create policy intake_sessions_select_own on public.intake_sessions
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = intake_sessions.case_id and c.owner_id = (select auth.uid())
    )
  );

create policy intake_answers_select_own on public.intake_answers
  for select to authenticated
  using (
    exists (
      select 1
      from public.intake_sessions s
      join public.cases c on c.id = s.case_id
      where s.id = intake_answers.intake_session_id and c.owner_id = (select auth.uid())
    )
  );

grant select on public.intake_sessions, public.intake_answers to authenticated;
