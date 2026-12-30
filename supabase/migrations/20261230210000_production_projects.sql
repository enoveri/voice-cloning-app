-- Production projects: private, account-scoped script/scene workspaces.
create table public.production_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  kind text not null default 'custom' check (kind in ('custom','podcast','course','campaign','story','localization')),
  scenes jsonb not null default '[]'::jsonb check (
    jsonb_typeof(scenes) = 'array' and jsonb_array_length(scenes) <= 24 and octet_length(scenes::text) <= 600000
  ),
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index production_projects_owner on public.production_projects(user_id, updated_at desc);
alter table public.production_projects enable row level security;
revoke all on public.production_projects from public, anon, authenticated;
grant select, delete on public.production_projects to authenticated;
grant insert (title, kind, scenes) on public.production_projects to authenticated;
grant update (title, kind, scenes, revision) on public.production_projects to authenticated;
create policy production_read on public.production_projects for select to authenticated
  using (user_id = (select auth.uid()));
create policy production_create on public.production_projects for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy production_update on public.production_projects for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy production_delete on public.production_projects for delete to authenticated
  using (user_id = (select auth.uid()));
create function public.touch_production_project() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.touch_production_project() from public, anon, authenticated;
create trigger touch_production_project before update on public.production_projects
  for each row execute function public.touch_production_project();
