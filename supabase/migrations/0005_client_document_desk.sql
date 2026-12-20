-- IdentityGraph — Client Document Desk foundation
--
-- Adds agency-owned client records, per-case checklist snapshots, expiring
-- client upload links, and document-to-checklist assignment. All privileged
-- writes still go through server routes using the secret key after ownership
-- or token validation. Authenticated owners get read access through RLS only.

create type public.checklist_status as enum ('missing', 'received', 'needs_review', 'approved');
create type public.document_upload_source as enum ('consultant', 'client', 'demo');

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 200),
  email text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cases
  add column client_id uuid references public.clients(id) on delete set null,
  add column template_key text;

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  description text,
  category text not null default 'other' check (category in ('identity', 'education', 'finance', 'application', 'other')),
  required boolean not null default true,
  status public.checklist_status not null default 'missing',
  sort_order integer not null default 0 check (sort_order >= 0),
  consultant_note text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.upload_links (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid not null references auth.users(id) on delete cascade,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.documents
  add column checklist_item_id uuid references public.checklist_items(id) on delete set null,
  add column upload_source public.document_upload_source not null default 'consultant';

create index clients_owner_id_idx on public.clients (owner_id, created_at desc);
create index cases_client_id_idx on public.cases (client_id);
create index checklist_items_case_id_idx on public.checklist_items (case_id, sort_order);
create index upload_links_case_id_idx on public.upload_links (case_id, created_at desc);
create index upload_links_active_idx on public.upload_links (case_id, expires_at) where revoked_at is null;
create index documents_checklist_item_id_idx on public.documents (checklist_item_id);

create trigger clients_set_updated_at before update on public.clients
  for each row execute function public.set_updated_at();
create trigger checklist_items_set_updated_at before update on public.checklist_items
  for each row execute function public.set_updated_at();

-- A case may only reference a client owned by the same consultant. This closes
-- the cross-tenant reference path because authenticated owners can update their
-- own case rows directly through RLS.
create or replace function public.enforce_case_client_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
declare client_owner uuid;
begin
  if new.client_id is null then
    return new;
  end if;

  select owner_id into client_owner
  from public.clients
  where id = new.client_id;

  if client_owner is null or client_owner <> new.owner_id then
    raise exception 'case client must belong to the same owner';
  end if;

  return new;
end;
$$;

create trigger cases_enforce_client_owner
  before insert or update of client_id, owner_id on public.cases
  for each row execute function public.enforce_case_client_owner();

alter table public.clients enable row level security;
alter table public.checklist_items enable row level security;
alter table public.upload_links enable row level security;

create policy clients_select_own on public.clients
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy checklist_items_select_own on public.checklist_items
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = checklist_items.case_id and c.owner_id = (select auth.uid())
    )
  );

create policy upload_links_select_own on public.upload_links
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = upload_links.case_id and c.owner_id = (select auth.uid())
    )
  );

grant select on public.clients, public.checklist_items, public.upload_links to authenticated;
