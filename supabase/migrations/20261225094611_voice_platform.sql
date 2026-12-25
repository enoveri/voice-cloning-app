create table public.plans (
  id text primary key,
  name text not null,
  sort int not null,
  max_voices int not null,
  chars_per_month int not null,
  chars_per_script int not null,
  scripts_per_day int not null
);
insert into public.plans values
  ('free','Free',1,2,10000,1000,5),
  ('creator','Creator',2,10,100000,5000,50),
  ('business','Business',3,50,500000,10000,200);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' references public.plans(id),
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.voices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  relationship text not null check (relationship in ('self','child','present')),
  consent_method text not null check (consent_method in ('spoken','ticked')),
  consent_text text not null check (char_length(consent_text) between 40 and 1500),
  consent_version text not null check (char_length(consent_version) <= 20),
  consented_at timestamptz not null default now(),
  print real[] check (print is null or cardinality(print) <= 96),
  status text not null default 'pending' check (status in ('pending','ready','deleted')),
  sample_path text not null unique,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index voices_user on public.voices(user_id, created_at desc);

create table public.voiceovers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  voice_id uuid not null references public.voices(id) on delete cascade,
  title text not null default '',
  script text not null,
  chars int not null,
  language text not null check (char_length(language) <= 8),
  seconds real,
  status text not null default 'started' check (status in ('started','done','failed','deleted')),
  audio_path text not null unique,
  created_at timestamptz not null default now()
);
create index voiceovers_user on public.voiceovers(user_id, created_at desc);
create index voiceovers_voice on public.voiceovers(voice_id);

create table public.plan_interest (
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null references public.plans(id),
  created_at timestamptz not null default now(),
  primary key (user_id, plan)
);
create index plan_interest_plan on public.plan_interest(plan);
create index profiles_plan on public.profiles(plan);

alter table public.plans enable row level security;
alter table public.profiles enable row level security;
alter table public.voices enable row level security;
alter table public.voiceovers enable row level security;
alter table public.plan_interest enable row level security;

revoke all on public.plans, public.profiles, public.voices, public.voiceovers, public.plan_interest from anon, authenticated;
grant select on public.plans to anon, authenticated;
grant select on public.profiles, public.voices, public.voiceovers, public.plan_interest to authenticated;
grant insert (user_id, plan) on public.plan_interest to authenticated;

create policy "plans are public" on public.plans for select to anon, authenticated using (true);
create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own voices" on public.voices for select to authenticated using (user_id = (select auth.uid()) and status <> 'deleted');
create policy "own voiceovers" on public.voiceovers for select to authenticated using (user_id = (select auth.uid()) and status <> 'deleted');
create policy "own interest" on public.plan_interest for select to authenticated using (user_id = (select auth.uid()));
create policy "add own interest" on public.plan_interest for insert to authenticated with check (user_id = (select auth.uid()) and plan <> 'free');

create function public.on_signup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id) values (new.id);
  return new;
end $$;
revoke all on function public.on_signup() from public, anon, authenticated;
create trigger on_signup after insert on auth.users for each row execute function public.on_signup();

-- Locks the caller's profile so limits can't be raced, and returns their plan.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create function private.active_plan() returns public.plans language plpgsql security definer set search_path = '' as $$
declare p public.plans; s boolean; pid text;
begin
  select plan, suspended into pid, s from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Please sign in.' using errcode = 'P0001'; end if;
  if s then raise exception 'This account is paused. Contact Vetella for help.' using errcode = 'P0001'; end if;
  select * into p from public.plans where id = pid;
  return p;
end $$;

create function public.create_voice(p_name text, p_relationship text, p_method text, p_consent_text text, p_consent_version text, p_print real[])
returns public.voices language plpgsql security definer set search_path = '' as $$
declare p public.plans; n int; v public.voices; vid uuid := gen_random_uuid();
begin
  p := private.active_plan();
  if p_method = 'ticked' and p_relationship <> 'self' then
    raise exception 'Uploads are only for your own voice. Record other speakers here instead.' using errcode = 'P0001';
  end if;
  update public.voices set status = 'deleted', deleted_at = now()
    where user_id = auth.uid() and status = 'pending' and created_at < now() - interval '1 hour';
  select count(*) into n from public.voices where user_id = auth.uid() and status <> 'deleted';
  if n >= p.max_voices then
    raise exception 'Your % plan holds % voices. Delete one to add another.', p.name, p.max_voices using errcode = 'P0001';
  end if;
  insert into public.voices(id, user_id, name, relationship, consent_method, consent_text, consent_version, print, sample_path)
  values (vid, auth.uid(), btrim(p_name), p_relationship, p_method, p_consent_text, p_consent_version, p_print, auth.uid() || '/voices/' || vid || '.wav')
  returning * into v;
  return v;
end $$;

create function public.finish_voice(p_id uuid) returns public.voices language plpgsql security definer set search_path = '' as $$
declare v public.voices;
begin
  update public.voices x set status = 'ready' where x.id = p_id and x.user_id = auth.uid() and x.status = 'pending'
    and exists (select 1 from storage.objects o where o.bucket_id = 'audio' and o.name = x.sample_path)
  returning * into v;
  if v.id is null then raise exception 'The recording did not finish uploading. Please try again.' using errcode = 'P0001'; end if;
  return v;
end $$;

-- Keeps the consent record (who, when, wording) after the voice is removed.
create function public.delete_voice(p_id uuid) returns void language sql security definer set search_path = '' as $$
  update public.voices set status = 'deleted', deleted_at = now(), print = null where id = p_id and user_id = auth.uid() and status <> 'deleted';
$$;

create function public.start_voiceover(p_voice uuid, p_script text, p_language text) returns public.voiceovers
language plpgsql security definer set search_path = '' as $$
declare p public.plans; used int; today int; tries int; c int := char_length(btrim(p_script)); o public.voiceovers; oid uuid := gen_random_uuid();
begin
  p := private.active_plan();
  if c < 1 then raise exception 'Write something to say first.' using errcode = 'P0001'; end if;
  if c > p.chars_per_script then raise exception 'Scripts on the % plan can be up to % characters.', p.name, p.chars_per_script using errcode = 'P0001'; end if;
  if not exists (select 1 from public.voices where id = p_voice and user_id = auth.uid() and status = 'ready') then
    raise exception 'Choose a voice first.' using errcode = 'P0001';
  end if;
  select coalesce(sum(chars),0) into used from public.voiceovers where user_id = auth.uid() and status <> 'failed' and created_at >= date_trunc('month', now());
  select count(*) filter (where status <> 'failed'), count(*) into today, tries from public.voiceovers where user_id = auth.uid() and created_at > now() - interval '24 hours';
  if today >= p.scripts_per_day or tries >= p.scripts_per_day * 6 then
    raise exception 'You have reached the % plan''s limit of % voiceovers in 24 hours.', p.name, p.scripts_per_day using errcode = 'P0001';
  end if;
  if used + c > p.chars_per_month then
    raise exception 'This script needs % characters and you have % left this month.', c, greatest(p.chars_per_month - used, 0) using errcode = 'P0001';
  end if;
  insert into public.voiceovers(id, user_id, voice_id, title, script, chars, language, audio_path)
  values (oid, auth.uid(), p_voice, left(regexp_replace(btrim(p_script), '\s+', ' ', 'g'), 80), btrim(p_script), c, p_language, auth.uid() || '/voiceovers/' || oid || '.mp3')
  returning * into o;
  return o;
end $$;

create function public.finish_voiceover(p_id uuid, p_seconds real) returns public.voiceovers language plpgsql security definer set search_path = '' as $$
declare o public.voiceovers;
begin
  update public.voiceovers x set status = 'done', seconds = p_seconds where x.id = p_id and x.user_id = auth.uid() and x.status = 'started'
    and exists (select 1 from storage.objects s where s.bucket_id = 'audio' and s.name = x.audio_path)
  returning * into o;
  if o.id is null then raise exception 'The voiceover did not finish saving.' using errcode = 'P0001'; end if;
  return o;
end $$;

-- A failed voiceover does not count towards the allowance.
create function public.fail_voiceover(p_id uuid) returns void language sql security definer set search_path = '' as $$
  update public.voiceovers set status = 'failed', script = '', title = '' where id = p_id and user_id = auth.uid() and status = 'started';
$$;

create function public.delete_voiceover(p_id uuid) returns void language sql security definer set search_path = '' as $$
  update public.voiceovers set status = 'deleted', script = '', title = '' where id = p_id and user_id = auth.uid() and status = 'done';
$$;

create function public.my_usage() returns table (chars_used bigint, scripts_today bigint, voices bigint)
language sql stable security definer set search_path = '' as $$
  select
    (select coalesce(sum(chars),0) from public.voiceovers where user_id = auth.uid() and status <> 'failed' and created_at >= date_trunc('month', now())),
    (select count(*) from public.voiceovers where user_id = auth.uid() and status <> 'failed' and created_at > now() - interval '24 hours'),
    (select count(*) from public.voices where user_id = auth.uid() and status <> 'deleted');
$$;

create function public.delete_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.' using errcode = 'P0001'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'audio' and name like auth.uid() || '/%') then
    raise exception 'Your audio files are still being removed. Please try again.' using errcode = 'P0001';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function private.active_plan() from public, anon, authenticated;
revoke all on function public.create_voice(text,text,text,text,text,real[]), public.finish_voice(uuid), public.delete_voice(uuid), public.start_voiceover(uuid,text,text),
  public.finish_voiceover(uuid,real), public.fail_voiceover(uuid), public.delete_voiceover(uuid), public.my_usage(), public.delete_account() from public, anon;
grant execute on function public.create_voice(text,text,text,text,text,real[]), public.finish_voice(uuid), public.delete_voice(uuid), public.start_voiceover(uuid,text,text),
  public.finish_voiceover(uuid,real), public.fail_voiceover(uuid), public.delete_voiceover(uuid), public.my_usage(), public.delete_account() to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('audio','audio',false,20971520,array['audio/wav','audio/mpeg']);

create policy "read own audio" on storage.objects for select to authenticated
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own audio" on storage.objects for delete to authenticated
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Uploads are only accepted for a voice or voiceover the database has just opened.
create policy "add expected audio" on storage.objects for insert to authenticated
  with check (bucket_id = 'audio' and (storage.foldername(name))[1] = (select auth.uid())::text and (
    exists (select 1 from public.voices v where v.sample_path = name and v.user_id = (select auth.uid()) and v.status = 'pending')
    or exists (select 1 from public.voiceovers o where o.audio_path = name and o.user_id = (select auth.uid()) and o.status = 'started')));
