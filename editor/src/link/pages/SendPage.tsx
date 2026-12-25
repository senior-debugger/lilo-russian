/**
 * Send page: pick the target machine, pick a design file, check the
 * machine's storage, send, and watch the upload queue with live progress.
 *
 * The target picker writes the same shared selection the Machines page
 * uses, so choosing a machine in either place keeps both in sync.
 */

import { useEffect, useRef, useState } from "react";
import type { JobRecord, MachinesResponse, MachineStatus } from "../api/types";
import { useBridge } from "../hooks/useBridge";
import { usePolling } from "../hooks/usePolling";
import {
  EmptyState,
  ErrorNote,
  Pill,
  ProgressBar,
  Section,
} from "../components/ui";
import { formatBytes, formatTime, machineLabel } from "../lib/format";

export function SendPage() {
  const { client, selectedIp, setSelectedIp } = useBridge();

  const machines = usePolling<MachinesResponse>(
    client ? () => client.machines() : null,
    5000,
  );
  const machineStatus = usePolling<MachineStatus>(
    client && selectedIp ? () => client.machineStatus(selectedIp) : null,
    10000,
    selectedIp,
  );
  const jobs = usePolling<JobRecord[]>(
    client ? () => client.jobs() : null,
    1000,
  );

  // Saved machines first, then discovered ones not already saved.
  const saved = machines.data?.saved ?? [];
  const targets = [
    ...saved.map((m) => ({
      ip: m.ip,
      label: machineLabel({ nickname: m.nickname, ip: m.ip }),
    })),
    ...(machines.data?.discovered ?? [])
      .filter((d) => !saved.some((s) => s.ip === d.info.identity.ip))
      .map((d) => ({
        ip: d.info.identity.ip,
        label: machineLabel({
          name: d.info.identity.name,
          ip: d.info.identity.ip,
        }),
      })),
  ];

  // The single-machine household shouldn't need a click: default to the
  // first known machine. Never auto-clear — a briefly-offline machine keeps
  // its selection and shows its status error instead.
  const firstIp = targets[0]?.ip ?? null;
  useEffect(() => {
    if (!selectedIp && firstIp) setSelectedIp(firstIp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIp, firstIp]);

  // Follow a saved serial when discovery finds its new address.
  useEffect(() => {
    const moved = saved.find((m) => m.previousIps?.includes(selectedIp ?? ""));
    if (moved && !saved.some((m) => m.ip === selectedIp))
      setSelectedIp(moved.ip);
  }, [saved, selectedIp, setSelectedIp]);

  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    label: string;
    run: () => Promise<void>;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [sending, setSending] = useState(false);

  if (!client) return null;

  const send = async (overwrite = false) => {
    if (!file || !selectedIp || !machineStatus.data) return;
    if (
      !overwrite &&
      machineStatus.data.info.capabilities.overwritesByName &&
      machineStatus.data.storage.files.some(
        (n) => n.toLowerCase() === file.name.toLowerCase(),
      )
    ) {
      setConfirmAction({
        label: `Заменить ${file.name} на устройстве?`,
        run: () => send(true),
      });
      return;
    }
    setSendError(null);
    setSending(true);
    try {
      await client.send(
        selectedIp,
        file.name,
        await file.arrayBuffer(),
        machineStatus.data.info.identity,
        overwrite,
      );
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await jobs.refresh();
    } catch (e) {
      setSendError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const storage = machineStatus.data?.storage;
  const info = machineStatus.data?.info;

  return (
    <div className="page">
      {confirmAction && (
        <div
          className="confirmation"
          role="alertdialog"
          aria-label="Подтвердить действие с устройством"
        >
          <p>{confirmAction.label}</p>
          <button disabled={actionBusy} onClick={() => setConfirmAction(null)}>
            Отмена
          </button>{" "}
          <button
            className="danger"
            disabled={actionBusy}
            onClick={async () => {
              setActionBusy(true);
              try {
                await confirmAction.run();
                setConfirmAction(null);
              } catch (e) {
                setSendError(e instanceof Error ? e.message : String(e));
              } finally {
                setActionBusy(false);
              }
            }}
          >
            {actionBusy ? "Выполняется…" : "Подтвердить"}
          </button>
        </div>
      )}
      <Section title="Целевая машина">
        {targets.length === 0 && !selectedIp ? (
          <EmptyState>
            Машины не найдены — выполните сканирование на странице «Машины».
          </EmptyState>
        ) : (
          <select
            className="machine-select"
            value={selectedIp ?? ""}
            onChange={(e) => setSelectedIp(e.target.value || null)}
          >
            {/* Keep a vanished-but-selected machine choosable rather than
                silently retargeting the send. */}
            {selectedIp && !targets.some((t) => t.ip === selectedIp) && (
              <option value={selectedIp}>
                {selectedIp} (сейчас не видна)
              </option>
            )}
            {targets.map((t) => (
              <option key={t.ip} value={t.ip}>
                {t.label}
              </option>
            ))}
          </select>
        )}
        {!selectedIp ? null : machineStatus.error ? (
          <ErrorNote>
            {selectedIp}: {machineStatus.error}
          </ErrorNote>
        ) : !machineStatus.data ? (
          <EmptyState>Подключение к {selectedIp}…</EmptyState>
        ) : (
          <>
            <div className="target-header">
              <strong>
                {info?.identity.name ?? info?.identity.model} · {selectedIp}
              </strong>
              <Pill tone="ok">в сети</Pill>
            </div>
            {storage && (
              <>
                <div className="storage-line">
                  <span>
                    Память: занято {formatBytes(storage.usedBytes)} из{" "}
                    {formatBytes(storage.totalBytes)}
                  </span>
                  <span className="dim">
                    свободно {formatBytes(storage.freeBytes)}
                  </span>
                </div>
                <ProgressBar
                  value={storage.usedBytes}
                  max={storage.totalBytes}
                />
              </>
            )}
          </>
        )}
      </Section>

      <Section title="Отправить дизайн">
        {sendError && <ErrorNote>{sendError}</ErrorNote>}
        <div className="send-controls">
          <input
            ref={fileInput}
            type="file"
            accept={
              info?.capabilities.formats.map((f) => `.${f}`).join(",") ||
              undefined
            }
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button
            className="primary"
            onClick={() => void send()}
            disabled={!file || !selectedIp || !machineStatus.data || sending}
          >
            {sending ? "В очереди…" : "Отправить на машину"}
          </button>
        </div>
        {file && (
          <p className="dim">
            {file.name} · {formatBytes(file.size)}
          </p>
        )}
      </Section>

      <Section title="Очередь загрузки">
        {!jobs.data || jobs.data.length === 0 ? (
          <EmptyState>Ещё ничего не отправляли.</EmptyState>
        ) : (
          <ul className="job-list">
            {jobs.data.map((job) => (
              <li key={job.id} className="job-row">
                <div className="job-line">
                  <span className="job-name">{job.filename}</span>
                  <span className="dim">→ {job.ip}</span>
                  <JobStatePill job={job} />
                  <span className="dim job-time">
                    {formatTime(job.createdAtMs)}
                  </span>
                </div>
                {job.state === "uploading" && (
                  <ProgressBar value={job.sentBytes} max={job.totalBytes} />
                )}
                {job.state === "done" && job.storedAs && (
                  <p className="dim">На машине сохранено как {job.storedAs}</p>
                )}
                {(job.state === "failed" ||
                  job.state === "needs_reconciliation") &&
                  job.error && <p className="job-error">{job.error}</p>}
                {(job.state === "queued" || job.state === "waiting") && (
                  <button
                    onClick={() => {
                      void client
                        .cancelJob(job.id)
                        .then(() => jobs.refresh())
                        .catch((e) => setSendError(String(e)));
                    }}
                  >
                    Отменить передачу
                  </button>
                )}
                {job.state === "needs_reconciliation" && (
                  <div>
                    <p>
                      Проверьте файл на устройстве перед продолжением. Повторно
                      эта передача не отправится автоматически.
                    </p>
                    <button
                      onClick={() =>
                        setConfirmAction({
                          label:
                            "Подтвердить: вы проверили устройство и файл дошёл?",
                          run: async () => {
                            await client.resolveJob(job.id, true);
                            await jobs.refresh();
                          },
                        })
                      }
                    >
                      Файл дошёл
                    </button>{" "}
                    <button
                      onClick={() =>
                        setConfirmAction({
                          label:
                            "Подтвердить: вы проверили устройство и файл не дошёл?",
                          run: async () => {
                            await client.resolveJob(job.id, false);
                            await jobs.refresh();
                          },
                        })
                      }
                    >
                      Файл не дошёл
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function JobStatePill({ job }: { job: JobRecord }) {
  switch (job.state) {
    case "waiting":
      return <Pill tone="warn">ожидание устройства</Pill>;
    case "cancelled":
      return <Pill tone="muted">отменено</Pill>;
    case "needs_reconciliation":
      return <Pill tone="warn">проверьте устройство</Pill>;
    case "queued":
      return <Pill tone="muted">в очереди</Pill>;
    case "uploading":
      return (
        <Pill tone="warn">
          загрузка · {formatBytes(job.sentBytes)} /{" "}
          {formatBytes(job.totalBytes)}
        </Pill>
      );
    case "done":
      return <Pill tone="ok">готово</Pill>;
    case "failed":
      return <Pill tone="err">ошибка</Pill>;
  }
}
