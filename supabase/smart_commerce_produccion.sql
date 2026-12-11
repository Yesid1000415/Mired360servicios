begin;

create function public.smart_commerce_valid_offers(value jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  offer jsonb;
  amount numeric;
begin
  if jsonb_typeof(value) is distinct from 'array' then return false; end if;
  if jsonb_array_length(value) > 100 then return false; end if;
  for offer in select jsonb_array_elements(value) loop
    if jsonb_typeof(offer) is distinct from 'object'
      or coalesce(offer->>'operator', '') not in ('Claro', 'ETB', 'Movistar', 'Tigo')
      or coalesce(offer->>'service', '') not in ('Internet hogar', 'Internet + televisión', 'Internet empresarial')
      or jsonb_typeof(offer->'plan') is distinct from 'string'
      or char_length(trim(offer->>'plan')) not between 1 and 150
      or jsonb_typeof(offer->'price') is distinct from 'number'
    then
      return false;
    end if;
    amount := (offer->>'price')::numeric;
    if amount <> trunc(amount) or amount not between 1 and 100000000 then return false; end if;
  end loop;
  return true;
end;
$$;

revoke execute on function public.smart_commerce_valid_offers(jsonb) from public, anon;
grant execute on function public.smart_commerce_valid_offers(jsonb) to authenticated;

create table public.smart_commerce_catalog (
  id integer primary key check (id = 1),
  revision integer not null default 1 check (revision >= 1),
  offers jsonb not null check (public.smart_commerce_valid_offers(offers))
);
alter table public.smart_commerce_catalog enable row level security;
revoke all on public.smart_commerce_catalog from anon, authenticated;
grant select on public.smart_commerce_catalog to anon, authenticated;
grant update (offers, revision) on public.smart_commerce_catalog to authenticated;

create policy smart_catalog_read on public.smart_commerce_catalog
  for select to anon, authenticated using (true);

create policy smart_catalog_publish on public.smart_commerce_catalog
  for update to authenticated
  using ((select auth.jwt()->'app_metadata'->>'role') = 'admin')
  with check ((select auth.jwt()->'app_metadata'->>'role') = 'admin');

insert into public.smart_commerce_catalog (id, offers) values (1, $catalog$
[
  {
    "operator": "Claro",
    "service": "Internet hogar",
    "plan": "250 Megas",
    "price": 59900
  },
  {
    "operator": "Claro",
    "service": "Internet hogar",
    "plan": "500 Megas + entretenimiento",
    "price": 79900
  },
  {
    "operator": "Claro",
    "service": "Internet hogar",
    "plan": "910 Megas + entretenimiento",
    "price": 79900
  },
  {
    "operator": "ETB",
    "service": "Internet hogar",
    "plan": "500 Megas",
    "price": 52900
  },
  {
    "operator": "ETB",
    "service": "Internet hogar",
    "plan": "910 Megas",
    "price": 57900
  }
]
$catalog$::jsonb);

create index if not exists smart_commerce_requests_created_idx
  on public.smart_commerce_requests (created_at desc, id desc);
create index if not exists smart_commerce_requests_phone_created_idx
  on public.smart_commerce_requests (phone, created_at desc);

revoke insert, update on public.smart_commerce_requests from anon, authenticated;
grant update (status, advisor_id) on public.smart_commerce_requests to authenticated;

create schema if not exists smart_commerce_private;
revoke all on schema smart_commerce_private from public;
grant usage on schema smart_commerce_private to anon, authenticated;

create function smart_commerce_private.submit_request(
  p_customer text, p_phone text, p_city text, p_service text,
  p_operator text, p_plan text, p_referral text, p_consent boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  number text := case when p_phone ~ '^573[0-9]{9}$' then substring(p_phone from 3) else p_phone end;
  ref text := coalesce(nullif(p_referral, ''), 'general');
begin
  if p_consent is distinct from true
    or coalesce(number, '') !~ '^[0-9]{10,15}$'
    or coalesce(char_length(trim(p_customer)), 0) not between 2 and 120
    or coalesce(char_length(trim(p_city)), 0) not between 2 and 100
    or coalesce(p_service, '') not in ('Internet hogar', 'Internet + televisión', 'Internet empresarial')
    or coalesce(p_operator, '') not in ('Claro', 'ETB', 'Movistar', 'Tigo', 'Recomiéndame un operador')
    or coalesce(char_length(trim(p_plan)), 0) not between 1 and 200
    or ref !~ '^[a-z0-9_-]{1,60}$'
  then
    raise sqlstate 'PT400' using message = 'Solicitud inválida';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(7299012::bigint);
  if exists (
    select from public.smart_commerce_requests
    where phone = number and created_at > now() - interval '10 minutes'
      and lower(city) = lower(trim(p_city)) and service = p_service
      and operator = p_operator and plan = trim(p_plan)
  ) then
    return;
  end if;
  if (select count(*) from public.smart_commerce_requests where created_at > now() - interval '1 minute') >= 15
    or (select count(*) from public.smart_commerce_requests
        where phone = number and created_at > now() - interval '1 hour') >= 5
  then
    raise sqlstate 'PT429' using message = 'Reintenta más tarde';
  end if;
  insert into public.smart_commerce_requests (customer, phone, city, service, operator, plan, referral, consent_at)
  values (trim(p_customer), number, trim(p_city), p_service, p_operator, trim(p_plan), ref, now());
end;
$$;

revoke all on function smart_commerce_private.submit_request(text,text,text,text,text,text,text,boolean) from public;
grant execute on function smart_commerce_private.submit_request(text,text,text,text,text,text,text,boolean)
  to anon, authenticated;

create or replace function public.submit_smart_commerce_request(
  p_customer text, p_phone text, p_city text, p_service text,
  p_operator text, p_plan text, p_referral text, p_consent boolean
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select smart_commerce_private.submit_request(
    p_customer, p_phone, p_city, p_service, p_operator, p_plan, p_referral, p_consent
  );
$$;

revoke execute on function public.submit_smart_commerce_request(text,text,text,text,text,text,text,boolean) from public;
grant execute on function public.submit_smart_commerce_request(text,text,text,text,text,text,text,boolean)
  to anon, authenticated;

commit;
