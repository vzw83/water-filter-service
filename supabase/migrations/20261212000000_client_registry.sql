create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  system_number text,
  last_name text not null check (char_length(trim(last_name)) > 0),
  first_name text not null check (char_length(trim(first_name)) > 0),
  middle_name text,
  phone text not null check (char_length(trim(phone)) > 0),
  phone_digits text generated always as (regexp_replace(phone, '[^0-9]', '', 'g')) stored,
  district text,
  address text,
  service_interval_months smallint not null default 6
    check (service_interval_months between 1 and 60),
  created_at timestamptz not null default now()
);

create index if not exists clients_name_idx
  on public.clients (lower(last_name), lower(first_name));

create index if not exists clients_phone_digits_idx
  on public.clients (phone_digits);

create table if not exists public.client_service_visits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  status text not null default 'planned'
    check (status in ('planned', 'completed', 'cancelled')),
  scheduled_at timestamptz,
  completed_on date,
  work_type text not null check (char_length(trim(work_type)) > 0),
  notes text,
  created_at timestamptz not null default now(),
  check (status <> 'planned' or scheduled_at is not null),
  check (status <> 'completed' or completed_on is not null)
);

create index if not exists client_service_visits_latest_completed_idx
  on public.client_service_visits (client_id, completed_on desc, created_at desc)
  where status = 'completed';

create index if not exists client_service_visits_next_planned_idx
  on public.client_service_visits (client_id, scheduled_at, created_at)
  where status = 'planned';

alter table public.clients enable row level security;
revoke all on table public.clients from anon, authenticated;
grant select, insert, update, delete on table public.clients to authenticated;

drop policy if exists "Admins can manage clients" on public.clients;
create policy "Admins can manage clients"
  on public.clients for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter table public.client_service_visits enable row level security;
revoke all on table public.client_service_visits from anon, authenticated;
grant select, insert, update, delete on table public.client_service_visits to authenticated;

drop policy if exists "Admins can manage client service visits" on public.client_service_visits;
create policy "Admins can manage client service visits"
  on public.client_service_visits for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create or replace view public.client_service_overview
with (security_invoker = true)
as
select
  clients.id,
  clients.system_number,
  clients.last_name,
  clients.first_name,
  clients.middle_name,
  clients.phone,
  clients.phone_digits,
  clients.district,
  clients.address,
  clients.service_interval_months,
  clients.created_at,
  last_service.completed_on as last_service_date,
  case
    when last_service.completed_on is null then null
    else (
      last_service.completed_on
      + make_interval(months => clients.service_interval_months)
    )::date
  end as next_service_date,
  last_service.work_type as last_service_work,
  next_visit.id as planned_visit_id,
  next_visit.scheduled_at,
  next_visit.work_type as planned_work
from public.clients
left join lateral (
  select visits.completed_on, visits.work_type
  from public.client_service_visits as visits
  where visits.client_id = clients.id
    and visits.status = 'completed'
  order by visits.completed_on desc, visits.created_at desc
  limit 1
) as last_service on true
left join lateral (
  select visits.id, visits.scheduled_at, visits.work_type
  from public.client_service_visits as visits
  where visits.client_id = clients.id
    and visits.status = 'planned'
  order by visits.scheduled_at, visits.created_at
  limit 1
) as next_visit on true;

revoke all on table public.client_service_overview from public, anon;
grant select on table public.client_service_overview to authenticated;

create or replace function public.admin_create_client(
  p_system_number text,
  p_last_name text,
  p_first_name text,
  p_middle_name text,
  p_phone text,
  p_district text,
  p_address text,
  p_service_interval_months integer,
  p_last_service_date date,
  p_last_service_work text,
  p_scheduled_at timestamptz,
  p_planned_work text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_client_id uuid;
begin
  if not public.is_admin() then
    raise insufficient_privilege using message = 'Administrator access required';
  end if;

  insert into public.clients (
    system_number,
    last_name,
    first_name,
    middle_name,
    phone,
    district,
    address,
    service_interval_months
  )
  values (
    nullif(trim(p_system_number), ''),
    trim(p_last_name),
    trim(p_first_name),
    nullif(trim(p_middle_name), ''),
    trim(p_phone),
    nullif(trim(p_district), ''),
    nullif(trim(p_address), ''),
    coalesce(p_service_interval_months, 6)::smallint
  )
  returning id into v_client_id;

  if p_last_service_date is not null then
    insert into public.client_service_visits (
      client_id,
      status,
      completed_on,
      work_type
    )
    values (
      v_client_id,
      'completed',
      p_last_service_date,
      coalesce(nullif(trim(p_last_service_work), ''), 'Последнее ТО')
    );
  end if;

  if p_scheduled_at is not null then
    insert into public.client_service_visits (
      client_id,
      status,
      scheduled_at,
      work_type
    )
    values (
      v_client_id,
      'planned',
      p_scheduled_at,
      coalesce(nullif(trim(p_planned_work), ''), 'Плановое обслуживание')
    );
  end if;

  return v_client_id;
end;
$$;

revoke all on function public.admin_create_client(
  text, text, text, text, text, text, text, integer, date, text, timestamptz, text
) from public, anon;

grant execute on function public.admin_create_client(
  text, text, text, text, text, text, text, integer, date, text, timestamptz, text
) to authenticated;
