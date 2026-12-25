-- A plan is on sale only once it has a price. Payments buy 30 days; mobile money does not renew by itself.
alter table public.plans add column price_ugx int check (price_ugx is null or price_ugx between 500 and 5000000);
alter table public.profiles add column plan_until timestamptz;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  plan text not null references public.plans(id),
  amount_ugx int not null check (amount_ugx >= 500),
  phone_end text not null check (phone_end ~ '^\d{3}$'),
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  reason text,
  provider_id text unique,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index payments_user on public.payments(user_id, created_at desc);
create index payments_plan on public.payments(plan);
create unique index payments_one_open on public.payments(user_id) where status = 'pending';
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
create policy "own payments" on public.payments for select to authenticated using (user_id = (select auth.uid()));

-- An expired paid plan falls back to Free.
create or replace function private.active_plan() returns public.plans language plpgsql security definer set search_path = '' as $$
declare p public.plans; s boolean; pid text;
begin
  select case when plan <> 'free' and plan_until < now() then 'free' else plan end, suspended into pid, s
    from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Please sign in.' using errcode = 'P0001'; end if;
  if s then raise exception 'This account is paused. Contact Vetella for help.' using errcode = 'P0001'; end if;
  select * into p from public.plans where id = pid;
  return p;
end $$;
revoke all on function private.active_plan() from public, anon, authenticated;

-- The next three are for the payment service only.
create function public.open_payment(p_user uuid, p_plan text, p_phone_end text) returns public.payments
language plpgsql security definer set search_path = '' as $$
declare pl public.plans; pr public.profiles; pay public.payments; rank int;
begin
  select * into pr from public.profiles where id = p_user for update;
  if not found or pr.suspended then raise exception 'This account can''t make payments. Contact Vetella for help.' using errcode = 'P0001'; end if;
  select * into pl from public.plans where id = p_plan;
  if pl.id is null or pl.price_ugx is null then raise exception 'This plan isn''t on sale yet.' using errcode = 'P0001'; end if;
  if pr.plan_until > now() then
    select sort into rank from public.plans where id = pr.plan;
    if rank > pl.sort then raise exception 'You are on a higher plan until %.', to_char(pr.plan_until, 'DD Mon YYYY') using errcode = 'P0001'; end if;
  end if;
  if exists (select 1 from public.payments where user_id = p_user and status = 'pending') then
    raise exception 'You already have a payment waiting. Approve it on your phone, or check it again.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.payments where user_id = p_user and created_at > now() - interval '1 hour') >= 8 then
    raise exception 'Too many payment requests. Try again in an hour.' using errcode = 'P0001';
  end if;
  insert into public.payments(user_id, plan, amount_ugx, phone_end) values (p_user, p_plan, pl.price_ugx, p_phone_end) returning * into pay;
  return pay;
end $$;

create function public.settle_payment(p_id uuid, p_provider_id text, p_amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare pay public.payments; pr public.profiles;
begin
  select * into pay from public.payments where id = p_id for update;
  if not found then raise exception 'Unknown payment'; end if;
  if pay.status = 'paid' then return; end if;
  if pay.amount_ugx <> p_amount then raise exception 'Amount mismatch'; end if;
  update public.payments set status = 'paid', provider_id = p_provider_id, reason = null, settled_at = now() where id = p_id;
  select * into pr from public.profiles where id = pay.user_id for update;
  update public.profiles set plan = pay.plan,
    plan_until = (case when pr.plan = pay.plan and pr.plan_until > now() then pr.plan_until else now() end) + interval '30 days'
    where id = pay.user_id;
end $$;

create function public.fail_payment(p_id uuid, p_reason text) returns void language sql security definer set search_path = '' as $$
  update public.payments set status = 'failed', reason = left(p_reason, 200), settled_at = now() where id = p_id and status = 'pending';
$$;
revoke all on function public.open_payment(uuid,text,text), public.settle_payment(uuid,text,numeric), public.fail_payment(uuid,text) from public, anon, authenticated;
grant execute on function public.open_payment(uuid,text,text), public.settle_payment(uuid,text,numeric), public.fail_payment(uuid,text) to service_role;
grant select on public.payments to service_role;
