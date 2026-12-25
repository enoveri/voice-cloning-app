-- Each voice has a title its owner can change. `name` stays as the speaker's name given with the consent.
alter table public.voices add column title text check (char_length(title) between 1 and 60);
update public.voices set title = left(btrim(name), 60) where status <> 'deleted' and btrim(name) <> '';

drop function public.create_voice(text,text,text,text,text,real[]);
create function public.create_voice(p_name text, p_relationship text, p_method text, p_consent_text text, p_consent_version text, p_print real[], p_title text default null)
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
  insert into public.voices(id, user_id, name, title, relationship, consent_method, consent_text, consent_version, print, sample_path)
  values (vid, auth.uid(), btrim(p_name), left(coalesce(nullif(btrim(p_title), ''), btrim(p_name)), 60), p_relationship, p_method, p_consent_text, p_consent_version, p_print, auth.uid() || '/voices/' || vid || '.wav')
  returning * into v;
  return v;
end $$;

create function public.title_voice(p_id uuid, p_title text) returns public.voices language plpgsql security definer set search_path = '' as $$
declare v public.voices;
begin
  if coalesce(btrim(p_title), '') = '' then raise exception 'Give the voice a title.' using errcode = 'P0001'; end if;
  update public.voices set title = left(btrim(p_title), 60) where id = p_id and user_id = auth.uid() and status = 'ready' returning * into v;
  if v.id is null then raise exception 'That voice could not be found.' using errcode = 'P0001'; end if;
  return v;
end $$;

revoke all on function public.create_voice(text,text,text,text,text,real[],text), public.title_voice(uuid,text) from public, anon;
grant execute on function public.create_voice(text,text,text,text,text,real[],text), public.title_voice(uuid,text) to authenticated;
