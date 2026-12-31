-- A listing advertises an adult's services. It never exposes a sample or an account identifier.
create schema voice_tools;
revoke all on schema voice_tools from public, anon, authenticated;
grant usage on schema voice_tools to authenticated, anon;
create table voice_tools.listings (
 id uuid primary key default gen_random_uuid(),
 voice uuid not null unique references public.voices(id) on delete cascade,
 alias text not null check (length(trim(alias)) between 2 and 50),
 locale text not null check (length(trim(locale)) between 2 and 60),
 bio text not null check (length(trim(bio)) between 10 and 360),
 rate int not null check (rate between 1 and 100000),
 agreed_at timestamptz not null default now(), consent_version text not null default 'casting-v1'
);
create table voice_tools.briefs (
 id uuid primary key default gen_random_uuid(), listing uuid not null references voice_tools.listings(id) on delete cascade,
 buyer uuid not null references public.profiles(id) on delete cascade,
 details text not null check(length(trim(details)) between 12 and 1000),
 budget int not null check(budget between 1 and 1000000),
 state text not null default 'pending' check(state in ('pending','interested','declined','withdrawn')),
 created_at timestamptz not null default now()
);
create unique index open_brief on voice_tools.briefs(listing,buyer) where state in ('pending','interested');
create index briefs_by_buyer on voice_tools.briefs(buyer,created_at desc);
create index briefs_by_listing on voice_tools.briefs(listing);
alter table voice_tools.listings enable row level security;
alter table voice_tools.briefs enable row level security;
revoke all on all tables in schema voice_tools from public, anon, authenticated;

create function voice_tools.cast_action(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); lid uuid:=(args->>'id')::uuid; result jsonb;
begin
 if uid is null or not exists(select 1 from public.profiles where id=uid and not suspended) then raise exception 'Sign in with an active account.'; end if;
 if op='list' then
   select jsonb_build_object('listings',coalesce(jsonb_agg(jsonb_build_object('id',l.id,'alias',l.alias,'locale',l.locale,'bio',l.bio,'rate',l.rate,'mine',v.user_id=uid) order by l.agreed_at desc),'[]')) into result
   from voice_tools.listings l join public.voices v on v.id=l.voice join public.profiles p on p.id=v.user_id
   where v.status='ready' and v.relationship='self' and not p.suspended;
   return result || jsonb_build_object('briefs',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'listing',l.id,'alias',l.alias,'inbox',v.user_id=uid,'details',b.details,'budget',b.budget,'state',b.state) order by b.created_at desc),'[]') from voice_tools.briefs b join voice_tools.listings l on l.id=b.listing join public.voices v on v.id=l.voice where (b.buyer=uid or v.user_id=uid) and v.status='ready'));
 elsif op='publish' then
   if args->>'consent' is distinct from 'casting-v1' or not exists(select 1 from public.voices where id=lid and user_id=uid and relationship='self' and status='ready') then raise exception 'Only list your own voice with explicit permission.'; end if;
   insert into voice_tools.listings(voice,alias,locale,bio,rate) values(lid,trim(args->>'alias'),trim(args->>'locale'),trim(args->>'bio'),(args->>'rate')::int);
 elsif op='remove' then
   delete from voice_tools.listings l using public.voices v where l.id=lid and v.id=l.voice and v.user_id=uid;
 elsif op='request' then
   perform 1 from public.profiles where id=uid for update;
   if (select count(*) from voice_tools.briefs where buyer=uid and created_at>now()-interval '24 hours')>=10 then raise exception 'You can send ten briefs per day.';end if;
   insert into voice_tools.briefs(listing,buyer,details,budget)
     select l.id,uid,trim(args->>'details'),(args->>'budget')::int from voice_tools.listings l join public.voices v on v.id=l.voice join public.profiles p on p.id=v.user_id
     where l.id=lid and v.status='ready' and v.user_id<>uid and v.relationship='self' and not p.suspended;
 elsif op='withdraw' then
   update voice_tools.briefs set state='withdrawn' where id=lid and buyer=uid and state in ('pending','interested');
 elsif op in ('interested','declined') then
   update voice_tools.briefs b set state=op from voice_tools.listings l,public.voices v where b.id=lid and b.listing=l.id and l.voice=v.id and v.user_id=uid and v.status='ready' and b.state='pending';
 else raise exception 'Unknown action.'; end if;
 if not found then raise exception 'That action is no longer available.';end if;
 return jsonb_build_object('ok',true);
exception when unique_violation then raise exception 'This voice is already listed or has an open request.';
end $$;
create function public.voice_cast(op text, args jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select voice_tools.cast_action(op,args)$$;
revoke all on function voice_tools.cast_action(text,jsonb), public.voice_cast(text,jsonb) from public,anon;
grant execute on function voice_tools.cast_action(text,jsonb), public.voice_cast(text,jsonb) to authenticated;

-- Delivery keys expose the expressly selected project script, never audio or voice IDs.
create table voice_tools.delivery (
 project_id uuid primary key, owner_id uuid not null references public.profiles(id) on delete cascade,
 digest bytea unique not null, expires_at timestamptz not null default now()+interval '30 days',
 counter int not null default 0, period_start timestamptz not null default now(), last_used timestamptz
);
create index delivery_owner on voice_tools.delivery(owner_id);
alter table voice_tools.delivery enable row level security;
revoke all on voice_tools.delivery from public,anon,authenticated;
create function voice_tools.manage_delivery(pid uuid,op text) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); keyval text; result jsonb;
begin
 if uid is null or not exists(select 1 from public.production_projects where id=pid and user_id=uid) then raise exception 'Project unavailable.';end if;
 if op='revoke' then delete from voice_tools.delivery where project_id=pid and owner_id=uid;return '{}';end if;
 if op='issue' then
  if not exists(select 1 from public.profiles where id=uid and plan='business' and not suspended and (plan_until is null or plan_until>now())) then raise exception 'An active Business plan is required.';end if;
  keyval:='vv_'||replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  insert into voice_tools.delivery(project_id,owner_id,digest) values(pid,uid,sha256(convert_to(keyval,'UTF8')))
  on conflict(project_id) do update set digest=excluded.digest,expires_at=excluded.expires_at,owner_id=uid;
 elsif op<>'status' then raise exception 'Unknown action.';end if;
 select jsonb_build_object('key',keyval,'expires',expires_at,'used',last_used,'calls',case when period_start>now()-interval '1 day' then counter else 0 end) into result from voice_tools.delivery where project_id=pid and owner_id=uid;
 return coalesce(result,'{}');
end $$;
create function public.delivery_key(pid uuid,op text) returns jsonb language sql security invoker set search_path='' as $$select voice_tools.manage_delivery(pid,op)$$;
revoke all on function voice_tools.manage_delivery(uuid,text), public.delivery_key(uuid,text) from public,anon;
grant execute on function voice_tools.manage_delivery(uuid,text), public.delivery_key(uuid,text) to authenticated;

create function voice_tools.read_delivery(token text) returns jsonb language plpgsql security definer set search_path='' as $$
declare d voice_tools.delivery; result jsonb;
begin
 if token is null or token !~ '^vv_[a-f0-9]{64}$' then return null;end if;
 select * into d from voice_tools.delivery where digest=sha256(convert_to(token,'UTF8')) and expires_at>now() for update;
 if not found or not exists(select 1 from public.profiles where id=d.owner_id and not suspended and plan='business' and (plan_until is null or plan_until>now())) then return null;end if;
 if d.period_start<=now()-interval '1 day' then d.counter:=0;d.period_start:=now();end if;
 if d.counter>=1000 then return jsonb_build_object('limited',true);end if;
 select jsonb_build_object('title',p.title,'revision',p.revision,'updated_at',p.updated_at,'scenes',
 (select jsonb_agg(jsonb_build_object('title',s->>'title','script',s->>'script','language',s->>'language','pause',s->>'pause') order by i) from jsonb_array_elements(p.scenes) with ordinality as t(s,i))) into result from public.production_projects p where p.id=d.project_id and p.user_id=d.owner_id;
 if result is not null then update voice_tools.delivery set counter=d.counter+1,period_start=d.period_start,last_used=now() where project_id=d.project_id;end if;
 return result;
end $$;
create function public.read_voice_delivery(token text) returns jsonb language sql security invoker set search_path='' as $$select voice_tools.read_delivery(token)$$;
revoke all on function voice_tools.read_delivery(text),public.read_voice_delivery(text) from public,authenticated;
grant execute on function voice_tools.read_delivery(text),public.read_voice_delivery(text) to anon;
