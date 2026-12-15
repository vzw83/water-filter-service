import { getSupabaseClient } from "@/src/shared/lib/supabase/client";
import type { ClientFilters, ClientFormValues, ClientOverview } from "./client";

function getClientOrThrow() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Supabase не настроен. Проверьте переменные NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return client;
}

function monthRange(value: string) {
  const [yearText, monthText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const start = `${yearText}-${monthText}-01`;
  const end = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  return { start, end };
}

function toIsoTimestamp(value: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Проверьте дату и время визита.");
  }
  return date.toISOString();
}

function clean(value: string) {
  return value.trim() || null;
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function getClients(filters: ClientFilters = {
  lastName: "",
  firstName: "",
  phone: "",
  serviceMonth: "",
}) {
  const client = getClientOrThrow();
  let query = client
    .from("client_service_overview")
    .select("*")
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });

  if (filters.lastName.trim()) {
    query = query.ilike("last_name", `%${filters.lastName.trim()}%`);
  }
  if (filters.firstName.trim()) {
    query = query.ilike("first_name", `%${filters.firstName.trim()}%`);
  }

  const phoneDigits = filters.phone.replace(/\D/g, "");
  if (phoneDigits) {
    query = query.ilike("phone_digits", `%${phoneDigits}%`);
  }

  if (filters.serviceMonth) {
    const { start, end } = monthRange(filters.serviceMonth);
    query = query.gte("last_service_date", start).lt("last_service_date", end);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as ClientOverview[];
}

export async function getClientsDueBetween(start: string, endExclusive: string) {
  const { data, error } = await getClientOrThrow()
    .from("client_service_overview")
    .select("*")
    .or(`force_next_week.eq.true,and(next_service_date.gte.${start},next_service_date.lt.${endExclusive})`)
    .order("next_service_date", { ascending: true })
    .order("last_name", { ascending: true });

  if (error) throw error;
  return (data ?? []) as ClientOverview[];
}

export async function getOverdueClients(before: string) {
  const { data, error } = await getClientOrThrow()
    .from("client_service_overview")
    .select("*")
    .eq("force_next_week", false)
    .lt("next_service_date", before)
    .order("next_service_date", { ascending: true })
    .order("last_name", { ascending: true });

  if (error) throw error;
  return (data ?? []) as ClientOverview[];
}

export async function setClientForceNextWeek(clientId: string, force: boolean) {
  const { error } = await getClientOrThrow()
    .from("clients")
    .update({ force_next_week: force })
    .eq("id", clientId);

  if (error) throw error;
}

export async function saveClient(values: ClientFormValues, editing?: ClientOverview | null) {
  const client = getClientOrThrow();
  const scheduledAt = toIsoTimestamp(values.scheduledAt);
  const serviceIntervalMonths = Math.min(60, Math.max(1, Number(values.serviceIntervalMonths) || 6));

  if (!editing) {
    const { data, error } = await client.rpc("admin_create_client", {
      p_system_number: clean(values.systemNumber),
      p_last_name: values.lastName.trim(),
      p_first_name: values.firstName.trim(),
      p_middle_name: clean(values.middleName),
      p_phone: values.phone.trim(),
      p_district: clean(values.district),
      p_address: clean(values.address),
      p_service_interval_months: serviceIntervalMonths,
      p_last_service_date: values.lastServiceDate || null,
      p_last_service_work: clean(values.lastServiceWork),
      p_scheduled_at: scheduledAt,
      p_planned_work: clean(values.plannedWork),
    });

    if (error) throw error;
    return data as string;
  }

  const { error: updateError } = await client
    .from("clients")
    .update({
      system_number: clean(values.systemNumber),
      last_name: values.lastName.trim(),
      first_name: values.firstName.trim(),
      middle_name: clean(values.middleName),
      phone: values.phone.trim(),
      district: clean(values.district),
      address: clean(values.address),
      service_interval_months: serviceIntervalMonths,
    })
    .eq("id", editing.id);

  if (updateError) throw updateError;

  if (values.lastServiceDate) {
    const { error } = await client.from("client_service_visits").insert({
      client_id: editing.id,
      status: "completed",
      completed_on: values.lastServiceDate,
      work_type: clean(values.lastServiceWork) ?? "Регламентное обслуживание",
    });
    if (error) throw error;
  }

  if (editing.planned_visit_id) {
    const { error } = await client
      .from("client_service_visits")
      .update(scheduledAt
        ? {
            scheduled_at: scheduledAt,
            work_type: clean(values.plannedWork) ?? "Плановое обслуживание",
            visit_confirmed: editing.visit_confirmed,
          }
        : { status: "cancelled", visit_confirmed: false })
      .eq("id", editing.planned_visit_id)
      .eq("status", "planned");
    if (error) throw error;
  } else if (scheduledAt) {
    const { error } = await client.from("client_service_visits").insert({
      client_id: editing.id,
      status: "planned",
      scheduled_at: scheduledAt,
      work_type: clean(values.plannedWork) ?? "Плановое обслуживание",
      visit_confirmed: false,
    });
    if (error) throw error;
  }

  return editing.id;
}

export async function savePlannedVisit(
  clientRecord: ClientOverview,
  dateTimeValue: string,
  confirmed: boolean,
) {
  const client = getClientOrThrow();
  const scheduledAt = toIsoTimestamp(dateTimeValue);

  if (confirmed && !scheduledAt) {
    throw new Error("Укажите дату и время визита, прежде чем отмечать согласование.");
  }

  if (!scheduledAt) {
    if (!clientRecord.planned_visit_id) return;

    const { error } = await client
      .from("client_service_visits")
      .update({ status: "cancelled", visit_confirmed: false })
      .eq("id", clientRecord.planned_visit_id)
      .eq("status", "planned");
    if (error) throw error;
    return;
  }

  if (clientRecord.planned_visit_id) {
    const { error } = await client
      .from("client_service_visits")
      .update({
        scheduled_at: scheduledAt,
        visit_confirmed: confirmed,
      })
      .eq("id", clientRecord.planned_visit_id)
      .eq("status", "planned");
    if (error) throw error;
    return;
  }

  const { error } = await client.from("client_service_visits").insert({
    client_id: clientRecord.id,
    status: "planned",
    scheduled_at: scheduledAt,
    work_type: "Регламентное обслуживание",
    visit_confirmed: confirmed,
  });
  if (error) throw error;
}

export async function markClientServiced(clientRecord: ClientOverview) {
  const client = getClientOrThrow();
  const completedOn = localDateKey();

  const plannedDate = clientRecord.scheduled_at
    ? localDateKey(new Date(clientRecord.scheduled_at))
    : null;

  if (clientRecord.planned_visit_id && plannedDate && plannedDate <= completedOn) {
    const { error } = await client
      .from("client_service_visits")
      .update({ status: "completed", completed_on: completedOn })
      .eq("id", clientRecord.planned_visit_id)
      .eq("status", "planned");
    if (error) throw error;
    await setClientForceNextWeek(clientRecord.id, false);
    return;
  }

  if (clientRecord.planned_visit_id) {
    const { error } = await client
      .from("client_service_visits")
      .update({ status: "cancelled", visit_confirmed: false })
      .eq("id", clientRecord.planned_visit_id)
      .eq("status", "planned");
    if (error) throw error;
  }

  const { error } = await client.from("client_service_visits").insert({
    client_id: clientRecord.id,
    status: "completed",
    completed_on: completedOn,
    work_type: "Регламентное обслуживание",
  });
  if (error) throw error;
  await setClientForceNextWeek(clientRecord.id, false);
}
