-- IdentityGraph — deterministic packet QA findings
--
-- QA findings are generated server-side from extracted facts and document
-- metadata. They are review prompts, never eligibility or legal conclusions.
-- Consultants resolve or dismiss findings; authenticated users can only read
-- their own case findings.

alter type public.attribute_type add value if not exists 'document_expiry';
alter type public.attribute_type add value if not exists 'document_date';
alter type public.attribute_type add value if not exists 'signature';

create table public.qa_findings (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  checklist_item_id uuid references public.checklist_items(id) on delete set null,
  document_id uuid references public.documents(id) on delete cascade,
  rule_id text not null,
  rule_version text not null,
  severity text not null check (severity in ('info', 'warning', 'critical')),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  fingerprint text not null,
  title text not null,
  description text not null,
  evidence jsonb not null default '{}'::jsonb,
  consultant_note text,
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (case_id, fingerprint)
);

create index qa_findings_case_status_idx on public.qa_findings (case_id, status, severity);
create index qa_findings_document_id_idx on public.qa_findings (document_id);
create index qa_findings_checklist_item_id_idx on public.qa_findings (checklist_item_id);

create trigger qa_findings_set_updated_at before update on public.qa_findings
  for each row execute function public.set_updated_at();

alter table public.qa_findings enable row level security;

create policy qa_findings_select_own on public.qa_findings
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = qa_findings.case_id and c.owner_id = (select auth.uid())
    )
  );

grant select on public.qa_findings to authenticated;
