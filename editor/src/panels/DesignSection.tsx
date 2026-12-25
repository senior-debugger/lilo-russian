import { useState } from "react";
import { useStore } from "zustand";
import { PLACEMENT_GUIDES, rotateHoop } from "@lilo/engine/light";
import { fmtMm, fmtSize } from "../hoops/format";
import { pickFor, useCustomHoops, useHoop } from "../hoops/autoPick";
import { useEditor } from "../state/store";
import { defaultThread, findThread } from "../state/editorStore";
import { hoopViewStore, setHoopView } from "../state/hoopViewStore";
import { rememberHoop } from "../state/hoopStore";
import { Hint } from "../guide/Hint";
import { Section, Toggle } from "./controls";
import { ThreadPicker } from "./ThreadPicker";

/** Ask the canvas for Actual size (it owns the view). */
export const ACTUAL_SIZE_EVENT = "lilo:actual-size";

/**
 * The hoop: one button that names it and opens the picker (brand, machine, hoop, search, recents, your
 * own). The roomy version, in the panel, adds the quick actions and what the canvas draws around it.
 */
export function HoopSelect({ compact = false }: { compact?: boolean } = {}) {
  const { state, actions } = useEditor();
  const hoop = useHoop();
  const custom = useCustomHoops();
  const view = useStore(hoopViewStore);
  const [note, setNote] = useState<string | null>(null);

  const smallest = () => {
    const r = pickFor(state.design, hoop, custom);
    if (!r) return setNote("Сначала нарисуйте или оцифруйте дизайн.");
    if (r.kind === "fit") {
      actions.setHoop(r.hoop);
      rememberHoop(r.hoop);
      return setNote(`${r.hoop.name}${r.rotated ? " (повёрнуты)" : ""} — наименьшие подходящие пяльцы.`);
    }
    const o = r.overflowMm;
    setNote(`Нужна перенаскивка: ${r.closest?.name ?? "нет пялец"} — ${[o.x > 0.05 ? `на ${fmtMm(o.x)} уже` : null, o.y > 0.05 ? `на ${fmtMm(o.y)} ниже` : null].filter(Boolean).join(" и ")}.`);
  };

  return (
    <div className={`hoop-select${compact ? " compact" : ""}`}>
      <button className="hoop-button" onClick={() => setHoopView({ pickerOpen: true })} aria-label={`Пяльцы: ${hoop.name}, ${fmtSize(hoop)}. Изменить`} title="Выбрать пяльцы" data-tour={compact ? "hoop-chip" : undefined}>
        <span className="hoop-button-icon" aria-hidden="true" data-shape={hoop.shape ?? "rect"} />
        <span className="hoop-button-name">{hoop.name}</span>
        {!compact && <span className="muted small">{fmtSize(hoop)}</span>}
      </button>
      {!compact && <Hint id="hoop.chip" />}
      {!compact && (
        <>
          <div className="button-row">
            <button onClick={smallest}>Меньшие подходящие пяльцы</button>
            <button onClick={() => actions.setHoop(rotateHoop(hoop))} title="Поменять ширину и высоту">
              Повернуть 90°
            </button>
            <button onClick={() => setHoopView({ customEditor: { id: null } })}>Добавить свои…</button>
          </div>
          <div className="hint-strip" aria-label="Подсказки по пяльцам">
            <span>
              Меньшие пяльцы <Hint id="hoop.smallest-hoop-that-fits" />
            </span>
            <span>
              Повернуть 90° <Hint id="hoop.swap" />
            </span>
            <span>
              Свои пяльцы <Hint id="hoop.add-own" />
            </span>
          </div>
          {note && (
            <p className="small" role="status">
              {note}
            </p>
          )}
          <Toggle label="Показать рамку пялец" checked={view.showFrame} onChange={(v) => setHoopView({ showFrame: v })} help="Рамка и зажим вокруг зоны вышивки, как у настоящих пялец." />
          <Toggle label="Показать безопасное поле" checked={view.showSafeArea} onChange={(v) => setHoopView({ showSafeArea: v })} help="Пунктир на 5 мм внутри зоны вышивки. Ближе к краю — рядом с лапкой и рамкой." />
          <Toggle label="Показать линейки" checked={view.showRulers} onChange={(v) => setHoopView({ showRulers: v })} help="Линейки сверху и слева на холсте. Перетащите с линейки, чтобы вытянуть направляющую." />
          <label className="field-line">
            <span className="field-label">
              Шаблон размещения <Hint id="hoop.placement-guide" />
            </span>
            <select aria-label="Шаблон размещения" value={view.placementId ?? ""} onChange={(e) => setHoopView({ placementId: e.target.value || null })}>
              <option value="">Нет</option>
              {PLACEMENT_GUIDES.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
          <div className="hint-strip" aria-label="Подсказки реального размера">
            <span>
              Реальный размер <Hint id="hoop.actual-size" />
            </span>
            <span>
              Калибровка экрана <Hint id="hoop.calibrate-screen" />
            </span>
          </div>
          <div className="button-row">
            <button onClick={() => window.dispatchEvent(new Event(ACTUAL_SIZE_EVENT))} title="Показать дизайн в реальном размере на этом экране (⌘0)">
              Реальный размер <kbd>⌘0</kbd>
            </button>
            <button onClick={() => setHoopView({ calibrationOpen: true })}>Калибровка экрана…</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Shown in the left panel when nothing is selected. */
export function DesignSection() {
  const { state, actions } = useEditor();
  const [pick, setPick] = useState(false);
  const t = (state.threadId && (state.design?.threads.find((x) => x.id === state.threadId) ?? findThread(state.threadId))) || state.design?.threads[0] || defaultThread();
  return (
    <>
      <Section title="Пяльцы" help="Зона вышивки машины. Фигуры снаружи не прошиваются. Выберите из списка или добавьте свои." id="hoop">
        <HoopSelect />
      </Section>
      <Section title="Цвет рисования" help="Новые фигуры рисуются этой нитью. Выделите фигуру, чтобы сменить её цвет." id="drawing-colour">
        <button className="colour-current" onClick={() => setPick((v) => !v)} aria-expanded={pick}>
          <span className="swatch" style={{ background: t.hex }} aria-hidden="true" />
          <span>
            {t.brand} {t.code} {t.name}
          </span>
        </button>
        {pick && (
          <ThreadPicker
            current={t.id}
            onPick={(th) => {
              actions.setThread(th.id);
              setPick(false);
            }}
          />
        )}
      </Section>
    </>
  );
}
