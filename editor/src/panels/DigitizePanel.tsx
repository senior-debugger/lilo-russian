import { useEffect, useMemo, type ReactNode } from "react";
import type { FabricId, Quality, ThreadWeight } from "@lilo/engine/light";
import { CATALOGUES, FABRICS, FABRIC_IDS, QUALITIES, QUALITY_IDS, THREAD_WEIGHTS, THREAD_WEIGHT_IDS, designBounds, resolveSewingSetup } from "@lilo/engine/light";
import { loadShelf, useShelf } from "../state/shelfStore";
import { useEditor } from "../state/store";
import { useSewing } from "../sewing/useSewing";
import { Hint, HintScope } from "../guide/Hint";
import { Toggle } from "./controls";

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Left panel: import settings and the live palette. Changing any control re-runs the digitizer. */
export function DigitizePanel({ onOpen, children }: { onOpen: () => void; children?: ReactNode }) {
  const { state, actions } = useEditor();
  const { options, source, design, palette, status, sourceAnalysis, stages } = state;
  const usedThreadCount = palette.length || stages.palette.length;
  const sewing = useSewing();
  const working = status.kind === "working";
  const { shelf } = useShelf();
  useEffect(() => void loadShelf(), []);

  // Current artwork size: the finished design if there is one, else the source image's shape.
  const size = useMemo(() => {
    const b = design ? designBounds(design) : null;
    if (b && b.widthMm > 0 && b.heightMm > 0) return { w: b.widthMm, h: b.heightMm };
    if (source && source.width > 0 && source.height > 0) return { w: source.width, h: source.height };
    return null;
  }, [design, source]);
  const aspect = size ? size.w / size.h : 1;

  const widthShown = options.widthMm ?? (design && size ? round1(size.w) : "");
  const heightShown = options.heightMm ?? (design && size ? round1(size.h) : "");

  const setWidth = (v: number) => {
    if (!Number.isFinite(v) || v <= 0) return;
    actions.setOptions(options.aspectLock ? { widthMm: v, heightMm: round1(v / aspect) } : { widthMm: v });
  };
  const setHeight = (v: number) => {
    if (!Number.isFinite(v) || v <= 0) return;
    actions.setOptions(options.aspectLock ? { heightMm: v, widthMm: round1(v * aspect) } : { heightMm: v });
  };

  return (
    <aside className="panel panel-left" aria-label="Настройки" data-tour="settings-panel">
      <HintScope scope="digitize">
      <h2>Авто-оцифровка</h2>

      {sourceAnalysis?.complex && (
        <div className="digitize-banner" role="status">
          <p className="small">
            Похоже на рисунок с тенями и текстурой: авто-оцифровка построит упрощённый постер из нитей, а не копию картинки. Лучше SVG, больше цветов или «Щелчок для стежка»; режим эскиза/фото — в планах.
          </p>
          <p className="muted small">Попробуйте больше цветов (10–12), Premium, фон «Оставить», увеличить размер.</p>
          {options.colors >= 10 && !options.removeBackground && (
            <p className="muted small">Сейчас: до {options.colors} нитей, фон «Оставить»{usedThreadCount > 0 ? ` (в палитре ${usedThreadCount})` : " (после оцифровки покажем фактическое число)"}.</p>
          )}
          <button type="button" className="wide" disabled={working} onClick={() => actions.applyDigitizeRecommendations()}>
            Применить рекомендуемые настройки
          </button>
        </div>
      )}

      <div className="field">
        <button onClick={onOpen} disabled={working}>
          {source ? "Другое изображение…" : "Открыть изображение…"}
        </button>
        <Hint id="digitize.open-image" />
        <span className="muted small">{source ? source.name : "или перетащите PNG / JPG / WEBP / SVG (или PES и др.) на холст"}</span>
      </div>

      <label className="field" data-tour="digitize-colours">
        <span className="field-row">
          Цвета <output>{options.colors}</output> <Hint id="digitize.colours" />
        </span>
        {usedThreadCount > 0 && (
          <span className="muted small">
            Использовано {usedThreadCount} {usedThreadCount === 1 ? "нить" : usedThreadCount < 5 ? "нити" : "нитей"} (лимит {options.colors})
          </span>
        )}
        <input
          type="range"
          min={2}
          max={12}
          step={1}
          value={options.colors}
          aria-label="Число цветов"
          onChange={(e) => actions.setOptions({ colors: Number(e.target.value) })}
        />
      </label>

      <div className="field" data-tour="digitize-size">
        <span className="field-row">
          Размер (мм) <Hint id="digitize.size" /> <Hint id="digitize.lock-aspect" />
        </span>
        <div className="size-row">
          <input
            type="number"
            min={5}
            max={260}
            step={1}
            aria-label="Ширина в миллиметрах"
            placeholder="авто"
            value={widthShown}
            onChange={(e) => setWidth(e.target.valueAsNumber)}
          />
          <span aria-hidden="true">×</span>
          <input
            type="number"
            min={5}
            max={260}
            step={1}
            aria-label="Высота в миллиметрах"
            placeholder="авто"
            value={heightShown}
            onChange={(e) => setHeight(e.target.valueAsNumber)}
          />
        </div>
        <label className="check">
          <input type="checkbox" checked={options.aspectLock} onChange={(e) => actions.setOptions({ aspectLock: e.target.checked })} /> Сохранять пропорции
        </label>
      </div>

      <label className="field">
        <span className="field-row">
          Минимальная область <output>{options.minRegionMm2} mm²</output> <Hint id="digitize.smallest-region" />
        </span>
        <input
          type="range"
          min={0.5}
          max={10}
          step={0.5}
          value={options.minRegionMm2}
          aria-label="Минимальный размер области"
          onChange={(e) => actions.setOptions({ minRegionMm2: Number(e.target.value) })}
        />
      </label>

      <div className="field" role="group" aria-label="Фон">
        <span className="field-row">
          Фон <Hint id="digitize.background" />
        </span>
        <div className="segmented">
          <button className={options.removeBackground ? "active" : ""} aria-pressed={options.removeBackground} onClick={() => actions.setOptions({ removeBackground: true })}>
            Убрать
          </button>
          <button className={!options.removeBackground ? "active" : ""} aria-pressed={!options.removeBackground} onClick={() => actions.setOptions({ removeBackground: false })}>
            Оставить
          </button>
        </div>
      </div>

      <label className="field">
        <span className="field-row">
          Бренд нитей <Hint id="digitize.thread-brand" />
        </span>
        <select value={options.catalogueId} aria-label="Бренд нитей" onChange={(e) => actions.setOptions({ catalogueId: e.target.value })}>
          {CATALOGUES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} ({c.threads.length})
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field-row">
          Качество <Hint id="digitize.quality" />
        </span>
        <select value={sewing.quality} aria-label="Качество" onChange={(e) => actions.setSewing({ quality: e.target.value as Quality })}>
          {QUALITY_IDS.map((q) => (
            <option key={q} value={q}>
              {QUALITIES[q].label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-row">
          Толщина нити <Hint id="digitize.thread-weight" />
        </span>
        <select value={sewing.threadWeight} aria-label="Толщина нити" onChange={(e) => actions.setSewing({ threadWeight: Number(e.target.value) as ThreadWeight })}>
          {THREAD_WEIGHT_IDS.map((w) => (
            <option key={w} value={w}>
              {THREAD_WEIGHTS[w].label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-row">
          Ткань <Hint id="digitize.fabric" />
        </span>
        <select value={sewing.fabric} aria-label="Ткань" onChange={(e) => actions.setSewing({ fabric: e.target.value as FabricId })}>
          {FABRIC_IDS.map((f) => (
            <option key={f} value={f}>
              {FABRICS[f].label}
            </option>
          ))}
        </select>
      </label>
      <p className="muted small" aria-label="Сводка настроек вышивки">
        {resolveSewingSetup(sewing).summary}
      </p>

      <div className="field">
        <Toggle
          label="Использовать мои нити"
          checked={options.useMyThreads}
          onChange={(v) => actions.setOptions({ useMyThreads: v })}
          help="Сначала подбирать цвета по катушкам из «Мои нити». Если полка пуста — бренд выше."
        />
        {options.useMyThreads && (
          <span className="muted small">{shelf.entries.length > 0 ? `Подбор по ${shelf.entries.length} катушк${shelf.entries.length === 1 ? "е" : "ам"} на полке.` : "Полка пуста — используется бренд выше."}</span>
        )}
      </div>

      <div className="with-hint">
        <button className="primary wide" onClick={() => void actions.digitize()} disabled={!source || working}>
          {working ? "Оцифровка…" : "Оцифровать"}
        </button>
        <Hint id="digitize.digitize" />
      </div>
      <div className="with-hint">
      <button className="wide" onClick={() => actions.setTool("clickstitch")} disabled={!state.trace || working} title={state.trace ? "Выберите области трассировки для ручной вышивки" : "Сначала откройте изображение"}>
        Щелчок для стежка…
      </button>
        <Hint id="digitize.click-to-stitch" />
      </div>

      <div className="with-hint">
        <h2 className="spaced">Использованные нити</h2>
        <Hint id="digitize.threads-used" />
      </div>
      {palette.length === 0 ? (
        <p className="muted small">Цвета появятся здесь.</p>
      ) : (
        <ul className="chips" aria-label="Палитра">
          {palette.map((c) => (
            <li key={c.thread.code + c.thread.line} className="chip">
              <span className="swatch" style={{ background: c.thread.hex }} aria-hidden="true" />
              <span className="chip-text">
                <strong>
                  {c.thread.brand} {c.thread.code}
                </strong>{" "}
                {c.thread.name}
              </span>
              {palette.length > 1 && c.share < 1 && <span className="muted small">{Math.round(c.share * 100)}%</span>}
            </li>
          ))}
        </ul>
      )}
      </HintScope>
      {children}
    </aside>
  );
}
