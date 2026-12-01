-- Trueverse 2.0 Slice 1: minimal profile compatibility + legacy access harden
-- Prerequisite: Migration 001 already applied (public.profiles exists).
-- Apply ONLY to trueverse-dev after explicit approval. Do not run against production.
-- Additive only: does not drop/truncate/recreate profiles or Auth users.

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
-- Keep Auth → profile provisioning (preserve users; improve name capture)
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
-- Profiles RLS: owner/admin read; own insert/update (auth stays working)
-- ---------------------------------------------------------------------------

drop policy if exists "profiles are public" on public.profiles;
drop policy if exists profiles_select_own_or_admin on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists "users can update their own profile" on public.profiles;
drop policy if exists profiles_update_own on public.profiles;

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

revoke all on table public.profiles from anon;
grant select, insert, update on table public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Narrow legacy public feed reads (tables kept; no longer world-readable)
-- ---------------------------------------------------------------------------

drop policy if exists "public help requests are readable" on public.help_requests;
drop policy if exists help_requests_owner_or_admin_read on public.help_requests;

create policy help_requests_owner_or_admin_read
  on public.help_requests
  for select
  to authenticated
  using (auth.uid() = author_id or public.is_admin(auth.uid()));

drop policy if exists "community responses are readable" on public.community_responses;
drop policy if exists community_responses_owner_or_admin_read on public.community_responses;

create policy community_responses_owner_or_admin_read
  on public.community_responses
  for select
  to authenticated
  using (
    auth.uid() = author_id
    or public.is_admin(auth.uid())
  );

-- ---------------------------------------------------------------------------
-- Restrict privileged SECURITY DEFINER RPCs to service_role
-- (functions remain for continuity; member JWT clients cannot call them)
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

-- Keep is_admin / ensure_active_user callable for RLS policy expressions
revoke all on function public.is_admin(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated, service_role;

revoke all on function public.ensure_active_user(uuid) from public, anon, authenticated;
grant execute on function public.ensure_active_user(uuid) to service_role;
