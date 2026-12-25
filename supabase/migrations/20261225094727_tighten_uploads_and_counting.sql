drop policy "add expected audio" on storage.objects;
create policy "add expected audio" on storage.objects for insert to authenticated
  with check (bucket_id = 'audio' and (storage.foldername(objects.name))[1] = (select auth.uid())::text and (
    exists (select 1 from public.voices v where v.sample_path = objects.name and v.user_id = (select auth.uid()) and v.status = 'pending')
    or exists (select 1 from public.voiceovers o where o.audio_path = objects.name and o.user_id = (select auth.uid()) and o.status = 'started')));

-- What counts towards an allowance: finished work, plus work still in progress.
create function private.counts(s text, t timestamptz) returns boolean language sql immutable set search_path = '' as $$
  select false;
$$;
drop function private.counts(text, timestamptz);
create view private.counted with (security_invoker = true) as
  select user_id, chars, created_at from public.voiceovers
  where status in ('done','deleted') or (status = 'started' and created_at > now() - interval '1 hour');

create or replace function public.my_usage() returns table (chars_used bigint, scripts_today bigint, voices bigint)
language sql stable security definer set search_path = '' as $$
  select
    (select coalesce(sum(chars),0) from private.counted where user_id = auth.uid() and created_at >= date_trunc('month', now())),
    (select count(*) from private.counted where user_id = auth.uid() and created_at > now() - interval '24 hours'),
    (select count(*) from public.voices where user_id = auth.uid() and status = 'ready');
$$;

create or replace function public.start_voiceover(p_voice uuid, p_script text, p_language text) returns public.voiceovers
language plpgsql security definer set search_path = '' as $$
declare p public.plans; used int; today int; tries int; c int := char_length(btrim(p_script)); o public.voiceovers; oid uuid := gen_random_uuid();
begin
  p := private.active_plan();
  if coalesce(c, 0) < 1 then raise exception 'Write something to say first.' using errcode = 'P0001'; end if;
  if c > p.chars_per_script then raise exception 'Scripts on the % plan can be up to % characters.', p.name, p.chars_per_script using errcode = 'P0001'; end if;
  if not exists (select 1 from public.voices where id = p_voice and user_id = auth.uid() and status = 'ready') then
    raise exception 'Choose a voice first.' using errcode = 'P0001';
  end if;
  select coalesce(sum(chars),0) into used from private.counted where user_id = auth.uid() and created_at >= date_trunc('month', now());
  select count(*) into today from private.counted where user_id = auth.uid() and created_at > now() - interval '24 hours';
  select count(*) into tries from public.voiceovers where user_id = auth.uid() and created_at > now() - interval '24 hours';
  if today >= p.scripts_per_day or tries >= p.scripts_per_day * 6 then
    raise exception 'You have reached the % plan limit of % voiceovers in 24 hours.', p.name, p.scripts_per_day using errcode = 'P0001';
  end if;
  if used + c > p.chars_per_month then
    raise exception 'This script needs % characters and you have % left this month.', c, greatest(p.chars_per_month - used, 0) using errcode = 'P0001';
  end if;
  insert into public.voiceovers(id, user_id, voice_id, title, script, chars, language, audio_path)
  values (oid, auth.uid(), p_voice, left(regexp_replace(btrim(p_script), '\s+', ' ', 'g'), 80), btrim(p_script), c, p_language, auth.uid() || '/voiceovers/' || oid || '.mp3')
  returning * into o;
  return o;
end $$;

create or replace function public.create_voice(p_name text, p_relationship text, p_method text, p_consent_text text, p_consent_version text, p_print real[])
returns public.voices language plpgsql security definer set search_path = '' as $$
declare p public.plans; n int; v public.voices; vid uuid := gen_random_uuid();
begin
  p := private.active_plan();
  if p_method = 'ticked' and p_relationship = 'present' then
    raise exception 'Another adult needs to record their own voice here.' using errcode = 'P0001';
  end if;
  update public.voices set status = 'deleted', deleted_at = now()
    where user_id = auth.uid() and status = 'pending' and created_at < now() - interval '10 minutes';
  select count(*) into n from public.voices where user_id = auth.uid() and status <> 'deleted';
  if n >= p.max_voices then
    raise exception 'Your % plan holds % voices. Delete one to add another.', p.name, p.max_voices using errcode = 'P0001';
  end if;
  insert into public.voices(id, user_id, name, relationship, consent_method, consent_text, consent_version, print, sample_path)
  values (vid, auth.uid(), btrim(p_name), p_relationship, p_method, p_consent_text, p_consent_version, p_print, auth.uid() || '/voices/' || vid || '.wav')
  returning * into v;
  return v;
end $$;
