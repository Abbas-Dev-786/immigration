-- IdentityGraph — initial schema (hackathon MVP)
-- Run once in the Supabase SQL editor on a fresh project.
--
-- Key model (current Supabase guidance):
--   * Browser / SSR clients use the publishable key (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
--     together with the signed-in user's JWT; RLS below is the access boundary.
--   * Server-only pipeline routes use a secret key (SUPABASE_SECRET_KEY, never NEXT_PUBLIC_*)
--     for privileged writes (extraction persistence, storage uploads, review events).
--     Legacy anon / service_role keys are not used.
--
-- All timestamps are UTC (timestamptz). Primary keys are UUIDs.
-- Synthetic-data-only demo: cases.is_synthetic is constrained to true.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.case_status as enum ('draft', 'processing', 'review', 'completed', 'failed');
create type public.document_status as enum ('queued', 'processing', 'completed', 'failed', 'needs_review');
create type public.run_mode as enum ('sequential', 'concurrent');
create type public.run_status as enum ('queued', 'running', 'completed', 'partial', 'failed');
create type public.mention_extraction_status as enum ('complete', 'partial', 'ambiguous');
create type public.attribute_type as enum ('name', 'alias', 'dob', 'document_id', 'place', 'relationship', 'other');
create type public.source_locator_status as enum ('verified', 'approximate', 'unavailable');
create type public.ambiguity_status as enum ('none', 'ambiguous', 'partial', 'not_found');
create type public.review_status as enum ('needs_review', 'accepted_by_reviewer', 'rejected_by_reviewer', 'deferred');
create type public.explanation_status as enum ('valid', 'rejected', 'not_generated');
create type public.comparison_status as enum ('agree', 'possible_equivalent', 'conflict', 'missing', 'not_comparable');
create type public.review_action as enum ('accepted', 'rejected', 'deferred', 'reopened');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.cases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  status public.case_status not null default 'draft',
  is_synthetic boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cases_synthetic_only check (is_synthetic)
);

create table public.processing_runs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  model_id text not null,
  prompt_version text not null,
  schema_version text not null,
  normalization_version text not null,
  ranking_version text not null,
  concurrency_limit integer not null check (concurrency_limit between 1 and 16),
  mode public.run_mode not null default 'concurrent',
  status public.run_status not null default 'queued',
  started_at timestamptz,
  completed_at timestamptz,
  duration_ms integer,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  filename text not null,
  mime_type text not null,
  storage_path text not null unique,
  file_sha256 text not null,
  page_count integer,
  status public.document_status not null default 'queued',
  error_code text,
  error_message text,
  extraction_run_id uuid references public.processing_runs(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A person mention is a person-like entity described in ONE source record.
-- It is never a verified person.
create table public.person_mentions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  mention_key text not null,
  role_in_document text,
  display_name text,
  extraction_status public.mention_extraction_status not null default 'complete',
  created_at timestamptz not null default now(),
  unique (document_id, mention_key)
);

create table public.attribute_facts (
  id uuid primary key default gen_random_uuid(),
  person_mention_id uuid not null references public.person_mentions(id) on delete cascade,
  attribute_type public.attribute_type not null,
  raw_value text not null,
  normalized_value text,
  normalization_method text,
  calendar_system text,
  -- Extension columns used by deterministic comparison:
  identifier_type text,      -- e.g. passport | national_id (document_id facts)
  relationship_role text,    -- e.g. father | mother | sibling (relationship facts)
  relationship_person text,  -- related person's name as stated (relationship facts)
  source_page integer,
  source_quote text,
  source_locator_status public.source_locator_status not null default 'unavailable',
  ambiguity_status public.ambiguity_status not null default 'none',
  extraction_model_id text,
  created_at timestamptz not null default now()
);

create table public.candidate_matches (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  mention_a_id uuid not null references public.person_mentions(id) on delete cascade,
  mention_b_id uuid not null references public.person_mentions(id) on delete cascade,
  ranking_score numeric(5, 2) not null default 0,
  ranking_breakdown jsonb not null default '{}'::jsonb,
  review_label text,
  review_status public.review_status not null default 'needs_review',
  conflict_count integer not null default 0,
  explanation text,
  explanation_fact_ids uuid[] not null default '{}',
  explanation_status public.explanation_status not null default 'not_generated',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint candidate_matches_distinct check (mention_a_id <> mention_b_id),
  constraint candidate_matches_canonical_order check (mention_a_id < mention_b_id),
  unique (case_id, mention_a_id, mention_b_id)
);

create table public.match_evidence (
  id uuid primary key default gen_random_uuid(),
  candidate_match_id uuid not null references public.candidate_matches(id) on delete cascade,
  attribute_type text not null,
  fact_a_id uuid references public.attribute_facts(id) on delete set null,
  fact_b_id uuid references public.attribute_facts(id) on delete set null,
  comparison_status public.comparison_status not null,
  comparison_method text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Append-only audit trail of human review decisions. No update/delete policies exist.
create table public.review_events (
  id uuid primary key default gen_random_uuid(),
  candidate_match_id uuid not null references public.candidate_matches(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  actor_email text,
  action public.review_action not null,
  note text,
  previous_status text not null,
  new_status text not null,
  created_at timestamptz not null default now()
);

-- Chronological timeline of case-level events (uploads, runs, document results, reviews).
create table public.case_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  event_type text not null,
  actor_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes (every foreign key column is indexed, plus RLS predicate columns)
-- ---------------------------------------------------------------------------

create index cases_owner_id_idx on public.cases (owner_id, created_at desc);
create index processing_runs_case_id_idx on public.processing_runs (case_id, created_at desc);
create index documents_case_id_idx on public.documents (case_id, created_at);
create index documents_case_sha_idx on public.documents (case_id, file_sha256);
create index documents_extraction_run_id_idx on public.documents (extraction_run_id);
create index person_mentions_document_id_idx on public.person_mentions (document_id);
create index attribute_facts_mention_id_idx on public.attribute_facts (person_mention_id);
create index candidate_matches_case_id_idx on public.candidate_matches (case_id, ranking_score desc);
create index candidate_matches_review_status_idx on public.candidate_matches (case_id, review_status);
create index candidate_matches_mention_a_id_idx on public.candidate_matches (mention_a_id);
create index candidate_matches_mention_b_id_idx on public.candidate_matches (mention_b_id);
create index match_evidence_candidate_id_idx on public.match_evidence (candidate_match_id);
create index match_evidence_fact_a_id_idx on public.match_evidence (fact_a_id);
create index match_evidence_fact_b_id_idx on public.match_evidence (fact_b_id);
create index review_events_candidate_id_idx on public.review_events (candidate_match_id, created_at);
create index review_events_actor_id_idx on public.review_events (actor_id);
create index case_events_case_id_idx on public.case_events (case_id, created_at);

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger cases_set_updated_at before update on public.cases
  for each row execute function public.set_updated_at();
create trigger documents_set_updated_at before update on public.documents
  for each row execute function public.set_updated_at();
create trigger candidate_matches_set_updated_at before update on public.candidate_matches
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row-Level Security
--
-- Model: the signed-in owner (auth.uid()) can read everything under their own
-- cases; they may create/update/delete their own case rows. All pipeline
-- writes happen server-side with the secret key (which bypasses RLS).
-- No SECURITY DEFINER helpers are needed: ownership predicates are plain
-- EXISTS subqueries against public.cases, and auth.uid() is wrapped in a
-- scalar subquery so it is evaluated once per statement.
-- ---------------------------------------------------------------------------

alter table public.cases enable row level security;
alter table public.processing_runs enable row level security;
alter table public.documents enable row level security;
alter table public.person_mentions enable row level security;
alter table public.attribute_facts enable row level security;
alter table public.candidate_matches enable row level security;
alter table public.match_evidence enable row level security;
alter table public.review_events enable row level security;
alter table public.case_events enable row level security;

-- cases: owner can read and manage their own synthetic cases.
create policy cases_select_own on public.cases
  for select to authenticated
  using (owner_id = (select auth.uid()));
create policy cases_insert_own on public.cases
  for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy cases_update_own on public.cases
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy cases_delete_own on public.cases
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- processing_runs: read-only for the case owner.
create policy processing_runs_select_own on public.processing_runs
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = processing_runs.case_id and c.owner_id = (select auth.uid())
    )
  );

-- documents: read-only for the case owner (uploads/writes go through the server).
create policy documents_select_own on public.documents
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = documents.case_id and c.owner_id = (select auth.uid())
    )
  );

create policy person_mentions_select_own on public.person_mentions
  for select to authenticated
  using (
    exists (
      select 1
      from public.documents d
      join public.cases c on c.id = d.case_id
      where d.id = person_mentions.document_id and c.owner_id = (select auth.uid())
    )
  );

create policy attribute_facts_select_own on public.attribute_facts
  for select to authenticated
  using (
    exists (
      select 1
      from public.person_mentions pm
      join public.documents d on d.id = pm.document_id
      join public.cases c on c.id = d.case_id
      where pm.id = attribute_facts.person_mention_id and c.owner_id = (select auth.uid())
    )
  );

create policy candidate_matches_select_own on public.candidate_matches
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = candidate_matches.case_id and c.owner_id = (select auth.uid())
    )
  );

create policy match_evidence_select_own on public.match_evidence
  for select to authenticated
  using (
    exists (
      select 1
      from public.candidate_matches cm
      join public.cases c on c.id = cm.case_id
      where cm.id = match_evidence.candidate_match_id and c.owner_id = (select auth.uid())
    )
  );

-- review_events: SELECT only. Inserts happen server-side (secret key) after
-- validating the transition; there are deliberately no UPDATE/DELETE policies,
-- so the trail is append-only for authenticated clients.
create policy review_events_select_own on public.review_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.candidate_matches cm
      join public.cases c on c.id = cm.case_id
      where cm.id = review_events.candidate_match_id and c.owner_id = (select auth.uid())
    )
  );

create policy case_events_select_own on public.case_events
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = case_events.case_id and c.owner_id = (select auth.uid())
    )
  );

-- Least-privilege grants. Data API access requires explicit grants (separate
-- from RLS): anon gets nothing; authenticated gets SELECT via RLS plus row
-- management on its own cases. Server routes use the secret key.
grant usage on schema public to authenticated;
revoke all on all tables in schema public from anon;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.cases to authenticated;

-- ---------------------------------------------------------------------------
-- Private storage bucket for synthetic documents
-- Objects are stored under "<owner_id>/<case_id>/<document_id>.<ext>".
-- Uploads and signed URL creation happen server-side (secret key); this
-- policy allows an authenticated owner to read only their own folder.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents',
  'documents',
  false,
  10485760,
  array['application/pdf', 'text/plain', 'image/png', 'image/jpeg']
)
on conflict (id) do nothing;

create policy documents_bucket_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
