export type ClientOverview = {
  id: string;
  system_number: string | null;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  phone: string;
  phone_digits: string;
  district: string | null;
  address: string | null;
  service_interval_months: number;
  created_at: string;
  last_service_date: string | null;
  next_service_date: string | null;
  last_service_work: string | null;
  planned_visit_id: string | null;
  scheduled_at: string | null;
  planned_work: string | null;
  visit_confirmed: boolean;
  force_next_week: boolean;
  recommended_next_work: string | null;
};

export type ClientFilters = {
  lastName: string;
  firstName: string;
  phone: string;
  serviceMonth: string;
};

export type ClientFormValues = {
  systemNumber: string;
  lastName: string;
  firstName: string;
  middleName: string;
  phone: string;
  district: string;
  address: string;
  serviceIntervalMonths: number;
  lastServiceDate: string;
  lastServiceWork: string;
  scheduledAt: string;
  plannedWork: string;
};
