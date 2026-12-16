"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/src/shared/ui/button";
import {
  getClientsDueBetween,
  getOverdueClients,
  saveClientServiceResult,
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

function getWeekRange(weekNumber: number) {
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  const daysUntilNextMonday = ((8 - monday.getDay()) % 7) || 7;
  monday.setDate(monday.getDate() + daysUntilNextMonday + (weekNumber - 1) * 7);

  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);
  const endExclusive = new Date(sunday);
  endExclusive.setDate(endExclusive.getDate() + 1);

  return {
    weekNumber,
    weekLabel: `${weekNumber}-я неделя`,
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
  onOpenResult,
  onConfirmedChange,
}: {
  client: ClientOverview;
  completing: boolean;
  onSave: (client: ClientOverview, scheduledAt: string, confirmed: boolean) => Promise<void>;
  onOpenResult: (client: ClientOverview) => void;
  onConfirmedChange: (clientId: string, confirmed: boolean) => void;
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
    <tr
      className={styles.clickableRow}
      onClick={(event) => {
        const target = event.target;
        if (target instanceof Element && target.closest("a, button, input, label")) return;
        onOpenResult(client);
      }}
    >
      <td data-label="№ системы / согласование">
        <div className={styles.systemCell}>
          <strong>{client.system_number || "—"}</strong>
          <label className={styles.agreement}>
            <input
              checked={confirmed}
              onChange={(event) => {
                const nextConfirmed = event.target.checked;
                setConfirmed(nextConfirmed);
                onConfirmedChange(client.id, nextConfirmed);
              }}
              type="checkbox"
            />
            <span>Договорились</span>
          </label>
        </div>
      </td>
      <td data-label="ФИО">{fullName(client)}</td>
      <td data-label="Телефон"><a href={`tel:${client.phone}`}>{client.phone}</a></td>
      <td data-label="Район / адрес">{[client.district, client.address].filter(Boolean).join(", ") || "—"}</td>
      <td data-label="Последнее ТО">{formatDate(client.last_service_date)}</td>
      <td data-label="Срок ТО">{formatDate(client.next_service_date)}</td>
      <td data-label="Дата и время визита">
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
      <td data-label="Вид работ">{client.planned_work || "—"}</td>
      <td data-label="Рекомендации к следующему ТО">{client.recommended_next_work || "—"}</td>
      <td data-label="Действия">
        <Button
          as="button"
          type="button"
          variant="text"
          disabled={completing}
          onClick={() => onOpenResult(client)}
        >
          {completing ? "Сохраняем…" : "Внести результат"}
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
  onOpenResult,
  onConfirmedChange,
}: {
  title: string;
  titleId: string;
  clients: ClientOverview[];
  emptyText: string;
  busyClientId: string | null;
  onSave: (client: ClientOverview, scheduledAt: string, confirmed: boolean) => Promise<void>;
  onOpenResult: (client: ClientOverview) => void;
  onConfirmedChange: (clientId: string, confirmed: boolean) => void;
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
                <th scope="col">Рекомендации к следующему ТО</th>
                <th scope="col">Действия</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => (
                <ScheduleRow
                  client={client}
                  completing={busyClientId === client.id}
                  key={`${client.id}:${client.scheduled_at ?? ""}:${client.visit_confirmed}`}
                  onOpenResult={onOpenResult}
                  onConfirmedChange={onConfirmedChange}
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

function ServiceResultDialog({
  client,
  saving,
  onClose,
  onSave,
}: {
  client: ClientOverview;
  saving: boolean;
  onClose: () => void;
  onSave: (client: ClientOverview, completedOn: string, completedWork: string, recommendedNextWork: string) => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [completedOn, setCompletedOn] = useState(() =>
    client.scheduled_at ? dateKey(new Date(client.scheduled_at)) : dateKey(new Date()),
  );
  const [completedWork, setCompletedWork] = useState("");
  const [recommendedNextWork, setRecommendedNextWork] = useState(client.recommended_next_work ?? "");
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  async function submitResult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      await onSave(client, completedOn, completedWork, recommendedNextWork);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось сохранить результат обслуживания.");
    }
  }

  return (
    <dialog
      aria-labelledby="service-result-title"
      className={styles.resultDialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
      ref={dialogRef}
    >
      <form className={styles.resultForm} onSubmit={submitResult}>
        <div className={styles.resultHeading}>
          <div>
            <p className={styles.eyebrow}>Результат обслуживания</p>
            <h2 className={styles.resultTitle} id="service-result-title">{fullName(client)}</h2>
            <p className={styles.resultAddress}>{[client.district, client.address].filter(Boolean).join(", ") || "Адрес не указан"}</p>
          </div>
          <button
            aria-label="Закрыть окно"
            className={styles.closeDialog}
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>

        <label className={styles.resultField}>
          Дата выполнения ТО
          <input
            autoFocus
            onChange={(event) => setCompletedOn(event.target.value)}
            required
            type="date"
            value={completedOn}
          />
        </label>
        <label className={styles.resultField}>
          Что выполнено
          <textarea
            onChange={(event) => setCompletedWork(event.target.value)}
            placeholder="Например: замена картриджей, промывка системы"
            required
            rows={4}
            value={completedWork}
          />
        </label>
        <label className={styles.resultField}>
          Рекомендации к следующему ТО
          <textarea
            onChange={(event) => setRecommendedNextWork(event.target.value)}
            placeholder="Что рекомендуется сделать при следующем обслуживании"
            rows={4}
            value={recommendedNextWork}
          />
        </label>

        {error && <p className={styles.resultError} role="alert">{error}</p>}

        <div className={styles.resultActions}>
          <Button as="button" type="button" variant="text" disabled={saving} onClick={onClose}>
            Отмена
          </Button>
          <Button as="button" type="submit" disabled={saving}>
            {saving ? "Сохраняем…" : "Сохранить результат"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export function NextWeekClients() {
  const [selectedWeekNumber, setSelectedWeekNumber] = useState(1);
  const [week, setWeek] = useState<ReturnType<typeof getWeekRange> | null>(null);
  const [dueClients, setDueClients] = useState<ClientOverview[]>([]);
  const [overdueClients, setOverdueClients] = useState<ClientOverview[]>([]);
  const [selectedClientIds, setSelectedClientIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [busyClientId, setBusyClientId] = useState<string | null>(null);
  const [serviceClient, setServiceClient] = useState<ClientOverview | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setWeek(getWeekRange(selectedWeekNumber));
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedWeekNumber]);

  useEffect(() => {
    if (!week || week.weekNumber !== selectedWeekNumber) return;

    let active = true;

    void Promise.all([
      getClientsDueBetween(week.start, week.endExclusive, selectedWeekNumber === 1),
      getOverdueClients(week.start, selectedWeekNumber === 1),
    ])
      .then(([due, overdue]) => {
        if (!active) return;
        setDueClients(due);
        setOverdueClients(overdue);
        setSelectedClientIds(new Set(
          [...due, ...overdue]
            .filter((client) => client.visit_confirmed)
            .map((client) => client.id),
        ));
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
  }, [week, refreshKey, selectedWeekNumber]);

  async function completeService(
    client: ClientOverview,
    completedOn: string,
    completedWork: string,
    recommendedNextWork: string,
  ) {
    setBusyClientId(client.id);
    setMessage("");
    try {
      await saveClientServiceResult(client.id, completedOn, completedWork, recommendedNextWork);
      setMessage(`Результат обслуживания клиента «${fullName(client)}» сохранён.`);
      setServiceClient(null);
      setLoading(true);
      setRefreshKey((current) => current + 1);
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

  function updateExportSelection(clientId: string, selected: boolean) {
    setSelectedClientIds((current) => {
      const next = new Set(current);
      if (selected) next.add(clientId);
      else next.delete(clientId);
      return next;
    });
  }

  const selectedDueClients = dueClients
    .filter((client) => selectedClientIds.has(client.id))
    .map((client) => ({ ...client, visit_confirmed: true }));
  const selectedOverdueClients = overdueClients
    .filter((client) => selectedClientIds.has(client.id))
    .map((client) => ({ ...client, visit_confirmed: true }));
  const selectedClientCount = selectedDueClients.length + selectedOverdueClients.length;

  async function downloadSchedule() {
    setExporting(true);
    setExportError("");
    try {
      const { createClientScheduleXlsx } = await import("../lib/clientScheduleXlsx");
      const bytes = createClientScheduleXlsx(
        selectedDueClients,
        selectedOverdueClients,
        `Неделя ${selectedWeekNumber}`,
      );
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
        <h1 className={styles.title}>Клиенты на выбранную неделю</h1>
        <p className={styles.description}>
          {week
            ? `${week.weekLabel}: ${week.label}. Срок рассчитывается от последнего выполненного ТО с учётом интервала клиента.`
            : "Рассчитываем даты обслуживания…"}
        </p>
        <div className={styles.headerActions}>
          <label className={styles.weekSelector}>
            Неделя для просмотра
            <select
              disabled={!week}
              onChange={(event) => {
                setLoading(true);
                setError("");
                setMessage("");
                setSelectedWeekNumber(Number(event.target.value));
              }}
              value={selectedWeekNumber}
            >
      <option value={1}>1-я неделя</option>
      <option value={2}>2-я неделя</option>
      <option value={3}>3-я неделя</option>
      <option value={4}>4-я неделя</option>
            </select>
          </label>
          <span className={styles.selectionCount} aria-live="polite">
            Для Excel отмечено: {selectedClientCount}
          </span>
          <Button
            as="button"
            type="button"
            variant="secondary"
            disabled={exporting || loading || selectedClientCount === 0}
            onClick={() => void downloadSchedule()}
          >
            {exporting ? "Готовим файл…" : `Скачать Excel (${selectedClientCount})`}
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
            title="Срок ТО в выбранную неделю"
            titleId="due-title"
            clients={dueClients}
            emptyText="На выбранную неделю клиентов по регламенту нет."
            busyClientId={busyClientId}
            onSave={saveSchedule}
            onOpenResult={setServiceClient}
            onConfirmedChange={updateExportSelection}
          />
          <ScheduleTable
            title="Просроченные ТО"
            titleId="overdue-title"
            clients={overdueClients}
            emptyText="Просроченных обслуживаний нет."
            busyClientId={busyClientId}
            onSave={saveSchedule}
            onOpenResult={setServiceClient}
            onConfirmedChange={updateExportSelection}
          />
        </>
      ) : null}
      {serviceClient && (
        <ServiceResultDialog
          client={serviceClient}
          key={serviceClient.id}
          onClose={() => setServiceClient(null)}
          onSave={completeService}
          saving={busyClientId === serviceClient.id}
        />
      )}
    </main>
  );
}
