import { useEffect, useMemo, useState } from "react";
import { FORMATS, hiddenLayerIds, isObjectVisible, type FormatExt, type Origin, type PlanStats, type PlanWarning } from "@lilo/engine/light";
import { useEngine } from "../engine/context";
import { BeforeYouSew } from "../sewing/BeforeYouSew";
import { safetyNotes } from "../panels/safety";
import { useModalFocus } from "./useModalFocus";
import { getPlatform } from "../platform";
import { formatDuration } from "../state/player";
import { Hint } from "../guide/Hint";
import { markExported } from "../guide/guideStore";
import { useEditor } from "../state/store";

const H: Origin["h"][] = ["left", "center", "right"];
const V: Origin["v"][] = ["top", "center", "bottom"];

export type ExportFormat = FormatExt | "png";

/** Notes that replace the generic colour line for formats with something more to say. */
const FORMAT_NOTES: Partial<Record<FormatExt, string>> = {
  hus: "Цвета нитей, сопоставленные с ближайшими из 29 Husqvarna.",
  gcode: "Не файл для машины: путь стежков для ЧПУ/плоттеров с паузой на смену цвета.",
};

/** Every format Lilo writes, PES first (the default), then the picture. */
export const EXPORT_CHOICES: { id: ExportFormat; label: string; note: string }[] = [
  ...(["pes", "dst", "jef", "vp3", "exp", "xxx", "u01", "pec", "hus", "vip", "tbf", "gcode"] as const).map((ext) => {
    const f = FORMATS.find((x) => x.ext === ext)!;
    return {
      id: ext as ExportFormat,
      label: f.label,
      note: FORMAT_NOTES[ext] ?? (f.hasColors ? "Сохраняет цвета нитей." : "Без цветов нитей в файле — только смены цвета."),
    };
  }),
  { id: "png", label: "Изображение PNG", note: "Изображение стежков 1600 px, не для машины." },
];

const PNG_SIZE = 1600;
const KNOWN_EXT = new RegExp(`\\.(${[...FORMATS.map((f) => f.ext), "png", "lilo"].join("|")})$`, "i");

/** A safe file stem from a project name. */
export const cleanName = (name: string) => (name.trim() || "design").replace(/[\\/:*?"<>|]+/g, "_").replace(KNOWN_EXT, "");

export interface Prepared {
  bytes: Uint8Array;
  /** The same bytes (the Send dialog sends PES). */
  pes: Uint8Array;
  stats: PlanStats;
  warnings: PlanWarning[];
}

/** Makes the file for a format and origin: from the design, the pixel grid, whatever the dialog is exporting. */
export type Prepare = (format: ExportFormat, origin: Origin, label: string) => Promise<Prepared>;

/** Run `prepare` whenever its inputs change; stale answers are dropped. `deps` are what `prepare` reads. */
export function usePreparedWith(prepare: Prepare, format: ExportFormat, origin: Origin, label: string, deps: readonly unknown[]): { prepared: Prepared | null; error: string | null } {
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setPrepared(null);
    setError(null);
    prepare(format, origin, label)
      .then((p) => alive && setPrepared(p))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format, origin.h, origin.v, label, ...deps]); // by value: a fresh `origin` object each render must not restart it
  return { prepared, error };
}

const prepared = (bytes: Uint8Array, stats: PlanStats, warnings: PlanWarning[]): Prepared => ({ bytes, pes: bytes, stats, warnings });

/** Compute the file for the current design in `format` (re-runs when the design, format or origin changes). */
export function usePrepared(format: ExportFormat, origin: Origin, label: string): { prepared: Prepared | null; error: string | null } {
  const engine = useEngine();
  const { state } = useEditor();
  const design = state.design;
  const planResult = state.planResult;
  return usePreparedWith(
    async (f, o, l) => {
      if (!design) throw new Error("Пока нечего экспортировать.");
      if (f === "png") {
        const bytes = await engine.call("exportImage", design, PNG_SIZE);
        if (!planResult) throw new Error("Идёт расчёт стежков — повторите чуть позже.");
        return prepared(bytes, planResult.stats, planResult.warnings);
      }
      const r = await engine.call("exportFormat", design, f, { origin: o, label: l });
      return prepared(r.bytes, r.stats, r.warnings);
    },
    format,
    origin,
    label,
    [engine, design, format === "png" ? planResult : null],
  );
}

/** PES for the current design (Send uses this). */
export const usePreparedPes = (origin: Origin, label: string) => usePrepared("pes", origin, label);

/** The plan's warnings, then any extra amber notes (stitch settings outside the green band). Neither blocks the export. */
export function WarningList({ warnings, extra = [] }: { warnings: PlanWarning[]; extra?: readonly string[] }) {
  if (warnings.length === 0 && extra.length === 0) return null;
  return (
    <ul className="warnings" aria-label="Предупреждения">
      {warnings.map((w, i) => (
        <li key={i}>{w.message}</li>
      ))}
      {extra.map((t, i) => (
        <li key={`x${i}`}>{t}</li>
      ))}
    </ul>
  );
}

/**
 * Export: pick a format, see the stats, file name, 3x3 origin and validation warnings, then Save. What
 * is exported comes from `prepare` (the design, or the pixel grid); `deps` are what it reads.
 */
export function ExportPanel({
  defaultName,
  objects,
  prepare,
  deps,
  onClose,
  onSaved,
  before,
  notes,
}: {
  defaultName: string;
  /** Shown in the stats. */
  objects: number;
  prepare: Prepare;
  deps: readonly unknown[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  /** Shown under the warnings: the "Before you sew" card (not for pixel art, which has no sewing setup). */
  before?: React.ReactNode;
  /** Extra amber notes listed with the warnings (see `safetyNotes`). */
  notes?: readonly string[];
}) {
  const modal = useModalFocus<HTMLDivElement>();
  const [name, setName] = useState(() => cleanName(defaultName));
  const [format, setFormat] = useState<ExportFormat>("pes");
  const [origin, setOrigin] = useState<Origin>({ h: "center", v: "center" });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const label = cleanName(name);
  const { prepared, error } = usePreparedWith(prepare, format, origin, label, deps);
  const choice = EXPORT_CHOICES.find((c) => c.id === format)!;

  const save = async () => {
    if (!prepared) return;
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await getPlatform().saveFile(`${label}.${format}`, prepared.bytes);
      if (saved) {
        markExported();
        onSaved(`Сохранено: ${saved}`);
        onClose();
      }
    } catch (e) {
      setSaveError(`Ошибка экспорта: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dialog-backdrop" role="presentation">
      <div ref={modal} tabIndex={-1} className="dialog dialog-wide" role="dialog" aria-modal="true" aria-labelledby="export-title" onKeyDown={(e) => e.key === "Escape" && onClose()}>
        <h2 id="export-title">Экспорт</h2>

        <div className="format-list" role="radiogroup" aria-label="Формат файла">
          {EXPORT_CHOICES.map((c) => (
            <button key={c.id} role="radio" aria-checked={format === c.id} className={`format${format === c.id ? " active" : ""}`} onClick={() => setFormat(c.id)} title={c.note}>
              <strong>{c.id.toUpperCase()}</strong>
              <span>{c.label}</span>
            </button>
          ))}
        </div>
        <p className="muted small" role="note">
          {choice.note}
        </p>

        {prepared ? (
          <dl className="stats" aria-label="Статистика экспорта">
            <div><dt>Стежки</dt><dd>{prepared.stats.stitchCount.toLocaleString()}</dd></div>
            <div><dt>Объекты</dt><dd>{objects}</dd></div>
            <div><dt>Смены цвета</dt><dd>{prepared.stats.colorChanges}</dd></div>
            <div><dt>Размер</dt><dd>{prepared.stats.widthMm.toFixed(1)} × {prepared.stats.heightMm.toFixed(1)} mm</dd></div>
            <div><dt>Время</dt><dd>≈ {formatDuration(prepared.stats.estimatedSeconds)}</dd></div>
          </dl>
        ) : (
          !error && <p className="muted" role="status">Подготовка…</p>
        )}
        {error && <p className="error">{error}</p>}
        <div className="hint-strip" aria-label="Справка по экспорту">
          <span>
            File format <Hint id="export.format" />
          </span>
          <span>
            Stats <Hint id="export.stats" />
          </span>
        </div>

        <label className="field">
          <span className="field-row">
            Имя файла <Hint id="export.file-name" />
          </span>
          <span className="name-row">
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Имя файла" />
            <span className="muted">.{format}</span>
          </span>
        </label>

        {format !== "png" && (
          <div className="field" role="radiogroup" aria-label="Точка привязки">
            <span>
              Привязка (точка, вокруг которой шьёт машина) <Hint id="export.origin" />
            </span>
            <div className="origin-grid">
              {V.map((v) =>
                H.map((h) => {
                  const on = origin.h === h && origin.v === v;
                  return (
                    <button
                      key={`${h}-${v}`}
                      role="radio"
                      aria-checked={on}
                      aria-label={`${v} ${h}`.replace("center center", "centre").replace("center", "centre")}
                      className={on ? "active" : ""}
                      onClick={() => setOrigin({ h, v })}
                    >
                      {on ? "●" : "○"}
                    </button>
                  );
                }),
              )}
            </div>
          </div>
        )}

        {prepared && <WarningList warnings={prepared.warnings} extra={notes} />}
        {before}
        {saveError && <p className="error">{saveError}</p>}

        <div className="dialog-actions">
          <span className="spacer" />
          <button onClick={onClose}>Закрыть</button>
          <Hint id="export.save" />
          <button className="primary" onClick={save} disabled={!prepared || saving}>
            Save {format === "png" ? "PNG" : format.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Export the design in the editor. */
export function ExportDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (msg: string) => void }) {
  const engine = useEngine();
  const { state } = useEditor();
  const design = state.design;
  const planResult = state.planResult;
  const notes = useMemo(() => safetyNotes(design), [design]);
  const prepare: Prepare = async (f, o, l) => {
    if (!design) throw new Error("Пока нечего экспортировать.");
    if (f === "png") {
      const bytes = await engine.call("exportImage", design, PNG_SIZE);
      if (!planResult) throw new Error("Идёт расчёт стежков — повторите чуть позже.");
      return prepared(bytes, planResult.stats, planResult.warnings);
    }
    const r = await engine.call("exportFormat", design, f, { origin: o, label: l });
    return prepared(r.bytes, r.stats, r.warnings);
  };
  return (
    <ExportPanel
      defaultName={state.projectName}
      objects={design ? design.objects.filter((o) => isObjectVisible(o, hiddenLayerIds(design))).length : 0}
      prepare={prepare}
      deps={[engine, design, planResult]}
      onClose={onClose}
      onSaved={onSaved}
      before={<BeforeYouSew />}
      notes={notes}
    />
  );
}
