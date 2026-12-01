-- Trueverse 2.0 Slice 1: minimal profile compatibility + legacy access harden
-- Prerequisite: Migration 001 already applied (public.profiles exists).
-- Apply ONLY to trueverse-dev after explicit approval. Do not run against production.
-- Additive only: does not drop/truncate/recreate profiles or Auth users.
-- Depends only on objects from 001 (skips 002–006).

-- ---------------------------------------------------------------------------
-- Guard: profiles must already exist (001 applied)
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'public.profiles is missing. Apply 001_trueverse_schema.sql before this migration.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Auth → profile provisioning (preserve users; improve name capture)
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta_name text;
begin
  meta_name := nullif(
    trim(
      coalesce(
        new.raw_user_meta_data->>'name',
        new.raw_user_meta_data->>'full_name',
        ''
      )
    ),
    ''
  );

  insert into public.profiles (id, email, full_name, photo_url)
  values (
    new.id,
    new.email,
    coalesce(meta_name, ''),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do update
  set email = excluded.email,
      full_name = case
        when public.profiles.full_name = '' then excluded.full_name
        else public.profiles.full_name
      end,
      photo_url = coalesce(public.profiles.photo_url, excluded.photo_url);

  return new;
end;
$$;

-- Trigger-only: members must not call provisioning RPCs directly
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.sync_profile_email() from public, anon, authenticated;

-- Safe backfill for Auth users that predate profiles (does not wipe names/photos)
insert into public.profiles (id, email, full_name, photo_url)
select
  u.id,
  u.email,
  coalesce(
    nullif(trim(coalesce(
      u.raw_user_meta_data->>'name',
      u.raw_user_meta_data->>'full_name',
      ''
    )), ''),
    ''
  ),
  u.raw_user_meta_data->>'avatar_url'
from auth.users u
on conflict (id) do update
set
  email = excluded.email,
  full_name = case
    when public.profiles.full_name = '' then excluded.full_name
    else public.profiles.full_name
  end,
  photo_url = coalesce(public.profiles.photo_url, excluded.photo_url);

-- ---------------------------------------------------------------------------
-- Harden system-field protection (UPDATE + INSERT)
-- Blocks role / trust / disable / identity fields for non-admins.
-- ---------------------------------------------------------------------------

create or replace function public.protect_profile_system_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  caller_is_admin boolean := false;
begin
  if caller is not null then
    caller_is_admin := public.is_admin(caller);
  end if;

  -- No JWT (Auth triggers / service_role): allow provisioning and email sync
  if caller is null then
    return new;
  end if;

  -- INSERT from authenticated clients: force safe defaults (ignore forged privileges)
  if tg_op = 'INSERT' then
    if not caller_is_admin then
      new.role := 'member'::public.user_role;
      new.trust_score := 50;
      new.streak := 0;
      new.is_disabled := false;
      new.last_positive_at := null;
    end if;
    return new;
  end if;

  -- UPDATE with JWT: non-admins cannot change privileged columns
  if not caller_is_admin then
    if new.email is distinct from old.email
      or new.trueverse_id is distinct from old.trueverse_id
      or new.trust_score is distinct from old.trust_score
      or new.streak is distinct from old.streak
      or new.role is distinct from old.role
      or new.is_disabled is distinct from old.is_disabled
      or new.last_positive_at is distinct from old.last_positive_at
      or new.created_at is distinct from old.created_at then
      raise exception 'profile_system_fields_are_read_only';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_system_fields on public.profiles;
create trigger profiles_protect_system_fields
  before insert or update on public.profiles
  for each row execute function public.protect_profile_system_fields();

revoke all on function public.protect_profile_system_fields() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Profiles RLS: remove every existing policy, then recreate least-privilege set
-- ---------------------------------------------------------------------------

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
  loop
    execute format('drop policy if exists %I on public.profiles', pol.policyname);
  end loop;
end;
$$;

create policy profiles_select_own_or_admin
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id or public.is_admin(auth.uid()));

create policy profiles_insert_own
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id and is_disabled = false)
  with check (auth.uid() = id and is_disabled = false);

-- Column privileges: members cannot write privileged columns even if listed in UPDATE
revoke all on table public.profiles from anon;
revoke all on table public.profiles from authenticated;
grant select on table public.profiles to authenticated;
grant insert (id, email, full_name, photo_url, bio) on table public.profiles to authenticated;
grant update (full_name, bio, photo_url) on table public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- help_requests + community_responses: drop ALL policies, recreate locked set
-- ---------------------------------------------------------------------------

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'help_requests'
  loop
    execute format('drop policy if exists %I on public.help_requests', pol.policyname);
  end loop;

  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'community_responses'
  loop
    execute format('drop policy if exists %I on public.community_responses', pol.policyname);
  end loop;
end;
$$;

create policy help_requests_owner_or_admin_select
  on public.help_requests
  for select
  to authenticated
  using (auth.uid() = author_id or public.is_admin(auth.uid()));

create policy help_requests_owner_insert
  on public.help_requests
  for insert
  to authenticated
  with check (auth.uid() = author_id);

create policy help_requests_owner_update
  on public.help_requests
  for update
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

create policy community_responses_owner_or_admin_select
  on public.community_responses
  for select
  to authenticated
  using (auth.uid() = author_id or public.is_admin(auth.uid()));

create policy community_responses_owner_insert
  on public.community_responses
  for insert
  to authenticated
  with check (auth.uid() = author_id);

create policy community_responses_owner_or_admin_update
  on public.community_responses
  for update
  to authenticated
  using (auth.uid() = author_id or public.is_admin(auth.uid()))
  with check (auth.uid() = author_id or public.is_admin(auth.uid()));

revoke all on table public.help_requests from anon;
revoke all on table public.community_responses from anon;

-- ---------------------------------------------------------------------------
-- Restrict privileged SECURITY DEFINER RPCs to service_role
-- All signatures match 001; search_path already pinned on those functions.
-- ---------------------------------------------------------------------------

revoke all on function public.apply_trust_delta(uuid, integer, public.trust_event_reason, text, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.apply_trust_delta(uuid, integer, public.trust_event_reason, text, uuid, uuid, text)
  to service_role;

revoke all on function public.accept_positive_interaction(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.accept_positive_interaction(uuid, uuid)
  to service_role;

revoke all on function public.reject_positive_interaction(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.reject_positive_interaction(uuid, uuid)
  to service_role;

revoke all on function public.review_negative_report(uuid, uuid, public.report_status, text)
  from public, anon, authenticated;
grant execute on function public.review_negative_report(uuid, uuid, public.report_status, text)
  to service_role;

revoke all on function public.resolve_dispute(uuid, uuid, public.dispute_status, text, integer)
  from public, anon, authenticated;
grant execute on function public.resolve_dispute(uuid, uuid, public.dispute_status, text, integer)
  to service_role;

revoke all on function public.admin_adjust_trust(uuid, uuid, integer, text)
  from public, anon, authenticated;
grant execute on function public.admin_adjust_trust(uuid, uuid, integer, text)
  to service_role;

revoke all on function public.set_user_role(uuid, uuid, public.user_role)
  from public, anon, authenticated;
grant execute on function public.set_user_role(uuid, uuid, public.user_role)
  to service_role;

revoke all on function public.set_user_disabled(uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.set_user_disabled(uuid, uuid, boolean)
  to service_role;

-- RLS helpers: authenticated may call is_admin (used in policies); not anon/public
revoke all on function public.is_admin(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated, service_role;

revoke all on function public.ensure_active_user(uuid) from public, anon, authenticated;
grant execute on function public.ensure_active_user(uuid) to service_role;
