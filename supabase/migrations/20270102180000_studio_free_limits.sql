-- Counters only. No scripts, provider keys, files or IP addresses.
create table public.studio_free_limits (
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check(provider in ('gemini','groq','openrouter')),
  used_on date not null,
  calls integer not null,
  last_used timestamptz not null,
  primary key(user_id,provider)
);
alter table public.studio_free_limits enable row level security;
revoke all on public.studio_free_limits from public, anon, authenticated;
create function public.reserve_studio_request(p_provider text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
begin
  if uid is null or p_provider is null or p_provider not in ('gemini','groq','openrouter')
     or not exists(select 1 from public.profiles where id=uid and not suspended)
     then return false; end if;
  insert into public.studio_free_limits as q(user_id,provider,used_on,calls,last_used)
  values(uid,p_provider,today,1,now())
  on conflict (user_id,provider) do update
    set used_on=today,calls=case when q.used_on=today then q.calls+1 else 1 end,last_used=now()
    where (q.used_on<>today or q.calls<12) and q.last_used<=now()-interval '1 second';
  return found;
end;
$$;
revoke all on function public.reserve_studio_request(text) from public,anon;
grant execute on function public.reserve_studio_request(text) to authenticated;
