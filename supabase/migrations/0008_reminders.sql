-- IdentityGraph — prepared client reminders
--
-- Records the reminder content a consultant prepares for a client. Delivery
-- uses mailto: or WhatsApp deep links in this phase; no message is sent to a
-- third party by the server without a configured provider.

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp')),
  recipient text,
  checklist_item_ids uuid[] not null default '{}'::uuid[],
  subject text not null,
  body text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index reminders_case_id_idx on public.reminders (case_id, created_at desc);

alter table public.reminders enable row level security;

create policy reminders_select_own on public.reminders
  for select to authenticated
  using (
    exists (
      select 1 from public.cases c
      where c.id = reminders.case_id and c.owner_id = (select auth.uid())
    )
  );

grant select on public.reminders to authenticated;
