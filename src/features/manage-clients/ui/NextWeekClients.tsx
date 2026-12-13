"use client";

import { useEffect, useState } from "react";
import { Button } from "@/src/shared/ui/button";
import {
  getClientsDueBetween,
  getOverdueClients,
  markClientServiced,
  savePlannedVisit,
  type ClientOverview,
} from "@/src/entities/client";
import { ClientAdminNavigation } from "./ClientAdminNavigation";
import styles from "./NextWeekClients.module.css";

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getNextWeekRange() {
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  const daysUntilNextMonday = ((8 - monday.getDay()) % 7) || 7;
  monday.setDate(monday.getDate() + daysUntilNextMonday);

  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);
  const endExclusive = new Date(sunday);
  endExclusive.setDate(endExclusive.getDate() + 1);

  return {
    start: dateKey(monday),
    endExclusive: dateKey(endExclusive),
    label: `${new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(monday)} — ${new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(sunday)}`,
  };
}

function formatDate(value: string | null) {
  if (!value) return "Не указано";
  return new Intl.DateTimeFormat("ru-RU").format(new Date(`${value}T00:00:00`));
}

function formatDateTimeInput(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function fullName(client: ClientOverview) {
  return [client.last_name, client.first_name, client.middle_name].filter(Boolean).join(" ");
}

function ScheduleRow({
  client,
  completing,
  onSave,
  onComplete,
}: {
  client: ClientOverview;
  completing: boolean;
  onSave: (client: ClientOverview, scheduledAt: string, confirmed: boolean) => Promise<void>;
  onComplete: (client: ClientOverview) => void;
}) {
  const initialScheduledAt = formatDateTimeInput(client.scheduled_at) ?? "";
  const [scheduledAt, setScheduledAt] = useState(initialScheduledAt);
  const [confirmed, setConfirmed] = useState(client.visit_confirmed);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = scheduledAt !== initialScheduledAt || confirmed !== client.visit_confirmed;

  async function saveSchedule() {
    setSaving(true);
    setError("");
    try {
      await onSave(client, scheduledAt, confirmed);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось сохранить визит.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr>
      <td>
        <div className={styles.systemCell}>
          <strong>{client.system_number || "—"}</strong>
          <label className={styles.agreement}>
            <input
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              type="checkbox"
            />
            <span>Договорились</span>
          </label>
        </div>
      </td>
      <td>{fullName(client)}</td>
      <td><a href={`tel:${client.phone}`}>{client.phone}</a></td>
      <td>{[client.district, client.address].filter(Boolean).join(", ") || "—"}</td>
      <td>{formatDate(client.last_service_date)}</td>
      <td>{formatDate(client.next_service_date)}</td>
      <td>
        <div className={styles.scheduleInput}>
          <input
            aria-label={`Дата и время визита: ${fullName(client)}`}
            onChange={(event) => setScheduledAt(event.target.value)}
            type="datetime-local"
            value={scheduledAt}
          />
          <Button
            as="button"
            type="button"
            variant="secondary"
            disabled={!dirty || saving}
            onClick={() => void saveSchedule()}
          >
            {saving ? "Сохраняем…" : "Сохранить"}
          </Button>
          {error && <span className={styles.rowError} role="alert">{error}</span>}
        </div>
      </td>
      <td>{client.planned_work || "—"}</td>
      <td>
        <Button
          as="button"
          type="button"
          variant="text"
          disabled={completing}
          onClick={() => onComplete(client)}
        >
          {completing ? "Сохраняем…" : "Отметить ТО выполненным"}
        </Button>
      </td>
    </tr>
  );
}

function ScheduleTable({
  title,
  titleId,
  clients,
  emptyText,
  busyClientId,
  onSave,
  onComplete,
}: {
  title: string;
  titleId: string;
  clients: ClientOverview[];
  emptyText: string;
  busyClientId: string | null;
  onSave: (client: ClientOverview, scheduledAt: string, confirmed: boolean) => Promise<void>;
  onComplete: (client: ClientOverview) => void;
}) {
  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <div className={styles.sectionHeading}>
        <h2 id={titleId}>{title} ({clients.length})</h2>
      </div>
      {clients.length === 0 ? (
        <p className={styles.emptyState}>{emptyText}</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">№ системы / согласование</th>
                <th scope="col">ФИО</th>
                <th scope="col">Телефон</th>
                <th scope="col">Район / адрес</th>
                <th scope="col">Последнее ТО</th>
                <th scope="col">Срок ТО</th>
                <th scope="col">Дата и время визита</th>
                <th scope="col">Вид работ</th>
                <th scope="col">Действия</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => (
                <ScheduleRow
                  client={client}
                  completing={busyClientId === client.id}
                  key={`${client.id}:${client.scheduled_at ?? ""}:${client.visit_confirmed}`}
                  onComplete={onComplete}
                  onSave={onSave}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function NextWeekClients() {
  const [week, setWeek] = useState<ReturnType<typeof getNextWeekRange> | null>(null);
  const [dueClients, setDueClients] = useState<ClientOverview[]>([]);
  const [overdueClients, setOverdueClients] = useState<ClientOverview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [busyClientId, setBusyClientId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setWeek(getNextWeekRange());
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!week) return;

    let active = true;

    void Promise.all([
      getClientsDueBetween(week.start, week.endExclusive),
      getOverdueClients(week.start),
    ])
      .then(([due, overdue]) => {
        if (!active) return;
        setDueClients(due);
        setOverdueClients(overdue);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error
            ? requestError.message
            : "Не удалось загрузить список обслуживания.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [week, refreshKey]);

  async function completeService(client: ClientOverview) {
    if (!window.confirm(`Отметить обслуживание клиента «${fullName(client)}» как выполненное сегодня?`)) {
      return;
    }

    setBusyClientId(client.id);
    setError("");
    setMessage("");
    try {
      await markClientServiced(client);
      setMessage(`Обслуживание клиента «${fullName(client)}» записано.`);
      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось записать обслуживание.");
    } finally {
      setBusyClientId(null);
    }
  }

  async function saveSchedule(
    client: ClientOverview,
    scheduledAt: string,
    confirmed: boolean,
  ) {
    await savePlannedVisit(client, scheduledAt, confirmed);
    setMessage(`Расписание клиента «${fullName(client)}» сохранено.`);
    setLoading(true);
    setRefreshKey((current) => current + 1);
  }

  async function downloadSchedule() {
    setExporting(true);
    setExportError("");
    try {
      const { createClientScheduleXlsx } = await import("../lib/clientScheduleXlsx");
      const bytes = createClientScheduleXlsx(dueClients, overdueClients);
      const buffer = new Uint8Array(bytes).buffer as ArrayBuffer;
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `raspisanie-klientov-${week?.start ?? dateKey(new Date())}.xlsx`;
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (exportRequestError) {
      setExportError(exportRequestError instanceof Error
        ? exportRequestError.message
        : "Не удалось сформировать Excel-файл.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <main className={styles.page}>
      <ClientAdminNavigation active="next-week" />
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>Планирование обслуживания</p>
        <h1 className={styles.title}>Клиенты следующей недели</h1>
        <p className={styles.description}>
          {week
            ? `${week.label}. Срок рассчитывается от последнего выполненного ТО с учётом интервала клиента.`
            : "Рассчитываем даты обслуживания…"}
        </p>
        <div className={styles.headerActions}>
          <Button
            as="button"
            type="button"
            variant="secondary"
            disabled={exporting || loading || (dueClients.length === 0 && overdueClients.length === 0)}
            onClick={() => void downloadSchedule()}
          >
            {exporting ? "Готовим файл…" : "Скачать расписание Excel"}
          </Button>
        </div>
      </header>

      {message && <p className={styles.success} role="status">{message}</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {exportError && <p className={styles.error} role="alert">{exportError}</p>}

      {loading ? (
        <p className={styles.emptyState} role="status">Загружаем список…</p>
      ) : !error ? (
        <>
          <ScheduleTable
            title="Срок ТО наступает на следующей неделе"
            titleId="due-title"
            clients={dueClients}
            emptyText="На следующую неделю клиентов по регламенту нет."
            busyClientId={busyClientId}
            onSave={saveSchedule}
            onComplete={completeService}
          />
          <ScheduleTable
            title="Просроченные ТО"
            titleId="overdue-title"
            clients={overdueClients}
            emptyText="Просроченных обслуживаний нет."
            busyClientId={busyClientId}
            onSave={saveSchedule}
            onComplete={completeService}
          />
        </>
      ) : null}
    </main>
  );
}
