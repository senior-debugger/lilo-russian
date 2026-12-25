import "./updates.css";
import { Section } from "../link/components/ui";
import { useOptionalUpdates, useUpdateState, type Updates } from "./updates";

/** Settings > Updates: the automatic-check switch and "Проверить обновления сейчас". */
export function UpdatesSection({ version }: { version?: string }) {
  const updates = useOptionalUpdates();
  return updates ? <Inner updates={updates} version={version} /> : null;
}

function Inner({ updates, version }: { updates: Updates; version?: string }) {
  const status = useUpdateState(updates, (s) => s.status);
  const update = useUpdateState(updates, (s) => s.update);
  const error = useUpdateState(updates, (s) => s.error);
  const unavailable = useUpdateState(updates, (s) => s.unavailable);
  const auto = useUpdateState(updates, (s) => s.autoCheck);
  const installing = useUpdateState(updates, (s) => s.installing);

  let message: string | null = null;
  if (status === "checking") message = "Проверка обновлений…";
  else if (status === "error") message = `Не удалось проверить обновления: ${error ?? "неизвестная ошибка"}`;
  else if (status === "unavailable") message = unavailable;
  else if (update) message = `Доступна Lilo ${update.version}.`;
  else if (status === "up-to-date") message = "У вас актуальная версия Lilo.";

  return (
    <Section title="Обновления">
      {version && <p className="dim">У вас Lilo {version}.</p>}
      <label className="update-auto">
        <input type="checkbox" checked={auto} onChange={(e) => updates.setAutoCheck(e.target.checked)} />
        Automatically check for updates
      </label>
      <div className="update-check-row">
        <button type="button" onClick={() => void updates.checkNow()} disabled={status === "checking" || installing}>
          Проверить обновления сейчас
        </button>
        {update && (
          <button type="button" className="primary" onClick={() => void updates.install()} disabled={installing}>
            Установить и перезапустить
          </button>
        )}
        {message && (
          <span className={status === "error" ? "update-check-msg update-banner-error" : "update-check-msg"} role="status">
            {message}
          </span>
        )}
      </div>
    </Section>
  );
}
