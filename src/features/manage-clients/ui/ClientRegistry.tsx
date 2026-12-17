"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/src/shared/ui/button";
import {
  getClients,
  saveClient,
  setClientForceNextWeek,
  type ClientFilters,
  type ClientFormValues,
  type ClientOverview,
} from "@/src/entities/client";
import { ClientAdminNavigation } from "./ClientAdminNavigation";
import styles from "./ClientRegistry.module.css";

const emptyFilters: ClientFilters = {
  lastName: "",
  firstName: "",
  phone: "",
  serviceMonth: "",
};

function emptyForm(): ClientFormValues {
  return {
    systemNumber: "",
    lastName: "",
    firstName: "",
    middleName: "",
    phone: "",
    district: "",
    address: "",
    serviceIntervalMonths: 6,
    lastServiceDate: "",
    lastServiceWork: "",
    scheduledAt: "",
    plannedWork: "",
  };
}

function formatDate(value: string | null) {
  if (!value) return "Не указано";
  return new Intl.DateTimeFormat("ru-RU").format(new Date(`${value}T00:00:00`));
}

function formatDateTimeInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function fullName(client: ClientOverview) {
  return [client.last_name, client.first_name, client.middle_name].filter(Boolean).join(" ");
}

export function ClientRegistry() {
  const [filters, setFilters] = useState<ClientFilters>(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState<ClientFilters>(emptyFilters);
  const [clients, setClients] = useState<ClientOverview[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [formError, setFormError] = useState("");
  const [formMessage, setFormMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [forceNextWeekBusyId, setForceNextWeekBusyId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [editingClient, setEditingClient] = useState<ClientOverview | null>(null);
  const [values, setValues] = useState<ClientFormValues>(emptyForm);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let active = true;

    void getClients(appliedFilters)
      .then((result) => {
        if (active) setClients(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setListError(error instanceof Error ? error.message : "Не удалось загрузить базу клиентов.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [appliedFilters, refreshKey]);

  function updateField<Key extends keyof ClientFormValues>(key: Key, value: ClientFormValues[Key]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function editClient(client: ClientOverview) {
    setEditingClient(client);
    setValues({
      systemNumber: client.system_number ?? "",
      lastName: client.last_name,
      firstName: client.first_name,
      middleName: client.middle_name ?? "",
      phone: client.phone,
      district: client.district ?? "",
      address: client.address ?? "",
      serviceIntervalMonths: client.service_interval_months,
      lastServiceDate: "",
      lastServiceWork: "",
      scheduledAt: formatDateTimeInput(client.scheduled_at),
      plannedWork: client.planned_work ?? "",
    });
    setFormError("");
    setFormMessage("");
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function resetForm() {
    setEditingClient(null);
    setValues(emptyForm());
    setFormError("");
    setFormMessage("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setListError("");
    setFormError("");
    setFormMessage("");

    try {
      await saveClient(values, editingClient);
      setFormMessage(editingClient ? "Данные клиента обновлены." : "Клиент добавлен в базу.");
      setEditingClient(null);
      setValues(emptyForm());
      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Не удалось сохранить клиента.");
    } finally {
      setSaving(false);
    }
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setListError("");
    setAppliedFilters({ ...filters });
    setRefreshKey((current) => current + 1);
  }

  function clearSearch() {
    setLoading(true);
    setListError("");
    setFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setRefreshKey((current) => current + 1);
  }

  async function toggleForceNextWeek(client: ClientOverview, force: boolean) {
    setForceNextWeekBusyId(client.id);
    setListError("");
    try {
      await setClientForceNextWeek(client.id, force);
      setClients((current) => current.map((item) =>
        item.id === client.id ? { ...item, force_next_week: force } : item,
      ));
    } catch (error) {
      setListError(error instanceof Error ? error.message : "Не удалось изменить перенос на следующую неделю.");
    } finally {
      setForceNextWeekBusyId(null);
    }
  }

  return (
    <main className={styles.page}>
      <ClientAdminNavigation active="clients" />
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>Клиентская база</p>
        <h1 className={styles.title}>Общая база клиентов</h1>
        <p className={styles.description}>
          Контакты, обслуживание систем и ближайшие даты регламентных работ.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="client-form-title">
        <div className={styles.panelHeading}>
          <div>
            <p className={styles.eyebrow}>{editingClient ? "Карточка клиента" : "Новая запись"}</p>
            <h2 className={styles.sectionTitle} id="client-form-title">
              {editingClient ? `Изменить: ${fullName(editingClient)}` : "Добавить клиента"}
            </h2>
          </div>
          {editingClient && (
            <Button as="button" type="button" variant="text" onClick={resetForm}>
              Отмена
            </Button>
          )}
        </div>

        <form className={styles.form} onSubmit={handleSubmit} ref={formRef}>
          <label className={styles.field}>
            Номер системы
            <input
              autoComplete="off"
              name="systemNumber"
              value={values.systemNumber}
              onChange={(event) => updateField("systemNumber", event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Фамилия
            <input
              autoComplete="family-name"
              name="lastName"
              required
              value={values.lastName}
              onChange={(event) => updateField("lastName", event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Имя
            <input
              autoComplete="given-name"
              name="firstName"
              required
              value={values.firstName}
              onChange={(event) => updateField("firstName", event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Отчество
            <input
              autoComplete="additional-name"
              name="middleName"
              value={values.middleName}
              onChange={(event) => updateField("middleName", event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Телефон
            <input
              autoComplete="tel"
              inputMode="tel"
              name="phone"
              required
              type="tel"
              value={values.phone}
              onChange={(event) => updateField("phone", event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Метро / район
            <input
              name="district"
              value={values.district}
              onChange={(event) => updateField("district", event.target.value)}
            />
          </label>
          <label className={`${styles.field} ${styles.wideField}`}>
            Адрес
            <input
              autoComplete="street-address"
              name="address"
              value={values.address}
              onChange={(event) => updateField("address", event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Регламент, месяцев
            <input
              max={60}
              min={1}
              name="serviceIntervalMonths"
              required
              type="number"
              value={values.serviceIntervalMonths}
              onChange={(event) => updateField("serviceIntervalMonths", Number(event.target.value) || 6)}
            />
          </label>
          {editingClient && (
            <div className={`${styles.field} ${styles.serviceInfo}`}>
              Последнее сохранённое ТО
              <span>{formatDate(editingClient.last_service_date)}</span>
            </div>
          )}
          <label className={styles.field}>
            {editingClient ? "Добавить дату выполненного ТО" : "Дата последнего ТО"}
            <input
              name="lastServiceDate"
              type="date"
              value={values.lastServiceDate}
              onChange={(event) => updateField("lastServiceDate", event.target.value)}
            />
          </label>
          <label className={styles.field}>
            {editingClient ? "Вид выполненных работ" : "Что делали на последнем ТО"}
            <input
              name="lastServiceWork"
              value={values.lastServiceWork}
              onChange={(event) => updateField("lastServiceWork", event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Дата и время назначенного визита
            <input
              name="scheduledAt"
              type="datetime-local"
              value={values.scheduledAt}
              onChange={(event) => updateField("scheduledAt", event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Вид планируемых работ
            <input
              name="plannedWork"
              value={values.plannedWork}
              onChange={(event) => updateField("plannedWork", event.target.value)}
            />
          </label>

          <div className={`${styles.formActions} ${styles.wideField}`}>
            <Button as="button" type="submit" disabled={saving}>
              {saving ? "Сохраняем…" : editingClient ? "Сохранить изменения" : "Добавить клиента"}
            </Button>
            {formError && <p className={styles.error} role="alert">{formError}</p>}
            {formMessage && <p className={styles.success} role="status">{formMessage}</p>}
          </div>
        </form>
      </section>

      <section className={styles.panel} aria-labelledby="client-list-title">
        <div className={styles.panelHeading}>
          <div>
            <p className={styles.eyebrow}>Поиск и фильтры</p>
            <h2 className={styles.sectionTitle} id="client-list-title">Клиенты</h2>
          </div>
          <span className={styles.resultCount}>{clients.length} записей</span>
        </div>

        <form className={styles.filters} onSubmit={handleSearch}>
          <label className={styles.field}>
            Фамилия
            <input
              value={filters.lastName}
              onChange={(event) => setFilters((current) => ({ ...current, lastName: event.target.value }))}
            />
          </label>
          <label className={styles.field}>
            Имя
            <input
              value={filters.firstName}
              onChange={(event) => setFilters((current) => ({ ...current, firstName: event.target.value }))}
            />
          </label>
          <label className={styles.field}>
            Телефон
            <input
              inputMode="tel"
              value={filters.phone}
              onChange={(event) => setFilters((current) => ({ ...current, phone: event.target.value }))}
            />
          </label>
          <label className={styles.field}>
            Месяц последнего ТО
            <input
              type="month"
              value={filters.serviceMonth}
              onChange={(event) => setFilters((current) => ({ ...current, serviceMonth: event.target.value }))}
            />
          </label>
          <div className={styles.filterActions}>
            <Button as="button" type="submit">Найти</Button>
            <Button as="button" type="button" variant="text" onClick={clearSearch}>Сбросить</Button>
          </div>
        </form>

        {listError && <p className={styles.error} role="alert">{listError}</p>}
        {loading ? (
          <p className={styles.emptyState} role="status">Загружаем базу клиентов…</p>
        ) : !listError && clients.length === 0 ? (
          <p className={styles.emptyState}>По заданным условиям клиентов нет.</p>
        ) : !listError ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <colgroup>
                <col className={styles.systemColumn} />
                <col className={styles.nameColumn} />
                <col className={styles.phoneColumn} />
                <col className={styles.addressColumn} />
                <col className={styles.dateColumn} />
                <col className={styles.workColumn} />
                <col className={styles.dateColumn} />
                <col className={styles.recommendationColumn} />
                <col className={styles.actionColumn} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">№ системы</th>
                  <th scope="col">ФИО</th>
                  <th scope="col">Телефон</th>
                  <th scope="col">Район / адрес</th>
                  <th scope="col">Последнее ТО</th>
                  <th scope="col">Последние выполненные работы</th>
                  <th scope="col">Следующее ТО</th>
                  <th scope="col">Рекомендации к следующему ТО</th>
                  <th scope="col"><span className={styles.visuallyHidden}>Действия</span></th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client.id}>
                    <td data-label="№ системы">
                      <div className={styles.systemCell}>
                        <span>{client.system_number || "—"}</span>
                        <Button
                          as="button"
                          type="button"
                          variant="secondary"
                          className={styles.transferButton}
                          aria-label={client.force_next_week
                            ? `Убрать ${fullName(client)} из переноса на следующую неделю`
                            : `Перенести ${fullName(client)} на следующую неделю`}
                          aria-pressed={client.force_next_week}
                          disabled={forceNextWeekBusyId === client.id}
                          onClick={() => void toggleForceNextWeek(client, !client.force_next_week)}
                        >
                          {forceNextWeekBusyId === client.id
                            ? "Сохраняем…"
                            : client.force_next_week ? "Отменить перенос" : "Перенести"}
                        </Button>
                      </div>
                    </td>
                    <td data-label="ФИО">{fullName(client)}</td>
                    <td data-label="Телефон"><a href={`tel:${client.phone}`}>{client.phone}</a></td>
                    <td data-label="Район / адрес">{[client.district, client.address].filter(Boolean).join(", ") || "—"}</td>
                    <td data-label="Последнее ТО">{formatDate(client.last_service_date)}</td>
                    <td data-label="Последние выполненные работы">{client.last_service_work || "—"}</td>
                    <td data-label="Следующее ТО">{formatDate(client.next_service_date)}</td>
                    <td data-label="Рекомендации к следующему ТО">{client.recommended_next_work || "—"}</td>
                    <td data-label="Действия">
                      <Button as="button" type="button" variant="text" onClick={() => editClient(client)}>
                        Изменить
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </main>
  );
}
