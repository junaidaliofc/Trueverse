-- Trueverse 2.0 Slice 1: goals core schema
-- Prerequisite: public.profiles exists (001) and preferably 007_mvp_profile_compat.sql.
-- Apply ONLY to trueverse-dev after explicit approval. Do not run against production.

create extension if not exists citext;

-- ---------------------------------------------------------------------------
-- skills catalog
-- ---------------------------------------------------------------------------

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name citext not null,
  slug citext not null unique,
  category text null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists skills_active_name_idx on public.skills (is_active, name);

-- ---------------------------------------------------------------------------
-- goals
-- ---------------------------------------------------------------------------

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 8 and 120),
  description text not null check (char_length(trim(description)) between 12 and 1000),
  goal_kind text not null default 'other'
    check (goal_kind in ('build', 'launch', 'learn', 'other')),
  category text not null default 'general',
  status text not null default 'active'
    check (status in ('draft', 'active', 'paused', 'completed', 'archived')),
  visibility text not null default 'private'
    check (visibility in ('private', 'discoverable')),
  target_date date null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists goals_owner_updated_idx
  on public.goals (owner_id, status, updated_at desc);

create index if not exists goals_discoverable_active_idx
  on public.goals (category, updated_at desc)
  where status = 'active' and visibility = 'discoverable';

create or replace function public.set_goals_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists goals_set_updated_at on public.goals;
create trigger goals_set_updated_at
  before update on public.goals
  for each row
  execute function public.set_goals_updated_at();

create or replace function public.protect_goal_owner()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.owner_id is distinct from auth.uid() then
      raise exception 'owner_id must match the authenticated user';
    end if;
  elsif tg_op = 'UPDATE' then
    if old.owner_id is distinct from auth.uid() then
      raise exception 'only the owner can update this goal';
    end if;
    if new.owner_id is distinct from old.owner_id then
      raise exception 'owner_id is immutable';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists goals_protect_owner on public.goals;
create trigger goals_protect_owner
  before insert or update on public.goals
  for each row
  execute function public.protect_goal_owner();

-- ---------------------------------------------------------------------------
-- goal_skills
-- ---------------------------------------------------------------------------

create table if not exists public.goal_skills (
  goal_id uuid not null references public.goals (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete restrict,
  relationship text not null check (relationship in ('offer', 'need')),
  proficiency text null check (proficiency in ('beginner', 'intermediate', 'advanced')),
  primary key (goal_id, skill_id, relationship)
);

create index if not exists goal_skills_skill_rel_idx
  on public.goal_skills (skill_id, relationship);

-- ---------------------------------------------------------------------------
-- collaboration_preferences (goal-scoped)
-- ---------------------------------------------------------------------------

create table if not exists public.collaboration_preferences (
  goal_id uuid primary key references public.goals (id) on delete cascade,
  styles text[] not null default array['co_build']::text[],
  availability_slots text[] not null default array['weekday_evening']::text[],
  hours_per_week smallint not null default 5 check (hours_per_week between 1 and 40),
  timezone text not null default 'UTC',
  languages text[] not null default array['en']::text[],
  work_mode text not null check (work_mode in ('remote', 'local', 'either')),
  communication_cadence text not null default 'async'
    check (communication_cadence in ('async', 'weekly', 'multiple_weekly')),
  updated_at timestamptz not null default now(),
  constraint collaboration_styles_nonempty check (cardinality(styles) >= 1),
  constraint collaboration_slots_nonempty check (cardinality(availability_slots) >= 1),
  constraint collaboration_languages_nonempty check (cardinality(languages) >= 1)
);

create or replace function public.set_collaboration_preferences_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists collaboration_preferences_set_updated_at on public.collaboration_preferences;
create trigger collaboration_preferences_set_updated_at
  before update on public.collaboration_preferences
  for each row
  execute function public.set_collaboration_preferences_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.skills enable row level security;
alter table public.goals enable row level security;
alter table public.goal_skills enable row level security;
alter table public.collaboration_preferences enable row level security;

drop policy if exists skills_authenticated_read on public.skills;
create policy skills_authenticated_read
  on public.skills
  for select
  to authenticated
  using (is_active = true);

drop policy if exists goals_owner_select on public.goals;
create policy goals_owner_select
  on public.goals
  for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists goals_owner_insert on public.goals;
create policy goals_owner_insert
  on public.goals
  for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists goals_owner_update on public.goals;
create policy goals_owner_update
  on public.goals
  for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists goals_owner_delete on public.goals;
create policy goals_owner_delete
  on public.goals
  for delete
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists goal_skills_owner_all on public.goal_skills;
create policy goal_skills_owner_all
  on public.goal_skills
  for all
  to authenticated
  using (
    exists (
      select 1 from public.goals g
      where g.id = goal_id and g.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.goals g
      where g.id = goal_id and g.owner_id = auth.uid()
    )
  );

drop policy if exists collaboration_preferences_owner_all on public.collaboration_preferences;
create policy collaboration_preferences_owner_all
  on public.collaboration_preferences
  for all
  to authenticated
  using (
    exists (
      select 1 from public.goals g
      where g.id = goal_id and g.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.goals g
      where g.id = goal_id and g.owner_id = auth.uid()
    )
  );

revoke all on table public.skills from anon;
revoke all on table public.goals from anon;
revoke all on table public.goal_skills from anon;
revoke all on table public.collaboration_preferences from anon;

grant select on table public.skills to authenticated;
grant select, insert, update, delete on table public.goals to authenticated;
grant select, insert, update, delete on table public.goal_skills to authenticated;
grant select, insert, update, delete on table public.collaboration_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- Seed starter skills (idempotent by slug)
-- ---------------------------------------------------------------------------

insert into public.skills (name, slug, category)
values
  ('TypeScript', 'typescript', 'engineering'),
  ('React', 'react', 'engineering'),
  ('Next.js', 'nextjs', 'engineering'),
  ('Node.js', 'nodejs', 'engineering'),
  ('Python', 'python', 'engineering'),
  ('PostgreSQL', 'postgresql', 'engineering'),
  ('Supabase', 'supabase', 'engineering'),
  ('Mobile development', 'mobile-development', 'engineering'),
  ('Testing', 'testing', 'engineering'),
  ('DevOps', 'devops', 'engineering'),
  ('Product design', 'product-design', 'design'),
  ('UI design', 'ui-design', 'design'),
  ('UX research', 'ux-research', 'design'),
  ('Brand design', 'brand-design', 'design'),
  ('Content writing', 'content-writing', 'growth'),
  ('Growth marketing', 'growth-marketing', 'growth'),
  ('SEO', 'seo', 'growth'),
  ('Product strategy', 'product-strategy', 'product'),
  ('Fundraising', 'fundraising', 'business'),
  ('Sales', 'sales', 'business'),
  ('Customer research', 'customer-research', 'product'),
  ('Operations', 'operations', 'business'),
  ('Data analysis', 'data-analysis', 'data'),
  ('Machine learning', 'machine-learning', 'data'),
  ('Technical writing', 'technical-writing', 'growth'),
  ('Mentoring', 'mentoring', 'learning'),
  ('Public speaking', 'public-speaking', 'learning')
on conflict (slug) do nothing;
