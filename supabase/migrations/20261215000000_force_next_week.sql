alter table public.clients
  add column if not exists force_next_week boolean not null default false;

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
  next_visit.work_type as planned_work,
  coalesce(next_visit.visit_confirmed, false) as visit_confirmed,
  clients.force_next_week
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
  select visits.id, visits.scheduled_at, visits.work_type, visits.visit_confirmed
  from public.client_service_visits as visits
  where visits.client_id = clients.id
    and visits.status = 'planned'
  order by visits.scheduled_at, visits.created_at
  limit 1
) as next_visit on true;
