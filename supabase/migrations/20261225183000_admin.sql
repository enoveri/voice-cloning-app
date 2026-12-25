-- Admin panel. Who is an admin is kept out of reach of the API, and every function checks it again.
-- To add an admin, run in the SQL editor:
--   insert into private.admins(user_id) select id from auth.users where email = '...' and email_confirmed_at is not null;
create table private.admins (user_id uuid primary key references auth.users(id) on delete cascade, added_at timestamptz not null default now());
create table private.admin_log (
  id bigint generated always as identity primary key, admin_id uuid references auth.users(id) on delete set null,
  target uuid references auth.users(id) on delete set null, action text not null, created_at timestamptz not null default now()
);
create index on private.admin_log (target);
create index on private.admin_log (admin_id);
alter table private.admins enable row level security;
alter table private.admin_log enable row level security;
revoke all on private.admins, private.admin_log from public, anon, authenticated;

create function private.need_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.admins where user_id = auth.uid()) then
    raise exception 'This page is for admins.' using errcode = 'P0001';
  end if;
end $$;
revoke all on function private.need_admin() from public, anon, authenticated;

create function public.am_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = auth.uid());
$$;

create function public.admin_overview() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select json_build_object(
    'people', (select count(*) from public.profiles),
    'people_week', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'active', (select count(distinct user_id) from public.voiceovers where created_at > now() - interval '30 days'),
    'paying', (select count(*) from public.profiles pr where plan <> 'free' and plan_until > now() and exists (select 1 from public.payments x where x.user_id = pr.id and x.status = 'paid')),
    'money_month', (select coalesce(sum(amount_ugx), 0) from public.payments where status = 'paid' and settled_at >= date_trunc('month', now() at time zone 'Africa/Kampala') at time zone 'Africa/Kampala'),
    'money_all', (select coalesce(sum(amount_ugx), 0) from public.payments where status = 'paid'),
    'waiting', (select count(*) from public.payments where status = 'pending'),
    'voices', (select count(*) from public.voices where status = 'ready'),
    'bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'audio'),
    'interest', (select coalesce(json_object_agg(plan, n), '{}') from (select plan, count(*) n from public.plan_interest group by plan) i),
    'days', (select json_agg(json_build_object('day', d::date,
        'made', (select count(*) from public.voiceovers o where o.created_at >= d at time zone 'Africa/Kampala' and o.created_at < (d + interval '1 day') at time zone 'Africa/Kampala' and o.status in ('done', 'deleted')),
        'lost', (select count(*) from public.voiceovers o where o.created_at >= d at time zone 'Africa/Kampala' and o.created_at < (d + interval '1 day') at time zone 'Africa/Kampala' and (o.status = 'failed' or (o.status = 'started' and o.created_at < now() - interval '1 hour')))) order by d)
      from generate_series(date_trunc('day', now() at time zone 'Africa/Kampala') - interval '13 days', date_trunc('day', now() at time zone 'Africa/Kampala'), interval '1 day') d)
  ));
end $$;

create function public.admin_people(p_search text default '', p_show text default 'all', p_from int default 0) returns json language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_search, '')));
begin
  perform private.need_admin();
  return (
    with found as (
      select pr.id, u.email, pr.suspended, pr.created_at, u.last_sign_in_at seen,
        case when pr.plan <> 'free' and (pr.plan_until is null or pr.plan_until > now()) then pr.plan else 'free' end plan, pr.plan_until
      from public.profiles pr join auth.users u on u.id = pr.id
      where q = '' or strpos(lower(u.email), q) > 0
    ), shown as (
      select * from found where p_show = 'all' or (p_show = 'upgraded' and plan <> 'free') or (p_show = 'paused' and suspended)
    )
    select json_build_object('total', (select count(*) from shown), 'rows', coalesce((select json_agg(s) from (
      select x.*, (select count(*) from public.voices v where v.user_id = x.id and v.status = 'ready') voices,
        (select count(*) from public.voiceovers o where o.user_id = x.id and o.status in ('done', 'deleted')) made
      from shown x order by x.created_at desc, x.id limit 50 offset greatest(p_from, 0)) s), '[]'::json))
  );
end $$;

-- Scripts and recordings are left out on purpose. An admin sees that a voice exists and how consent was given, not what it says.
create function public.admin_person(p_id uuid) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select json_build_object('id', pr.id, 'email', u.email, 'suspended', pr.suspended, 'created_at', pr.created_at, 'seen', u.last_sign_in_at,
    'admin', exists (select 1 from private.admins a where a.user_id = pr.id),
    'plan', case when pr.plan <> 'free' and (pr.plan_until is null or pr.plan_until > now()) then pr.plan else 'free' end, 'plan_until', pr.plan_until,
    'chars', (select coalesce(sum(chars), 0) from private.counted c where c.user_id = pr.id and c.created_at >= date_trunc('month', now())),
    'made', (select count(*) from public.voiceovers o where o.user_id = pr.id and o.status in ('done', 'deleted')),
    'lost', (select count(*) from public.voiceovers o where o.user_id = pr.id and (o.status = 'failed' or (o.status = 'started' and o.created_at < now() - interval '1 hour'))),
    'voices', (select coalesce(json_agg(json_build_object('id', id, 'title', title, 'speaker', name, 'relationship', relationship, 'method', consent_method, 'version', consent_version, 'at', consented_at) order by created_at desc), '[]') from public.voices v where v.user_id = pr.id and v.status = 'ready'),
    'payments', (select coalesce(json_agg(json_build_object('id', id, 'plan', plan, 'amount_ugx', amount_ugx, 'status', status, 'reason', reason, 'at', created_at) order by created_at desc), '[]') from (select * from public.payments x where x.user_id = pr.id order by created_at desc limit 20) y)
  ) from public.profiles pr join auth.users u on u.id = pr.id where pr.id = p_id);
end $$;

create function public.admin_payments(p_show text default 'all', p_from int default 0) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return json_build_object('total', (select count(*) from public.payments where p_show = 'all' or status = p_show),
    'rows', coalesce((select json_agg(s) from (
      select x.id, x.user_id, u.email, x.plan, x.amount_ugx, x.phone_end, x.status, x.reason, x.provider_id, x.created_at
      from public.payments x left join auth.users u on u.id = x.user_id where p_show = 'all' or x.status = p_show
      order by x.created_at desc, x.id limit 50 offset greatest(p_from, 0)) s), '[]'::json));
end $$;

create function public.admin_history(p_from int default 0) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return json_build_object('total', (select count(*) from private.admin_log), 'rows', coalesce((select json_agg(s) from (
    select l.id, l.action, l.created_at, a.email admin, t.email target from private.admin_log l
    left join auth.users a on a.id = l.admin_id left join auth.users t on t.id = l.target
    order by l.id desc limit 50 offset greatest(p_from, 0)) s), '[]'::json));
end $$;

create function public.admin_set_plan(p_id uuid, p_plan text, p_days int default 30) returns void language plpgsql security definer set search_path = '' as $$
declare pl public.plans; ends timestamptz;
begin
  perform private.need_admin();
  select * into pl from public.plans where id = p_plan;
  if pl.id is null then raise exception 'Choose a plan.' using errcode = 'P0001'; end if;
  if p_plan <> 'free' then
    if p_days is null or p_days not between 1 and 366 then raise exception 'Choose between 1 and 366 days.' using errcode = 'P0001'; end if;
    ends := now() + make_interval(days => p_days);
  end if;
  update public.profiles set plan = p_plan, plan_until = ends where id = p_id;
  if not found then raise exception 'That account could not be found.' using errcode = 'P0001'; end if;
  insert into private.admin_log(admin_id, target, action) values (auth.uid(), p_id, case when p_plan = 'free' then 'Moved to the Free plan' else 'Gave the ' || pl.name || ' plan until ' || to_char(ends at time zone 'Africa/Kampala', 'FMDD Mon YYYY') end);
end $$;

create function public.admin_pause(p_id uuid, p_paused boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  if p_paused is null then raise exception 'Choose pause or resume.' using errcode = 'P0001'; end if;
  if p_paused and exists (select 1 from private.admins where user_id = p_id) then raise exception 'An admin account can''t be paused.' using errcode = 'P0001'; end if;
  update public.profiles set suspended = p_paused where id = p_id and suspended <> p_paused;
  if not found then return; end if;
  insert into private.admin_log(admin_id, target, action) values (auth.uid(), p_id, case when p_paused then 'Paused the account' else 'Resumed the account' end);
end $$;

create function public.admin_save_plan(p_plan text, p_price int, p_voices int, p_month int, p_script int, p_day int) returns void language plpgsql security definer set search_path = '' as $$
declare pl public.plans;
begin
  perform private.need_admin();
  select * into pl from public.plans where id = p_plan for update;
  if pl.id is null then raise exception 'Choose a plan.' using errcode = 'P0001'; end if;
  if p_plan = 'free' and p_price is not null then raise exception 'The Free plan has no price.' using errcode = 'P0001'; end if;
  if p_plan <> 'free' and (p_price is null or p_price not between 500 and 5000000) then raise exception 'The price must be between UGX 500 and UGX 5,000,000.' using errcode = 'P0001'; end if;
  if coalesce(p_voices, 0) not between 1 and 1000 or coalesce(p_month, 0) not between 1 and 10000000 or coalesce(p_script, 0) not between 1 and 20000 or coalesce(p_day, 0) not between 1 and 5000 then
    raise exception 'One of those limits is too low or too high.' using errcode = 'P0001';
  end if;
  if p_script > p_month then raise exception 'One script can''t be longer than the whole month''s characters.' using errcode = 'P0001'; end if;
  update public.plans set price_ugx = p_price, max_voices = p_voices, chars_per_month = p_month, chars_per_script = p_script, scripts_per_day = p_day where id = p_plan;
  insert into private.admin_log(admin_id, action) values (auth.uid(), 'Changed the ' || pl.name || ' plan: ' || concat_ws(', ',
    case when pl.price_ugx is distinct from p_price then 'price ' || pl.price_ugx || ' to ' || p_price end,
    case when pl.max_voices <> p_voices then 'voices ' || pl.max_voices || ' to ' || p_voices end,
    case when pl.chars_per_month <> p_month then 'monthly characters ' || pl.chars_per_month || ' to ' || p_month end,
    case when pl.chars_per_script <> p_script then 'script length ' || pl.chars_per_script || ' to ' || p_script end,
    case when pl.scripts_per_day <> p_day then 'daily voiceovers ' || pl.scripts_per_day || ' to ' || p_day end));
end $$;

revoke all on function public.am_admin(), public.admin_overview(), public.admin_people(text, text, int), public.admin_person(uuid), public.admin_payments(text, int), public.admin_history(int),
  public.admin_set_plan(uuid, text, int), public.admin_pause(uuid, boolean), public.admin_save_plan(text, int, int, int, int, int) from public, anon;
grant execute on function public.am_admin(), public.admin_overview(), public.admin_people(text, text, int), public.admin_person(uuid), public.admin_payments(text, int), public.admin_history(int),
  public.admin_set_plan(uuid, text, int), public.admin_pause(uuid, boolean), public.admin_save_plan(text, int, int, int, int, int) to authenticated;
