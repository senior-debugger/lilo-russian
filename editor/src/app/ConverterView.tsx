import { useState } from "react";
import { FORMATS, READABLE_EXTENSIONS } from "@lilo/engine/light";
import { useEngine } from "../engine/context";
import { getPlatform } from "../platform";
import { CONVERTER_EXTENSIONS, targetsFor, type ConvTarget } from "../state/converter";
import { converter, useConverter, type ConvItem } from "../state/converterStore";
import { toEngineOptions } from "../state/editorStore";
import { useProject } from "../project/ProjectProvider";
import { useEditor } from "../state/store";
import { useApp } from "./AppContext";

const TARGET_ORDER: ConvTarget[] = ["pes", "dst", "jef", "vp3", "exp", "xxx", "u01", "pec", "hus", "vip", "tbf", "gcode", "svg"];
const targetLabel = (t: ConvTarget) => (t === "svg" ? "SVG (трассировка)" : (FORMATS.find((f) => f.ext === t)?.label ?? t.toUpperCase()));
const sizeLabel = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/**
 * Converter: drop embroidery files or pictures, choose the formats you want, convert, save. Pictures
 * are digitized with the editor's current Auto digitize settings; "PNG to SVG" saves the trace.
 */
export function ConverterView() {
  const engine = useEngine();
  const { state } = useEditor();
  const project = useProject();
  const app = useApp();
  const { items, targets, running } = useConverter();
  const [over, setOver] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const offered = new Set(items.flatMap((i) => targetsFor(i.kind, i.name)));
  const shown = TARGET_ORDER.filter((t) => items.length === 0 || offered.has(t));
  const outputs = items.flatMap((i) => i.outputs.map((o) => ({ ...o, from: i.name })));
  const ready = items.some((i) => i.kind !== "unknown") && targets.some((t) => offered.has(t)) && !running;

  const read = async (files: File[]) => converter.add(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))));
  const pick = async () => {
    try {
      converter.add(await getPlatform().openFiles({ extensions: CONVERTER_EXTENSIONS }));
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : String(e) });
    }
  };
  const saveAll = async () => {
    try {
      const where = await getPlatform().saveFilesToFolder(outputs.map((o) => ({ name: o.name, bytes: o.bytes })));
      if (where) setMessage({ kind: "ok", text: `Сохранено файлов: ${outputs.length} → ${where}.` });
    } catch (e) {
      setMessage({ kind: "error", text: `Не удалось сохранить: ${e instanceof Error ? e.message : String(e)}` });
    }
  };
  const saveOne = async (name: string, bytes: Uint8Array) => {
    try {
      const where = await getPlatform().saveFile(name, bytes);
      if (where) setMessage({ kind: "ok", text: `Сохранено: ${where}` });
    } catch (e) {
      setMessage({ kind: "error", text: `Не удалось сохранить: ${e instanceof Error ? e.message : String(e)}` });
    }
  };
  const openInEditor = async (item: ConvItem) => {
    // the same path as Open… and a drop on the editor: a new project, or a new layer when a design is open
    const ok = await project.addStitchFile({ name: item.name, bytes: item.bytes });
    if (ok) app.go("editor");
    else setMessage({ kind: "error", text: project.store.getState().notice?.text ?? "Lilo не удалось открыть этот файл." });
  };

  return (
    <div className="screen converter" aria-label="Конвертер">
      <header className="screen-head">
        <h1>Конвертер</h1>
        <p className="muted">Смените формат файла вышивки или превратите изображение в стежки или SVG-трассировку.</p>
      </header>

      <div
        className={`dropzone${over ? " over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void read([...e.dataTransfer.files]);
        }}
      >
        <p className="dropzone-title">Перетащите файлы сюда</p>
        <p className="muted small">{READABLE_EXTENSIONS.map((e) => e.toUpperCase()).join(", ")}, or PNG, JPG, WEBP, SVG</p>
        <button className="primary" onClick={() => void pick()}>
          Выбрать файлы…
        </button>
      </div>

      {items.length > 0 && (
        <>
          <ul className="conv-list" aria-label="Файлы для конвертации">
            {items.map((i) => (
              <li key={i.id} className={`conv-row ${i.status}`}>
                <div className="conv-main">
                  <strong title={i.name}>{i.name}</strong>
                  <span className="muted small">
                    {i.kind === "embroidery" ? "файл вышивки" : i.kind === "image" ? "изображение (будет оцифровано)" : "не поддерживается"} · {sizeLabel(i.bytes.length)}
                  </span>
                  {i.status === "working" && (
                    <span className="small" role="status">
                      Конвертация…
                    </span>
                  )}
                  {i.status === "error" && (
                    <span className="error small" role="alert">
                      {i.error}
                    </span>
                  )}
                  {i.status === "done" && <span className="small ok">Готово: {i.outputs.map((o) => o.name).join(", ") || "нечего создать в выбранных форматах"}</span>}
                </div>
                {i.kind === "embroidery" && (
                  <button onClick={() => void openInEditor(i)} title="Добавить стежки в редактор">
                    Открыть в редакторе
                  </button>
                )}
                <button className="icon" aria-label={`Remove ${i.name}`} onClick={() => converter.remove(i.id)}>
                  ✕
                </button>
              </li>
            ))}
          </ul>

          <fieldset className="conv-targets">
            <legend>Преобразовать в</legend>
            {shown.map((t) => (
              <label key={t} className="check">
                <input type="checkbox" checked={targets.includes(t)} onChange={() => converter.toggleTarget(t)} /> {t === "svg" ? "SVG (трассировка)" : `${t.toUpperCase()} · ${targetLabel(t)}`}
              </label>
            ))}
          </fieldset>
          {items.some((i) => i.kind === "image") && (
            <p className="muted small">Оцифровка с настройками авто-оцифровки в редакторе ({state.options.colors} цветов, {state.options.catalogueId.replace(/-/g, " ")}).</p>
          )}

          <div className="button-row">
            <button className="primary" disabled={!ready} onClick={() => void converter.run(engine, toEngineOptions(state.options))}>
              {running ? "Конвертация…" : "Convert"}
            </button>
            <button onClick={converter.clear} disabled={running}>
              Очистить список
            </button>
          </div>
        </>
      )}

      {message && (
        <p className={message.kind === "error" ? "error" : "muted"} role={message.kind === "error" ? "alert" : "status"}>
          {message.text}
        </p>
      )}

      {outputs.length > 0 && (
        <section aria-label="Результаты">
          <h2>Результаты</h2>
          <ul className="conv-list">
            {outputs.map((o) => (
              <li key={`${o.from}|${o.name}`} className="conv-row done">
                <div className="conv-main">
                  <strong>{o.name}</strong>
                  <span className="muted small">
                    from {o.from} · {sizeLabel(o.bytes.length)}
                  </span>
                  {o.warnings.length > 0 && (
                    <ul className="warnings" aria-label={`Warnings for ${o.name}`}>
                      {o.warnings.map((w, k) => (
                        <li key={k}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <button onClick={() => void saveOne(o.name, o.bytes)}>Save…</button>
              </li>
            ))}
          </ul>
          <button className="primary" onClick={() => void saveAll()}>
            Сохранить всё в папку…
          </button>
        </section>
      )}
    </div>
  );
}
