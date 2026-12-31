-- Private, immutable offers and transaction-specific grants. Clients never receive a voice ID or a reference sample.
create table voice_tools.offers (
 id uuid primary key default gen_random_uuid(),
 listing uuid references voice_tools.listings on delete set null,
 voice uuid references public.voices on delete set null,
 seller uuid references public.profiles on delete set null,
 alias text not null, locale text not null, bio text not null,
 kind text not null check(kind in ('Personal','Advertising','Audiobook','Brand','Exclusive')),
 sector text not null check(sector in ('Education','Entertainment','Technology','Retail','Travel','Other')),
 channels text not null check(length(channels) between 3 and 200),
 restrictions text not null check(length(restrictions)<=400),
 days int not null check(days between 1 and 365),
 uses int not null check(uses between 1 and 1000),
 price int not null check(price=0 or price between 1000 and 5000000),
 language text not null check(length(language) between 2 and 60),
 preview bytea not null,
 preset text check(length(preset) between 3 and 500),
 clip bytea, source text check(source in ('recorded','synthetic')),
 enabled boolean not null default true, created timestamptz not null default now(),
 version text not null default 'voice-license-v1',
 check ((preset is null and clip is null and source is null) or
        (preset is not null and clip is not null and source is not null and kind <> 'Exclusive'))
);
create index on voice_tools.offers(seller);
create index on voice_tools.offers(listing);
create index on voice_tools.offers(voice);
create table voice_tools.grants (
 id uuid primary key default gen_random_uuid(), offer uuid not null references voice_tools.offers,
 buyer uuid references public.profiles on delete set null,
 client text not null check(length(client) between 2 and 90),
 project text not null check(length(project) between 3 and 160),
 scope text not null check(length(scope) between 8 and 500),
 script text not null check(length(script) between 3 and 500),
 state text not null check(state in ('requested','ready','paying','active','declined','withdrawn','revoked','review','refunded')),
 created timestamptz not null default now(), approved timestamptz, activated timestamptz, expires timestamptz,
 delivery bytea, source text check(source in ('recorded','synthetic')),
 downloads int not null default 0, last_download timestamptz,
 paid timestamptz, payout text unique, paid_out timestamptz,
 reason text, refund text unique
);
create index on voice_tools.grants(buyer,created);
create index on voice_tools.grants(offer,state);
create table voice_tools.collections (
 id uuid primary key default gen_random_uuid(), purchase uuid not null references voice_tools.grants,
 amount int not null check(amount>=1000), status text not null default 'pending' check(status in ('pending','failed','paid')),
 provider text unique, created timestamptz not null default now()
);
create unique index one_live_collection on voice_tools.collections(purchase) where status <> 'failed';
alter table voice_tools.offers enable row level security;
alter table voice_tools.grants enable row level security;
alter table voice_tools.collections enable row level security;
revoke all on voice_tools.offers,voice_tools.grants,voice_tools.collections from public,anon,authenticated;

-- Separate demo and finished MP3 only. Limit payloads before decoding.
create function voice_tools.sound_file(b text, lim int) returns bytea language plpgsql set search_path='' as $$
declare wav bytea;
begin
 if b is null or length(b)>lim*4/3+8 then raise exception 'Choose a shorter audio clip.';end if;
 wav:=decode(b,'base64');
 if length(wav) not between 2000 and lim or get_byte(wav,0)<>255 or get_byte(wav,1) not in (250,251) then
   raise exception 'Use the studio MP3 encoder and a shorter clip.';
 end if;
 return wav;
end $$;
revoke all on function voice_tools.sound_file(text,int) from public,anon,authenticated;

-- Serialise readiness for each voice. Exclusive periods reserve that voice across all its listings.
create function voice_tools.reserve_license(oid uuid) returns void language plpgsql set search_path='' as $$
declare item voice_tools.offers;
begin
 select * into item from voice_tools.offers where id=oid;
 perform 1 from public.voices v join public.profiles p on p.id=v.user_id
  where v.id=item.voice and v.user_id=item.seller and v.relationship='self' and v.status='ready' and not p.suspended for update of v;
 if not found or not item.enabled or item.listing is null then raise exception 'This voice is unavailable.';end if;
 if exists(select from voice_tools.grants g join voice_tools.offers o on o.id=g.offer where o.voice=item.voice
  and (item.kind='Exclusive' or o.kind='Exclusive')
  and (g.state='paying' or (g.state='ready' and g.approved>now()-interval '48 hours') or
        (g.state in ('active','review') and g.expires>now()))) then
   raise exception 'An exclusive licence or reservation conflicts with this order.';
 end if;
end $$;
revoke all on function voice_tools.reserve_license(uuid) from public,anon,authenticated;

create function voice_tools.license_action(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); k uuid:=(args->>'id')::uuid;
 o voice_tools.offers; g voice_tools.grants; l voice_tools.listings;
 v uuid; instant boolean; script_in text; audio bytea; ref text; result jsonb; order_id uuid;
begin
 if u is null or not exists(select from public.profiles where id=u and not suspended) then raise exception 'Sign in with an active account.';end if;
 if op='list' then
   select jsonb_build_object('offers',coalesce(jsonb_agg(jsonb_build_object(
      'id',a.id,'alias',a.alias,'locale',a.locale,'bio',a.bio,'kind',a.kind,'sector',a.sector,
      'channels',a.channels,'restrictions',a.restrictions,'days',a.days,'uses',a.uses,'price',a.price,
      'language',a.language,'preset',a.preset,'mine',a.seller=u,'enabled',a.enabled,'source',a.source,
      'listing',a.listing,'voice',case when a.seller=u then a.voice end,'version',a.version
   ) order by a.created desc),'[]')) into result
   from voice_tools.offers a left join public.voices w on w.id=a.voice left join public.profiles p on p.id=a.seller
   where (a.enabled and a.listing is not null and w.status='ready' and w.relationship='self' and not p.suspended)
      or a.seller=u or exists(select from voice_tools.grants x where x.offer=a.id and x.buyer=u);
   return result || jsonb_build_object('orders',(select coalesce(jsonb_agg(jsonb_build_object(
      'id',x.id,'offer',x.offer,'client',x.client,'project',x.project,'scope',x.scope,'script',x.script,'state',
      case when x.state='active' and x.expires<=now() then 'expired' when x.state='ready' and x.approved<=now()-interval '48 hours' then 'lapsed' else x.state end,
      'created',x.created,'approved',x.approved,'activated',x.activated,'expires',x.expires,'paid',x.paid,
      'downloads',x.downloads,'lastDownload',x.last_download,'source',coalesce(x.source,a.source),'reason',x.reason,
      'paidOut',x.paid_out,'payout',case when a.seller=u then x.payout end,'refund',x.refund,
      'ownerShare',a.price*7/10,'platformShare',a.price-a.price*7/10
   ) order by x.created desc),'[]') from voice_tools.grants x join voice_tools.offers a on x.offer=a.id where x.buyer=u or a.seller=u));
 elsif op='admin' then
   perform private.need_admin();
   return (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'alias',a.alias,'owner',s.email,'buyer',b.email,'amount',a.price,
     'ownerShare',a.price*7/10,'reference',c.provider,'paid',x.paid,'state',x.state,'reason',x.reason,'payout',x.payout,'refund',x.refund) order by x.created desc),'[]')
     from voice_tools.grants x join voice_tools.offers a on x.offer=a.id join voice_tools.collections c on c.purchase=x.id and c.status in ('pending','paid')
     left join auth.users s on s.id=a.seller left join auth.users b on b.id=x.buyer);
 elsif op='publish' then
   if args->>'consent' is distinct from 'voice-license-v1' then raise exception 'Confirm licensing permissions.';end if;
   perform 1 from public.profiles where id=u for update;
   select * into l from voice_tools.listings where id=k for update;
   if not found or not exists(select from public.voices where id=l.voice and user_id=u and status='ready' and relationship='self' and consent_method='spoken') then
     raise exception 'Choose your own listed voice with recorded consent.';end if;
   if (select count(*) from voice_tools.offers where seller=u)>=50 then raise exception 'You have reached 50 offers. Contact us for more.';end if;
   script_in:=nullif(trim(args->>'preset'),'');
   if script_in is not null then audio:=voice_tools.sound_file(args->>'clip',960000);end if;
   insert into voice_tools.offers(listing,voice,seller,alias,locale,bio,kind,sector,channels,restrictions,days,uses,price,language,preview,preset,clip,source)
    values(k,l.voice,u,l.alias,l.locale,l.bio,args->>'kind',args->>'sector',trim(args->>'channels'),coalesce(trim(args->>'restrictions'),''),(args->>'days')::int,(args->>'uses')::int,(args->>'price')::int,trim(args->>'language'),voice_tools.sound_file(args->>'preview',135000),script_in,audio,case when script_in is not null then args->>'source' end) returning id into order_id;
   return jsonb_build_object('id',order_id);
 elsif op in ('pause','resume','preview','request') then
   select * into o from voice_tools.offers where id=k for update;
   if not found then raise exception 'Offer unavailable.';end if;
   if op='pause' and o.seller=u then
     update voice_tools.offers set enabled=false where id=k;
     update voice_tools.grants set state='withdrawn',delivery=null,reason='Offer paused' where offer=k and state in ('requested','ready');
     return '{}';
   end if;
   if o.listing is null or not exists(select from public.voices w join public.profiles p on p.id=w.user_id where w.id=o.voice and w.user_id=o.seller and w.relationship='self' and w.status='ready' and not p.suspended) then raise exception 'This voice is no longer available.';end if;
   if op='resume' and o.seller=u then update voice_tools.offers set enabled=true where id=k;return '{}';end if;
   if op='preview' and (o.enabled or o.seller=u) then return jsonb_build_object('audio',encode(o.preview,'base64'));end if;
   if op<>'request' or not o.enabled or o.seller=u or args->>'accept' is distinct from o.version then raise exception 'This offer cannot be requested.';end if;
   perform 1 from public.profiles where id=u for update;
   if (select count(*) from voice_tools.grants where buyer=u and created>now()-interval '24 hours')>=20 then raise exception 'Daily request limit reached.';end if;
   if exists(select from voice_tools.grants where buyer=u and offer=k and state in ('requested','paying','ready') and (state<>'ready' or approved>now()-interval '48 hours')) then raise exception 'You already have a request open for this offer.';end if;
   instant:=o.preset is not null;
   if instant then perform voice_tools.reserve_license(k);end if;
   insert into voice_tools.grants(offer,buyer,client,project,scope,script,state,approved)
   values(k,u,trim(args->>'client'),trim(args->>'project'),trim(args->>'scope'),coalesce(o.preset,trim(args->>'script')),case when instant then 'ready' else 'requested' end,case when instant then now() end) returning id into order_id;
   if instant and o.price=0 then update voice_tools.grants set state='active',activated=now(),expires=now()+make_interval(days=>o.days) where id=order_id;end if;
   return jsonb_build_object('id',order_id);
 end if;
 -- Lock the offer before its order, in the same order as pause and checkout.
 select offer into v from voice_tools.grants where id=k;
 select * into o from voice_tools.offers where id=v for update;
 select * into g from voice_tools.grants where id=k for update;
 if not found then raise exception 'Order unavailable.';end if;
 if op in ('payout','refund') then
   perform private.need_admin();
   ref:=trim(args->>'reference');
   if ref is null or length(ref) not between 6 and 100 or g.paid is null or u in (g.buyer,o.seller) then raise exception 'Enter an independent, verified settlement reference.';end if;
   if op='payout' and g.state='active' and g.payout is null then
     update voice_tools.grants set payout=ref,paid_out=now() where id=k;
   elsif op='refund' and g.state='review' and g.refund is null then
     update voice_tools.grants set refund=ref,state='refunded' where id=k;
   else raise exception 'This settlement is not available.';end if;
   insert into private.admin_log(admin_id,target,action) values(u,case when op='refund' then g.buyer else o.seller end,op||' recorded for licence '||k);
 elsif op='approve' and o.seller=u and g.state='requested' and args->>'consent'=o.version and g.buyer is not null then
   if (select count(*) from voice_tools.grants x join voice_tools.offers a on x.offer=a.id where a.seller=u and x.approved>now()-interval '24 hours' and x.delivery is not null)>=30 then raise exception 'Daily custom delivery limit reached.';end if;
   perform voice_tools.reserve_license(o.id);
   update voice_tools.grants set state=case when o.price=0 then 'active' else 'ready' end, approved=now(),
     activated=case when o.price=0 then now() end, expires=case when o.price=0 then now()+make_interval(days=>o.days) end,
     delivery=voice_tools.sound_file(args->>'clip',960000),source=args->>'source' where id=k and args->>'source' in ('recorded','synthetic');
   if not found then raise exception 'Identify how the audio was made.';end if;
 elsif (op='decline' and o.seller=u and g.state in ('requested','ready')) or (op='withdraw' and g.buyer=u and g.state in ('requested','ready')) then
   update voice_tools.grants set state=case when op='decline' then 'declined' else 'withdrawn' end, delivery=null where id=k;
 elsif (op='revoke' and o.seller=u or op='dispute' and g.buyer=u) and g.state='active' and g.expires>now() then
   if coalesce(length(trim(args->>'reason')),0) not between 5 and 300 then raise exception 'Tell us why you are suspending access.';end if;
   update voice_tools.grants set state=case when paid is null then 'revoked' else 'review' end,reason=trim(args->>'reason') where id=k;
 elsif op='download' and g.buyer=u and g.state='active' and g.expires>now() then
   update voice_tools.grants set downloads=downloads+1,last_download=now() where id=k;
   return jsonb_build_object('audio',encode(coalesce(g.delivery,o.clip),'base64'));
 else raise exception 'This action is no longer available.';end if;
 return '{}';
exception when unique_violation then raise exception 'That reference has already been used.';
when check_violation or not_null_violation or invalid_text_representation then raise exception 'Check your entries and audio length.';
end $$;

create function public.voice_license(op text,args jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select voice_tools.license_action(op,args)$$;
revoke all on function voice_tools.license_action(text,jsonb), public.voice_license(text,jsonb) from public,anon;
grant execute on function voice_tools.license_action(text,jsonb), public.voice_license(text,jsonb) to authenticated;

-- Payment intents can only be created and reconciled by the authenticated Edge service.
create function public.license_payment(action text,actor uuid,purchase_id uuid,transaction_id uuid default null,receipt text default null,amount_ugx int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o voice_tools.offers; g voice_tools.grants; c voice_tools.collections;
begin
 if actor is null or not exists(select from public.profiles where id=actor and not suspended) then raise exception 'Sign in with an active account.';end if;
 select a.* into o from voice_tools.offers a join voice_tools.grants x on x.offer=a.id where x.id=purchase_id for update of a;
 select * into g from voice_tools.grants where id=purchase_id for update;
 if not found or (g.buyer is distinct from actor and not exists(select from private.admins where user_id=actor)) then raise exception 'Order unavailable.';end if;
 if action='open' then
   if g.buyer is distinct from actor or g.state<>'ready' or g.approved<=now()-interval '48 hours' or o.price=0 or not o.enabled
    or o.listing is null or not exists(select from public.voices v join public.profiles p on v.user_id=p.id where v.id=o.voice and v.status='ready' and not p.suspended)
    then raise exception 'This checkout is no longer available. Refresh your orders.';end if;
   if (select count(*) from voice_tools.collections where purchase=g.id and created>now()-interval '1 hour')>=4 then raise exception 'Please wait before another payment attempt.';end if;
   insert into voice_tools.collections(purchase,amount) values(g.id,o.price) returning * into c;
   update voice_tools.grants set state='paying' where id=g.id;
 else
   select * into c from voice_tools.collections where purchase=g.id order by created desc, (status<>'failed') desc limit 1 for update;
   if not found then raise exception 'No payment to verify.';end if;
   if action in ('settle','fail') and c.status='pending' then
     if g.state<>'paying' or c.id is distinct from transaction_id then raise exception 'Payment changed. Refresh and retry.'; end if;
     if action='settle' then
       if receipt is null or length(receipt)<1 or amount_ugx is distinct from c.amount then raise exception 'Unverified amount.';end if;
       update voice_tools.collections set status='paid',provider=receipt where id=c.id returning * into c;
       update voice_tools.grants set state='active',activated=now(),paid=now(),expires=now()+make_interval(days=>o.days) where id=g.id;
     else
       update voice_tools.collections set status='failed' where id=c.id returning * into c;
       update voice_tools.grants set state=case when o.enabled and o.listing is not null then 'ready' else 'withdrawn' end where id=g.id;
     end if;
   end if;
 end if;
 return jsonb_build_object('id',c.id,'amount',c.amount,'status',c.status);
end $$;
revoke all on function public.license_payment(text,uuid,uuid,uuid,text,int) from public,anon,authenticated;
grant execute on function public.license_payment(text,uuid,uuid,uuid,text,int) to service_role;

-- Unlisting or deleting stops new orders. Separate purchased deliveries remain valid for their contracted term.
create function voice_tools.stop_sales() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update voice_tools.offers set enabled=false,preview=''::bytea where
 (tg_table_name='listings' and listing=old.id) or (tg_table_name='voices' and voice=old.id);
 update voice_tools.grants set state='withdrawn',delivery=null,reason='Voice removed'
 where state in ('requested','ready') and offer in(select id from voice_tools.offers where
 (tg_table_name='listings' and listing=old.id) or (tg_table_name='voices' and voice=old.id));
 return old;
end $$;
revoke all on function voice_tools.stop_sales() from public,anon,authenticated;
create trigger license_unlist before delete on voice_tools.listings for each row execute function voice_tools.stop_sales();
create trigger license_voice_removed after update of status on public.voices for each row when(new.status='deleted') execute function voice_tools.stop_sales();
