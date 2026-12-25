/**
 * Settings page: pairing (API endpoint + token for local tools), CORS origin
 * allowlist, and bridge health.
 */

import { useEffect, useState } from "react";
import type { Settings } from "../api/types";
import { useBridge } from "../hooks/useBridge";
import { ErrorNote, Pill, Section } from "../components/ui";
import { UpdatesSection } from "../../updates/UpdatesSection";

export function SettingsPage() {
  const { client } = useBridge();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [origins, setOrigins] = useState("");
  const [tokenVisible, setTokenVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    client
      .settings()
      .then((s) => {
        setSettings(s);
        setOrigins(s.allowedOrigins.join("\n"));
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [client]);

  if (!client) return null;

  const health = client.info;

  const copyToken = async () => {
    if (!settings) return;
    await navigator.clipboard.writeText(settings.apiToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const saveOrigins = async () => {
    setSaveState("idle");
    setError(null);
    try {
      const list = origins
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      await client.updateSettings(list);
      setSaveState("saved");
      setTimeout(() => setSaveState("idle"), 1500);
    } catch (e) {
      setSaveState("error");
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="page">
      {error && <ErrorNote>{error}</ErrorNote>}

      <Section title="Локальные передачи">
        <p>
          На странице «Машины» найдите Brother по Wi‑Fi, затем на «Отправка» передайте
          дизайн с этого компьютера. Аккаунт не нужен.
        </p>
        <dl className="kv">
          <dt>Локальный сервис</dt>
          <dd>
            {health.serverRunning ? (
              <Pill tone="ok">работает</Pill>
            ) : (
              <Pill tone="err">
                остановлен{health.serverError ? ` — ${health.serverError}` : ""}
              </Pill>
            )}
          </dd>
          <dt>Версия</dt>
          <dd>{health.version}</dd>
        </dl>
      </Section>

      <UpdatesSection version={health.version} />

      <details>
        <summary>Расширенные настройки подключения</summary>
        <p className="dim">Локальный API: http://127.0.0.1:{health.port}</p>
        <Section title="Токен сопряжения вручную">
          <p className="dim">
            Для интеграций без диалога сопряжения этот токен даёт доступ к машинам.
            Храните его в секрете.
          </p>
          <div className="token-row">
            <code className="token">
              {settings
                ? tokenVisible
                  ? settings.apiToken
                  : "•".repeat(32)
                : "загрузка…"}
            </code>
            <button onClick={() => setTokenVisible((v) => !v)}>
              {tokenVisible ? "Скрыть" : "Показать"}
            </button>
            <button onClick={copyToken} disabled={!settings}>
              {copied ? "Скопировано!" : "Копировать"}
            </button>
          </div>
        </Section>

        <Section title="Разрешённые веб-источники">
          <p className="dim">
            Страницы браузера могут обращаться к мосту только с этих источников (по одному
            в строке, напр. <code>https://example.com</code>). Это приложение и dev‑сервер Vite
            всегда разрешены.
          </p>
          <textarea
            rows={4}
            value={origins}
            onChange={(e) => setOrigins(e.target.value)}
            placeholder="https://example.com"
            spellCheck={false}
          />
          <div>
            <button className="primary" onClick={saveOrigins}>
              {saveState === "saved" ? "Сохранено ✓" : "Сохранить источники"}
            </button>
          </div>
        </Section>
      </details>
    </div>
  );
}
