"use client";

import { useEffect, useState } from "react";
import { Button } from "@/src/shared/ui/button";
import {
  getClientsDueBetween,
  getOverdueClients,
  markClientServiced,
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

function formatDateTime(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function fullName(client: ClientOverview) {
  return [client.last_name, client.first_name, client.middle_name].filter(Boolean).join(" ");
}

function ClientCard({
  client,
  busy,
  onComplete,
}: {
  client: ClientOverview;
  busy: boolean;
  onComplete: (client: ClientOverview) => void;
}) {
  const appointment = formatDateTime(client.scheduled_at);

  return (
    <article className={styles.card}>
      <div className={styles.cardMain}>
        <div className={styles.cardHeading}>
          <div>
            <h3 className={styles.clientName}>{fullName(client)}</h3>
            <p className={styles.dueDate}>
              ТО до <strong>{formatDate(client.next_service_date)}</strong>
            </p>
          </div>
          {client.system_number && <span className={styles.systemNumber}>Система № {client.system_number}</span>}
        </div>

        <dl className={styles.details}>
          <div>
            <dt>Телефон</dt>
            <dd><a href={`tel:${client.phone}`}>{client.phone}</a></dd>
          </div>
          <div>
            <dt>Адрес</dt>
            <dd>{[client.district, client.address].filter(Boolean).join(", ") || "Не указан"}</dd>
          </div>
          <div>
            <dt>Последнее ТО</dt>
            <dd>{formatDate(client.last_service_date)}</dd>
          </div>
          <div>
            <dt>Интервал</dt>
            <dd>{client.service_interval_months} мес.</dd>
          </div>
          {appointment && (
            <div>
              <dt>Назначенный визит</dt>
              <dd>{appointment}</dd>
            </div>
          )}
          {client.planned_work && (
            <div className={styles.workType}>
              <dt>Работы</dt>
              <dd>{client.planned_work}</dd>
            </div>
          )}
        </dl>
      </div>

      <Button
        as="button"
        type="button"
        variant="secondary"
        disabled={busy}
        onClick={() => onComplete(client)}
      >
        {busy ? "Сохраняем…" : "Отметить ТО выполненным"}
      </Button>
    </article>
  );
}

export function NextWeekClients() {
  const [week, setWeek] = useState<ReturnType<typeof getNextWeekRange> | null>(null);
  const [dueClients, setDueClients] = useState<ClientOverview[]>([]);
  const [overdueClients, setOverdueClients] = useState<ClientOverview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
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
      </header>

      {message && <p className={styles.success} role="status">{message}</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}

      {loading ? (
        <p className={styles.emptyState} role="status">Загружаем список…</p>
      ) : !error ? (
        <>
          <section className={styles.section} aria-labelledby="due-title">
            <div className={styles.sectionHeading}>
              <h2 id="due-title">Подойдут по регламенту ({dueClients.length})</h2>
            </div>
            {dueClients.length ? (
              <div className={styles.list}>
                {dueClients.map((client) => (
                  <ClientCard
                    busy={busyClientId === client.id}
                    client={client}
                    key={client.id}
                    onComplete={completeService}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.emptyState}>На следующую неделю клиентов по регламенту нет.</p>
            )}
          </section>

          <section className={styles.section} aria-labelledby="overdue-title">
            <div className={styles.sectionHeading}>
              <h2 id="overdue-title">Просрочено ({overdueClients.length})</h2>
            </div>
            {overdueClients.length ? (
              <div className={styles.list}>
                {overdueClients.map((client) => (
                  <ClientCard
                    busy={busyClientId === client.id}
                    client={client}
                    key={client.id}
                    onComplete={completeService}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.emptyState}>Просроченных обслуживаний нет.</p>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}
