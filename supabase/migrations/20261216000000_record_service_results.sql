alter table public.clients
  add column if not exists recommended_next_work text;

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
  clients.force_next_week,
  clients.recommended_next_work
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

create or replace function public.admin_complete_client_service(
  p_client_id uuid,
  p_completed_on date,
  p_completed_work text,
  p_recommended_next_work text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_planned_visit_id uuid;
  v_scheduled_at timestamptz;
begin
  if not public.is_admin() then
    raise insufficient_privilege using message = 'Administrator access required';
  end if;

  if p_completed_on is null then
    raise check_violation using message = 'Дата выполненного ТО обязательна';
  end if;

  if nullif(trim(p_completed_work), '') is null then
    raise check_violation using message = 'Укажите выполненные работы';
  end if;

  perform 1
  from public.clients
  where id = p_client_id
  for update;

  if not found then
    raise no_data_found using message = 'Клиент не найден';
  end if;

  select visits.id, visits.scheduled_at
  into v_planned_visit_id, v_scheduled_at
  from public.client_service_visits as visits
  where visits.client_id = p_client_id
    and visits.status = 'planned'
  order by visits.scheduled_at, visits.created_at
  limit 1
  for update;

  if v_planned_visit_id is not null
    and (v_scheduled_at at time zone 'Europe/Moscow')::date <= p_completed_on then
    update public.client_service_visits
    set status = 'completed',
        completed_on = p_completed_on,
        work_type = trim(p_completed_work),
        visit_confirmed = false
    where id = v_planned_visit_id;
  else
    if v_planned_visit_id is not null then
      update public.client_service_visits
      set status = 'cancelled', visit_confirmed = false
      where id = v_planned_visit_id;
    end if;

    insert into public.client_service_visits (
      client_id,
      status,
      completed_on,
      work_type
    )
    values (
      p_client_id,
      'completed',
      p_completed_on,
      trim(p_completed_work)
    );
  end if;

  update public.clients
  set recommended_next_work = nullif(trim(p_recommended_next_work), ''),
      force_next_week = false
  where id = p_client_id;
end;
$$;

revoke all on function public.admin_complete_client_service(uuid, date, text, text)
  from public, anon;
grant execute on function public.admin_complete_client_service(uuid, date, text, text)
  to authenticated;
