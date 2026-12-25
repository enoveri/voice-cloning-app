-- Speech made on the server costs money, so what was delivered is counted even if the voiceover is later dropped.
alter table public.voiceovers add column if not exists engine_calls int not null default 0, add column if not exists served_chars int not null default 0;

create or replace view private.counted with (security_invoker = true) as
  select user_id,
    case when status in ('done','deleted') or (status = 'started' and created_at > now() - interval '1 hour') then chars else least(served_chars, chars) end as chars,
    created_at
  from public.voiceovers
  where status in ('done','deleted') or (status = 'started' and created_at > now() - interval '1 hour') or served_chars > 0;

-- Copies of voices held by a speech provider, and copies still waiting to be removed there. Only the speech service sees these.
create table public.engine_voices (
  voice_id uuid not null references public.voices(id) on delete cascade,
  engine text not null,
  external_id text not null,
  last_used timestamptz not null default now(),
  primary key (voice_id, engine)
);
create index engine_voices_oldest on public.engine_voices(engine, last_used);
create table public.engine_trash (
  engine text not null, external_id text not null, added_at timestamptz not null default now(),
  primary key (engine, external_id)
);
alter table public.engine_voices enable row level security;
alter table public.engine_trash enable row level security;
revoke all on public.engine_voices, public.engine_trash from anon, authenticated;
grant select, insert, update, delete on public.engine_voices, public.engine_trash to service_role;
grant select on public.voices, public.voiceovers to service_role;

-- Whatever removes a link (a deleted voice or account, or a client that skipped a step), the provider's copy is queued for removal.
create function private.queue_engine_copy() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.engine_trash(engine, external_id) values (old.engine, old.external_id) on conflict do nothing;
  return old;
end $$;
revoke all on function private.queue_engine_copy() from public, anon, authenticated;
create trigger queue_engine_copy after delete on public.engine_voices for each row execute function private.queue_engine_copy();

create or replace function public.delete_voice(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.voices set status = 'deleted', deleted_at = now(), print = null where id = p_id and user_id = auth.uid() and status <> 'deleted';
  if found then delete from public.engine_voices where voice_id = p_id; end if;
end $$;

-- Reserves one speech request. The cap allows retries without letting one script be generated over and over.
create function public.claim_part(p_user uuid, p_id uuid, p_parts int) returns void language plpgsql security definer set search_path = '' as $$
declare o public.voiceovers;
begin
  if exists (select 1 from public.profiles where id = p_user and suspended) then raise exception 'This account is paused. Contact Vetella for help.' using errcode = 'P0001'; end if;
  select * into o from public.voiceovers where id = p_id and user_id = p_user for update;
  if not found or o.status <> 'started' or o.created_at < now() - interval '1 hour' then
    raise exception 'This voiceover has expired. Discard it and start again.' using errcode = 'P0001';
  end if;
  if o.engine_calls >= p_parts * 2 + 2 then
    raise exception 'This voiceover has been tried too many times. Discard it and start again.' using errcode = 'P0001';
  end if;
  update public.voiceovers set engine_calls = engine_calls + 1 where id = p_id;
end $$;
create function public.served_part(p_id uuid, p_chars int) returns void language sql security definer set search_path = '' as $$
  update public.voiceovers set served_chars = served_chars + p_chars where id = p_id;
$$;
revoke all on function public.claim_part(uuid,uuid,int), public.served_part(uuid,int) from public, anon, authenticated;
grant execute on function public.claim_part(uuid,uuid,int), public.served_part(uuid,int) to service_role;
