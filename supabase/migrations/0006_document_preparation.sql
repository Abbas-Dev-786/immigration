-- IdentityGraph — deterministic document preparation
--
-- Derived versions are stored separately from immutable originals. A case can
-- be prepared repeatedly: the server removes prior derived rows/objects and
-- regenerates them deterministically from the current source documents.

alter table public.checklist_items
  add column single_package boolean not null default false;

-- Starter checklist items that commonly need one consolidated PDF package.
update public.checklist_items
set single_package = true
where title in ('Academic transcripts and certificates', 'Proof of funds and bank statements');

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  source_document_id uuid references public.documents(id) on delete cascade,
  checklist_item_id uuid references public.checklist_items(id) on delete set null,
  kind text not null check (kind in ('normalized', 'page', 'package')),
  filename text not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes integer not null check (size_bytes >= 0),
  page_count integer check (page_count is null or page_count >= 0),
  sha256 text not null check (char_length(sha256) = 64),
  preparation_version text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index document_versions_case_id_idx on public.document_versions (case_id, created_at desc);
create index document_versions_source_document_id_idx on public.document_versions (source_document_id);
create index document_versions_checklist_item_id_idx on public.document_versions (checklist_item_id);

alter table public.document_versions enable row level security;

create policy document_versions_select_own on public.document_versions
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = document_versions.case_id and c.owner_id = (select auth.uid())
    )
  );

grant select on public.document_versions to authenticated;
