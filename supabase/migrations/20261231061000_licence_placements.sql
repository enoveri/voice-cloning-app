create table voice_tools.placements(
 id uuid primary key default gen_random_uuid(), purchase uuid not null references voice_tools.grants,
 label text not null check(length(label) between 3 and 160), created timestamptz not null default now(),
 unique(purchase,label)
);
alter table voice_tools.placements enable row level security;
revoke all on voice_tools.placements from public,anon,authenticated;
create function voice_tools.license_workspace(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); g voice_tools.grants; r jsonb; n int;
begin
 if u is null or not exists(select from public.profiles where id=u and not suspended) then raise exception 'Sign in with an active account.';end if;
 if op='place' then
  select * into g from voice_tools.grants where id=(args->>'id')::uuid and buyer=u and state='active' and expires>now() for update;
  if not found then raise exception 'An active licence is required.';end if;
  select uses into n from voice_tools.offers where id=g.offer;
  if (select count(*) from voice_tools.placements where purchase=g.id)>=n then raise exception 'All placements have been used.';end if;
  if coalesce(length(trim(args->>'label')),0) not between 3 and 160 then raise exception 'Name this publication or ad.'; end if;
  insert into voice_tools.placements(purchase,label) values(g.id,trim(args->>'label'));
  return '{}';
 end if;
 r:=voice_tools.license_action(op,args);
 if op='list' then
   return r||jsonb_build_object('sources',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'voice',w.id,'alias',l.alias,'locale',l.locale)),'[]')
   from voice_tools.listings l join public.voices w on w.id=l.voice where w.user_id=u and w.status='ready' and w.relationship='self' and w.consent_method='spoken'),
   'placements',(select coalesce(jsonb_agg(jsonb_build_object('order',x.id,'label',p.label,'at',p.created) order by p.created desc),'[]')
    from voice_tools.placements p join voice_tools.grants x on x.id=p.purchase join voice_tools.offers a on x.offer=a.id where x.buyer=u or a.seller=u));
 end if;
 return r;
exception when unique_violation then raise exception 'This placement is already registered.';
end $$;
revoke all on function voice_tools.license_workspace(text,jsonb) from public,anon;
grant execute on function voice_tools.license_workspace(text,jsonb) to authenticated;
create or replace function public.voice_license(op text,args jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select voice_tools.license_workspace(op,args)$$;
revoke all on function voice_tools.license_action(text,jsonb) from authenticated;
