import { useMemo, useState } from "react";
import { DEFAULT_FILL_PARAMS, patternInfo, type FillParams, type RunParams, type RunType } from "@lilo/engine/light";
import { useEditor } from "../state/store";
import { Hint } from "../guide/Hint";
import { Field, rowsHint, Section, Segmented, Toggle } from "./controls";
import { PatternPicker } from "./PatternPicker";
import { RUN_TYPES, RUN_WIDTH_DEFAULT } from "./SettingsPanel";
import { ThreadPicker } from "./ThreadPicker";

const runTypeOf = (p: RunParams): RunType => p.type ?? (p.repeats === 3 ? "triple" : "single");

/**
 * Left panel for the Click to stitch tool (spec 4.3). The trace of the picture you opened is already
 * split into regions; choose how a region should be sewn here, then click regions on the canvas.
 * Each click is one undo step. Uses the same controls as the settings panel.
 */
export function ClickStitchPanel({ onOpen }: { onOpen: () => void }) {
  const { state, actions } = useEditor();
  const { trace, stitchSettings: st, pendingRegions, regionObjects, design } = state;
  const [pickColour, setPickColour] = useState(false);

  const done = useMemo(() => {
    const have = new Set(design?.objects.map((o) => o.id));
    return Object.values(regionObjects).filter((ids) => ids.length > 0 && ids.every((i) => have.has(i))).length;
  }, [design, regionObjects]);

  if (!trace) {
    return (
      <aside className="panel panel-left" aria-label="Щелчок для стежка">
        <h2>Щелчок для стежка</h2>
        <p className="muted">Сначала откройте картинку. Lilo обведёт области, затем щёлкайте те, что нужно прошить.</p>
        <button className="primary" onClick={onOpen}>
          Открыть изображение…
        </button>
        <button onClick={() => actions.setTool("select")}>К выделению</button>
      </aside>
    );
  }

  const fill: FillParams = { ...DEFAULT_FILL_PARAMS, ...st.fill };
  const run = st.run;
  const type = runTypeOf(run);
  const info = patternInfo(fill.pattern);
  const editFill = (fn: (p: FillParams) => void) => {
    const p = { ...fill };
    fn(p);
    actions.setStitchSettings({ fill: p });
  };
  const editRun = (fn: (p: RunParams) => void) => {
    const p = { ...run };
    fn(p);
    actions.setStitchSettings({ run: p });
  };

  return (
    <aside className="panel panel-left" aria-label="Щелчок для стежка">
      <h2>Щелчок для стежка</h2>
      <p className="muted small">
        В трассировке {trace.regions.length} област{trace.regions.length === 1 ? "ь" : trace.regions.length >= 2 && trace.regions.length <= 4 ? "и" : "ей"}, вы прошили {done}. Щёлкните область. Shift+щелчок — несколько; Enter — вместе. Esc — выход.
      </p>

      <Section title="Стиль" help="Заливка — вся область. Контур — только край (и края отверстий) линией." id="cs-style">
        <Segmented
          label="Стиль области"
          value={st.style}
          options={[
            { id: "fill", label: "Заливка", help: "Вышить всю область." },
            { id: "outline", label: "Контур", help: "Вышить только край." },
          ]}
          onChange={(v) => actions.setStitchSettings({ style: v })}
        />
      </Section>

      <Section title="Цвет" help="По умолчанию каждая область — нитью по цвету изображения. Одна нить заменяет это для всех щелчков." id="cs-colour">
        <Segmented
          label="Цвет области"
          value={st.thread ? "thread" : "image"}
          options={[
            { id: "image", label: "С изображения" },
            { id: "thread", label: "Одна нить" },
          ]}
          onChange={(v) => {
            if (v === "image") actions.setStitchSettings({ thread: undefined });
            else setPickColour(true);
          }}
        />
        {st.thread && (
          <button className="colour-current" onClick={() => setPickColour((v) => !v)} aria-expanded={pickColour}>
            <span className="swatch" style={{ background: st.thread.hex }} aria-hidden="true" />
            <span>
              {st.thread.brand} {st.thread.code} {st.thread.name}
            </span>
          </button>
        )}
        {pickColour && (
          <ThreadPicker
            current={st.thread?.id}
            onPick={(t) => {
              actions.setStitchSettings({ thread: t });
              setPickColour(false);
            }}
          />
        )}
      </Section>

      {st.style === "fill" ? (
        <>
          <Section title="Узор заливки" id="cs-pattern">
            <PatternPicker
              value={fill.pattern ?? "tatami"}
              onPick={(pid) =>
                editFill((q) => {
                  q.pattern = pid;
                  q.angleDeg = patternInfo(pid).defaultAngleDeg;
                  delete q.patternParams;
                  if (!patternInfo(pid).gradient) delete q.gradient;
                })
              }
            />
            <p className="muted small">{info.help}</p>
          </Section>
          <Section title="Параметры стежков" id="cs-stitching">
            <Field label="Угол" value={fill.angleDeg} min={-180} max={180} step={1} unit="°" onChange={(v) => editFill((q) => void (q.angleDeg = v))} />
            <Field label="Интервал рядов" value={fill.rowSpacingMm} min={0.2} max={2} step={0.05} unit="mm" hint={rowsHint(fill.rowSpacingMm)} onChange={(v) => editFill((q) => void (q.rowSpacingMm = Math.max(0.1, v)))} />
            <Field label="Длина стежка" value={fill.stitchLengthMm} min={1} max={8} step={0.1} unit="mm" onChange={(v) => editFill((q) => void (q.stitchLengthMm = Math.max(0.5, v)))} />
            <Field label="Компенсация стягивания" value={fill.pullCompMm} min={0} max={1} step={0.05} unit="mm" onChange={(v) => editFill((q) => void (q.pullCompMm = v))} />
            <Toggle label="Подложка" checked={fill.underlay} onChange={(v) => editFill((q) => void (q.underlay = v))} help="Один лёгкий проход перпендикулярно заливке." />
            <Toggle label="Контур по краю" checked={fill.edgeRun !== false} onChange={(v) => editFill((q) => void (q.edgeRun = v))} help="Беговой контур по краю после заливки — ровная граница." />
          </Section>
        </>
      ) : (
        <Section title="Тип контура" id="cs-run">
          <div className="type-grid" role="listbox" aria-label="Тип контура">
            {RUN_TYPES.filter((t) => t.id !== "manual").map((t) => (
              <button
                key={t.id}
                role="option"
                aria-selected={type === t.id}
                className={type === t.id ? "active" : ""}
                title={t.help}
                onClick={() =>
                  editRun((q) => {
                    q.type = t.id;
                    q.repeats = t.id === "triple" ? 3 : 1;
                    q.widthMm = RUN_WIDTH_DEFAULT[t.id] ?? q.widthMm;
                  })
                }
              >
                {t.label}
              </button>
            ))}
          </div>
          <Field label="Длина стежка" value={run.stitchLengthMm} min={0.5} max={8} step={0.1} unit="mm" onChange={(v) => editRun((q) => void (q.stitchLengthMm = Math.max(0.3, v)))} />
          {(type === "satin" || type === "estitch" || type === "doublerope" || type === "triplerope") && (
            <Field label="Ширина" value={run.widthMm ?? RUN_WIDTH_DEFAULT[type] ?? 1} min={0.2} max={12} step={0.1} unit="mm" onChange={(v) => editRun((q) => void (q.widthMm = v))} />
          )}
        </Section>
      )}

      {pendingRegions.length > 0 && (
        <div className="button-row">
          <button className="primary" onClick={actions.stitchPending}>
            Прошить выбранные ({pendingRegions.length})
          </button>
          <button onClick={actions.clearPendingRegions}>Сбросить</button>
          <Hint id="cs.stitch-regions" />
          <Hint id="cs.clear-selection" />
        </div>
      )}

      <h2 className="spaced">Начать с трассировки</h2>
      <p className="muted small">Автоматическая оцифровка ещё в дизайне. Очистите её, чтобы шить только щелчками по областям.</p>
      <button onClick={actions.clearStitches} disabled={(design?.objects.length ?? 0) === 0}>
        Убрать автоматические стежки
      </button>
      <Hint id="cs.clear-stitches" />
      <div className="with-hint">
        <button className="primary wide" onClick={() => actions.setTool("select")}>
          Готово
        </button>
        <Hint id="cs.back" />
      </div>
    </aside>
  );
}
