-- =====================================================================
--  School Office - online database setup for Supabase (free plan)
--  1. Change the email address(es) in STEP 3 below to the staff who will sign in.
--  2. In Supabase open "SQL Editor" > "New query", paste ALL of this, press "Run".
--  Running it again later is safe.
-- =====================================================================

-- STEP 1: one table holds all school records (students, fees, expenses, ...)
create table if not exists public.docs (
  kind        text        not null,
  id          text        not null,
  data        jsonb,
  deleted     boolean     not null default false,
  rev         bigint      not null default 0,
  updated_at  timestamptz not null default now(),
  updated_by  text,
  primary key (kind, id)
);
create sequence if not exists public.docs_rev_seq;
create index if not exists docs_rev_idx on public.docs (rev);

-- every change gets a new revision number so other computers can download it
create or replace function public.docs_bump() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.rev        := nextval('public.docs_rev_seq');
  new.updated_at := now();
  new.updated_by := coalesce(auth.jwt() ->> 'email', new.updated_by);
  return new;
end $$;
drop trigger if exists docs_bump on public.docs;
create trigger docs_bump before insert or update on public.docs
for each row execute function public.docs_bump();

-- STEP 2: only people on the members list can read or change anything
create table if not exists public.members (email text primary key);

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m
                 where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

alter table public.docs    enable row level security;
alter table public.members enable row level security;

drop policy if exists "members use docs" on public.docs;
create policy "members use docs" on public.docs
  for all to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists "see own membership" on public.members;
create policy "see own membership" on public.members
  for select to authenticated using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

revoke all on public.docs, public.members from anon;
grant select, insert, update, delete on public.docs to authenticated;
grant select on public.members to authenticated;

-- STEP 3: the staff emails allowed to use the app (change these!)
-- NOTE: creating a user in Supabase > Authentication > Users is NOT enough.
-- Every email that signs in must ALSO be listed here. To add someone later, run just:
--   insert into public.members (email) values ('new.person@gmail.com') on conflict do nothing;
insert into public.members (email) values
  ('your.email@example.com')
on conflict do nothing;
