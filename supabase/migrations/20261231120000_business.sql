-- Workspaces are single-account. Quotes, supplier grants and authorisations are snapshots.
create table voice_tools.agencies(
 id uuid primary key default gen_random_uuid(), owner uuid unique not null references public.profiles on delete cascade,
 company text not null check(length(company) between 2 and 80), intro text not null check(length(intro) between 5 and 220),
 color text not null check(color ~ '^#[0-9a-fA-F]{6}$'), live boolean not null default false
);
create table voice_tools.inquiries(
 id uuid primary key default gen_random_uuid(), agency uuid not null references voice_tools.agencies on delete cascade,
 client text not null check(length(client) between 2 and 90), email text not null check(email ~ '^[^ @[:space:]]+@[^ @[:space:]]+[.][^ @[:space:]]+$' and length(email)<=160),
 scope text not null check(length(scope) between 15 and 1600), created timestamptz not null default now()
);
create index on voice_tools.inquiries(agency,created);
create table voice_tools.corpora(
 id uuid primary key default gen_random_uuid(), seller uuid references public.profiles on delete set null,
 voice uuid references public.voices on delete set null,
 title text not null check(length(title) between 3 and 90), language text not null check(length(language) between 2 and 55),
 details text not null check(length(details) between 12 and 600), minutes int not null check(minutes between 1 and 600),
 training boolean not null, price int not null check(price between 1 and 100000), live boolean not null default true,
 created timestamptz not null default now()
);
create index on voice_tools.corpora(seller);
create table voice_tools.deals(
 id uuid primary key default gen_random_uuid(), buyer uuid references public.profiles on delete set null,
 company text not null, service text not null check(service in ('Brand voice','Production','Agency partnership','API integration','Custom collection','Speech dataset')),
 purpose text not null check(purpose in ('Evaluation','ASR training','Services')),
 corpus uuid references voice_tools.corpora, supplier uuid references public.profiles on delete set null,
 supplier_usd int, authorised timestamptz, terms_version text not null default 'business-v1',
 title text not null check(length(title) between 3 and 100), scope text not null check(length(scope) between 15 and 1600),
 created timestamptz not null default now(), state text not null check(state in ('consent','requested','quoted','ordered','paid','delivered','closed','suspended')),
 terms text check(length(terms) between 15 and 1600), usd integer check(usd between 1 and 10000000),
 quoted timestamptz, po text check(length(po) between 2 and 100), signer text check(length(signer) between 2 and 100),
 accepted timestamptz, receipt text unique check(length(receipt) between 5 and 100), paid timestamptz,
 delivered timestamptz, payout text unique check(length(payout) between 5 and 100), suspended timestamptz,
 check ((corpus is null and purpose='Services' and service<>'Speech dataset') or (corpus is not null and purpose<>'Services' and service='Speech dataset'))
);
create index on voice_tools.deals(buyer,created);
create index on voice_tools.deals(supplier);
create table voice_tools.access_keys(
 id uuid primary key default gen_random_uuid(), owner uuid not null references public.profiles on delete cascade,
 purchase uuid references voice_tools.grants, label text not null check(length(label) between 2 and 70),
 digest bytea not null unique, expires timestamptz not null default now()+interval '30 days',
 period date not null default current_date, calls int not null default 0, total bigint not null default 0, last_used timestamptz
);
create index on voice_tools.access_keys(owner);
create table voice_tools.jobs(
 id uuid primary key default gen_random_uuid(), credential uuid not null references voice_tools.access_keys on delete cascade,
 script text not null check(length(script) between 2 and 350), created timestamptz not null default now(),
 result bytea, narrator text check(length(narrator) between 1 and 100), finished timestamptz
);
create index on voice_tools.jobs(credential,created);
alter table voice_tools.agencies enable row level security;
alter table voice_tools.inquiries enable row level security;
alter table voice_tools.corpora enable row level security;
alter table voice_tools.deals enable row level security;
alter table voice_tools.access_keys enable row level security;
alter table voice_tools.jobs enable row level security;
revoke all on voice_tools.agencies,voice_tools.inquiries,voice_tools.corpora,voice_tools.deals,voice_tools.access_keys,voice_tools.jobs from public,anon,authenticated;

create function voice_tools.business(op text,a jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); k uuid:=(a->>'id')::uuid; admin boolean; org voice_tools.agencies;
 ds voice_tools.corpora; d voice_tools.deals; keyval text; outid uuid; price int;
begin
 perform 1 from public.profiles where id=u and not suspended for update;
 if not found then raise exception 'Sign in with an active account.';end if;
 admin:=exists(select from private.admins where user_id=u);
 select * into org from voice_tools.agencies where owner=u;
 if op='list' then
  return jsonb_build_object(
    'org',case when org.id is not null then to_jsonb(org)-'owner' end,
    'leads',coalesce((select jsonb_agg(to_jsonb(i) order by created desc) from voice_tools.inquiries i where i.agency=org.id),'[]'),
    'catalog',coalesce((select jsonb_agg((to_jsonb(c)-'voice'-'seller')||jsonb_build_object('mine',coalesce(c.seller=u,false)) order by c.created desc)
     from voice_tools.corpora c where c.seller=u or exists(select from voice_tools.deals x where x.corpus=c.id and (x.buyer=u or admin))
     or (c.live and exists(select from public.voices v join public.profiles p on p.id=v.user_id where v.id=c.voice and v.user_id=c.seller and v.status='ready' and not p.suspended))),'[]'),
    'deals',coalesce((select jsonb_agg((to_jsonb(x)-'buyer'-'supplier'-'receipt'-'payout'-'supplier_usd'-'po'-'signer')||
      jsonb_build_object('mine',coalesce(x.buyer=u,false),'providing',coalesce(x.supplier=u,false),
      'po',case when admin or x.buyer=u then x.po end,'signer',case when admin or x.buyer=u then x.signer end,
      'supplier_usd',case when admin or x.supplier=u then x.supplier_usd end,
      'payout',case when admin or x.supplier=u then x.payout end,'receipt',case when admin or x.buyer=u then x.receipt end,
      'buyer_email',case when admin then b.email end,'seller_email',case when admin then s.email end,
      'uploaded',exists(select from storage.objects f where f.bucket_id='business-delivery' and f.name=x.id::text||'.zip'))
      order by x.created desc) from voice_tools.deals x left join auth.users b on b.id=x.buyer left join auth.users s on s.id=x.supplier
      where admin or x.buyer=u or x.supplier=u),'[]'),
    'keys',coalesce((select jsonb_agg((to_jsonb(t)-'digest'-'owner')||jsonb_build_object('today',case when period=current_date then calls else 0 end) order by expires desc)
      from voice_tools.access_keys t where t.owner=u),'[]'),
    'jobs',coalesce((select jsonb_agg(jsonb_build_object('id',j.id,'script',j.script,'label',t.label,'created',j.created,'finished',j.finished,'narrator',j.narrator) order by j.created)
      from voice_tools.jobs j join voice_tools.access_keys t on t.id=j.credential where t.owner=u and t.expires>now()),'[]'),
    'brands',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'project',g.project,'client',g.client,'alias',o.alias,'language',o.language,'expires',g.expires,
      'kind',o.kind,'channels',o.channels,'restrictions',o.restrictions,'script',g.script,'uses',o.uses,'downloads',g.downloads,
      'registered',(select count(*) from voice_tools.placements p where p.purchase=g.id)))
      from voice_tools.grants g join voice_tools.offers o on g.offer=o.id where g.buyer=u and g.state='active' and g.expires>now() and o.kind<>'Personal'),'[]'));
 elsif op='profile' then
  insert into voice_tools.agencies(owner,company,intro,color,live) values(u,trim(a->>'company'),trim(a->>'intro'),a->>'color',coalesce((a->>'live')::boolean,false))
  on conflict(owner) do update set company=excluded.company,intro=excluded.intro,color=excluded.color,live=excluded.live;
 elsif op='forget' then
  delete from voice_tools.inquiries where id=k and agency=org.id;
 elsif op='key' then
  if org.id is null then raise exception 'Save a business profile first.';end if;
  if k is not null and not exists(select from voice_tools.grants g join voice_tools.offers o on g.offer=o.id where g.id=k and g.buyer=u and g.state='active' and g.expires>now() and o.kind<>'Personal' and exists(select from voice_tools.placements where purchase=k)) then raise exception 'Register a placement on an active commercial licence first.';end if;
  delete from voice_tools.access_keys where owner=u and expires<=now();
  if (select count(*) from voice_tools.access_keys where owner=u)>=8 then raise exception 'Revoke an existing key before adding another.';end if;
  keyval:='vb_'||replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  insert into voice_tools.access_keys(owner,digest,purchase,label) values(u,sha256(convert_to(keyval,'UTF8')),k,trim(a->>'label'));
  return jsonb_build_object('token',keyval);
 elsif op='revoke' then delete from voice_tools.access_keys where id=k and owner=u;
 elsif op in ('finish','remove') then
  perform 1 from voice_tools.jobs j join voice_tools.access_keys t on j.credential=t.id where j.id=k and t.owner=u and t.expires>now() for update;
  if not found then raise exception 'Job unavailable.';end if;
  if op='remove' then delete from voice_tools.jobs where id=k;
  else
    update voice_tools.jobs set result=voice_tools.sound_file(a->>'audio',960000),finished=now(),narrator=trim(a->>'narrator') where id=k and finished is null and a->>'narrator' is not null;
    if not found then raise exception 'This job has already finished or needs a narrator.';end if;
  end if;
 elsif op='offer' then
  if a->>'consent' is distinct from 'data-v1' or not exists(select from public.voices where id=k and user_id=u and relationship='self' and consent_method='spoken' and status='ready') then raise exception 'Choose your own voice with spoken consent and accept the dataset terms.';end if;
  if (select count(*) from voice_tools.corpora where seller=u)>=20 then raise exception 'Contact us for more dataset slots.';end if;
  insert into voice_tools.corpora(seller,voice,title,language,details,minutes,training,price)
  values(u,k,trim(a->>'title'),trim(a->>'language'),trim(a->>'details'),(a->>'minutes')::int,coalesce((a->>'training')::boolean,false),(a->>'price')::int);
 elsif op='retire' then
  update voice_tools.corpora set live=false where id=k and seller=u;
  update voice_tools.deals set state='closed' where corpus=k and supplier=u and state in ('consent','requested','quoted');
 elsif op='request' then
  if org.id is null then raise exception 'Save your company profile first.';end if;
  if (select count(*) from voice_tools.deals where buyer=u and created>now()-interval '24 hours')>=12 then raise exception 'Daily request limit reached.';end if;
  if k is not null then
   select * into ds from voice_tools.corpora where id=k and live and seller<>u for update;
   if not found or (a->>'purpose'='ASR training' and not ds.training)
     or not exists(select from public.voices v join public.profiles p on p.id=v.user_id where v.id=ds.voice and v.status='ready' and v.user_id=ds.seller and not p.suspended)
     then raise exception 'This dataset or purpose is unavailable.';end if;
  end if;
  insert into voice_tools.deals(buyer,company,service,purpose,corpus,supplier,supplier_usd,title,scope,state)
   values(u,org.company,a->>'service',a->>'purpose',k,ds.seller,ds.price,trim(a->>'title'),trim(a->>'scope'),case when k is null then 'requested' else 'consent' end) returning id into outid;
  return jsonb_build_object('id',outid);
 else
  select * into d from voice_tools.deals where id=k for update;
  if not found then raise exception 'Order unavailable.';end if;
  if op='authorise' and d.supplier=u and d.state='consent' and a->>'consent'='data-v1' and d.buyer is not null and exists(select from voice_tools.corpora c join public.voices v on c.voice=v.id where c.id=d.corpus and c.live and v.status='ready' and v.user_id=u) then
   update voice_tools.deals set state='requested',authorised=now() where id=k;
  elsif op='close' and (admin or d.buyer=u or d.supplier=u) and d.state in ('consent','requested','quoted') then
   update voice_tools.deals set state='closed' where id=k;
  elsif op='accept' and d.buyer=u and d.state='quoted' and d.quoted>now()-interval '14 days' and a->>'version'='business-v1' and (a->>'usd')::int=d.usd then
   update voice_tools.deals set state='ordered',po=trim(coalesce(a->>'po','')),signer=trim(coalesce(a->>'signer','')),accepted=now() where id=k;
  elsif op='suspend' and d.corpus is not null and (admin or d.supplier=u or d.buyer=u) and d.state in ('ordered','paid','delivered') then
   update voice_tools.deals set state='suspended',suspended=now() where id=k;
  else
   perform private.need_admin();
   if d.buyer=u or d.supplier=u then raise exception 'An independent administrator is required.';end if;
   if op='quote' and d.state='requested' and d.buyer is not null and (d.corpus is null or (d.authorised is not null and d.supplier is not null)) then
    price:=(a->>'usd')::int;
    if price is null or price<coalesce(d.supplier_usd,1) then raise exception 'Quote must cover the supplier fee.';end if;
    update voice_tools.deals set state='quoted',quoted=now(),usd=price,terms=trim(coalesce(a->>'terms','')) where id=k;
   elsif op='paid' and d.state='ordered' then
    update voice_tools.deals set state='paid',paid=now(),receipt=trim(coalesce(a->>'receipt','')) where id=k;
   elsif op='deliver' and d.state='paid' and exists(select from storage.objects f where f.bucket_id='business-delivery' and f.name=k::text||'.zip') then
    update voice_tools.deals set state='delivered',delivered=now() where id=k;
   elsif op='payout' and d.state='delivered' and d.corpus is not null and d.payout is null then
    update voice_tools.deals set payout=trim(coalesce(a->>'payout','')) where id=k;
   else raise exception 'This order cannot be changed.';end if;
   insert into private.admin_log(admin_id,target,action) values(u,d.buyer,'business '||op||' '||k);
  end if;
 end if;
 return '{}';
exception when unique_violation then raise exception 'That reference is already in use.';
when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'Check the form fields and lengths.';
end $$;
create function public.voice_business(op text,a jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select voice_tools.business(op,a)$$;
revoke all on function voice_tools.business(text,jsonb), public.voice_business(text,jsonb) from public,anon;
grant execute on function voice_tools.business(text,jsonb), public.voice_business(text,jsonb) to authenticated;

-- A public portal exposes the published identity only. Replies are private to its owner.
create function voice_tools.portal(portal_id uuid, submission jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare org voice_tools.agencies;
begin
 select a.* into org from voice_tools.agencies a join public.profiles p on a.owner=p.id where a.id=portal_id and a.live and not p.suspended for update of a;
 if not found then return null;end if;
 if submission is null then return jsonb_build_object('company',org.company,'color',org.color,'intro',org.intro);end if;
 if length(submission::text)>12000 or submission->>'consent' is distinct from 'contact' or (select count(*) from voice_tools.inquiries where agency=org.id and created>now()-interval '1 day')>=50 then raise exception 'Intake unavailable. Try later.';end if;
 insert into voice_tools.inquiries(agency,client,email,scope) values(org.id,trim(submission->>'client'),trim(submission->>'email'),trim(submission->>'scope'));
 return '{"accepted":true}';
end $$;
create function public.business_portal(portal_id uuid,submission jsonb default null) returns jsonb language sql security invoker set search_path='' as $$select voice_tools.portal(portal_id,submission)$$;

-- Each token controls either one licensed file or a dedicated job queue.
create function voice_tools.voice_api(token text, act text, payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare t voice_tools.access_keys; audio bytea; job voice_tools.jobs; result jsonb;
begin
 if token is null or token !~ '^vb_[a-f0-9]{64}$' then return null;end if;
 select x.* into t from voice_tools.access_keys x join public.profiles p on p.id=x.owner where x.digest=sha256(convert_to(token,'UTF8')) and x.expires>now() and not p.suspended for update of x;
 if not found then return null;end if;
 if t.period<>current_date then t.calls:=0;end if;
 if t.calls>=1000 then return '{"error":"limit"}';end if;
 update voice_tools.access_keys set period=current_date,calls=t.calls+1,total=total+1,last_used=now() where id=t.id;
 if t.purchase is not null then
   if act is distinct from 'fetch' then return '{"error":"scope"}';end if;
   select coalesce(g.delivery,o.clip) into audio from voice_tools.grants g join voice_tools.offers o on o.id=g.offer
   where g.id=t.purchase and g.buyer=t.owner and g.state='active' and g.expires>now() and o.kind<>'Personal' and exists(select from voice_tools.placements where purchase=g.id) for update of g;
   if not found or audio is null then return '{"error":"scope"}';end if;
   update voice_tools.grants set downloads=downloads+1,last_download=now() where id=t.purchase;
   return jsonb_build_object('audio',encode(audio,'base64'));
 elsif act='submit' then
   if coalesce(length(trim(payload->>'script')),0) not between 2 and 350 then return '{"error":"script"}';end if;
   if (select count(*) from voice_tools.jobs where credential=t.id)>=25 then return '{"error":"full"}';end if;
   insert into voice_tools.jobs(credential,script) values(t.id,trim(payload->>'script')) returning * into job;
   return jsonb_build_object('id',job.id,'status','queued');
 elsif act='job' then
   select * into job from voice_tools.jobs where credential=t.id and id::text=payload->>'id';
   if not found then return '{"error":"missing"}';end if;
   if job.finished is null then return jsonb_build_object('id',job.id,'status','queued');end if;
   return jsonb_build_object('audio',encode(job.result,'base64'));
 end if;
 return '{"error":"scope"}';
end $$;
create function public.business_api(token text,act text,payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select voice_tools.voice_api(token,act,payload)$$;
revoke all on function voice_tools.portal(uuid,jsonb),public.business_portal(uuid,jsonb),voice_tools.voice_api(text,text,jsonb),public.business_api(text,text,jsonb) from public,anon,authenticated;
grant execute on function voice_tools.portal(uuid,jsonb),public.business_portal(uuid,jsonb) to anon,authenticated;
grant execute on function voice_tools.voice_api(text,text,jsonb),public.business_api(text,text,jsonb) to anon;
grant usage on schema voice_tools to anon;

-- Immutable, single-object handoff. Never expose raw voice storage through this policy.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('business-delivery','business-delivery',false,41943040,array['application/zip']);
create function voice_tools.delivery_allowed(path text, writing boolean) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from voice_tools.deals d join public.profiles p on p.id=auth.uid() and not p.suspended
 where d.id::text||'.zip'=path and (
  (writing and d.state='paid' and (d.supplier=p.id or (d.corpus is null and d.buyer<>p.id and exists(select from private.admins where user_id=p.id))))
  or (not writing and (d.state in ('paid','delivered') and exists(select from private.admins where user_id=p.id) and p.id<>d.buyer or
      (d.state='delivered' and d.buyer=p.id and (d.corpus is null or d.delivered>now()-interval '90 days'))))))
$$;
revoke all on function voice_tools.delivery_allowed(text,boolean) from public,anon;
grant execute on function voice_tools.delivery_allowed(text,boolean) to authenticated;
create policy business_upload on storage.objects for insert to authenticated with check(bucket_id='business-delivery' and voice_tools.delivery_allowed(name,true));
create policy business_read on storage.objects for select to authenticated using(bucket_id='business-delivery' and voice_tools.delivery_allowed(name,false));
