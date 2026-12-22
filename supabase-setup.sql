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

-- STEP 4: safety net. Whenever a record is changed or deleted, its PREVIOUS version is kept
-- in docs_history, so anything overwritten by mistake can be recovered.
-- View it in Supabase > Table Editor > docs_history (the app itself cannot read or change it).
create table if not exists public.docs_history (
  hid          bigserial   primary key,
  kind         text        not null,
  id           text        not null,
  data         jsonb,
  deleted      boolean,
  rev          bigint,
  updated_at   timestamptz,
  updated_by   text,
  replaced_at  timestamptz not null default now(),
  replaced_by  text
);
create index if not exists docs_history_lookup on public.docs_history (kind, id, hid desc);
alter table public.docs_history enable row level security;
revoke all on public.docs_history from anon, authenticated;

create or replace function public.docs_keep_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- photos, the activity log and undo points are large and not worth keeping old copies of
  if old.kind not in ('photo', 'log', 'undo') then
    if tg_op = 'DELETE' or old.data is distinct from new.data or old.deleted is distinct from new.deleted then
      insert into public.docs_history (kind, id, data, deleted, rev, updated_at, updated_by, replaced_by)
      values (old.kind, old.id, old.data, old.deleted, old.rev, old.updated_at, old.updated_by,
              coalesce(auth.jwt() ->> 'email', current_user));
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists docs_history_trg on public.docs;
create trigger docs_history_trg before update or delete on public.docs
for each row execute function public.docs_keep_history();
