import { useState } from "react";
import {
  DEFAULT_FILL_PARAMS,
  DEFAULT_SATIN_PARAMS,
  patternInfo,
  patternValue,
  type DesignObject,
  type FillObject,
  type FillParams,
  type RunObject,
  type RunType,
  type SatinObject,
  type SatinParams,
  type SatinUnderlay,
} from "@lilo/engine/light";
import { useEditor } from "../state/store";
import { Hint, HintList } from "../guide/Hint";
import { Field, rowsHint, satinHint, Section, Segmented, Toggle } from "./controls";
import { DimensionsSection } from "./DimensionsSection";
import { PatternPicker } from "./PatternPicker";
import { SafeSlider } from "./SafeSlider";
import { ThreadPicker } from "./ThreadPicker";

export const RUN_TYPES: { id: RunType; label: string; help: string }[] = [
  { id: "single", label: "Одиночный", help: "Одна линия стежков — обычный беговой стежок." },
  { id: "triple", label: "Тройной", help: "Стежок вперёд, назад и снова вперёд — плотная линия (бобовый стежок)." },
  { id: "satin", label: "Атлас", help: "Атласная колонка фиксированной ширины вдоль линии." },
  { id: "estitch", label: "E-стежок", help: "Гребешковые стежки от линии — для аппликации и бордюров." },
  { id: "doublerope", label: "Двойная верёвка", help: "Скрученный шнур из двух проходов." },
  { id: "triplerope", label: "Тройная верёвка", help: "Толстый скрученный шнур из трёх проходов." },
  { id: "manual", label: "Ручной", help: "Шить строго по размещённым точкам, по порядку." },
];

export const RUN_WIDTH_DEFAULT: Partial<Record<RunType, number>> = { satin: 2.5, estitch: 3, doublerope: 0.4, triplerope: 0.4 };

const UNDERLAYS: { id: SatinUnderlay; label: string }[] = [
  { id: "none", label: "Нет" },
  { id: "center", label: "Центральный проход" },
  { id: "contour", label: "Контур" },
  { id: "zigzag", label: "Зигзаг" },
  { id: "contour-zigzag", label: "Контур + зигзаг" },
  { id: "center-contour", label: "Центр + контур" },
  { id: "double-zigzag", label: "Двойной зигзаг" },
];

const runTypeOf = (o: RunObject): RunType => o.params.type ?? (o.params.repeats === 3 ? "triple" : "single");

/** Left panel: everything about the selected shapes. Every control edits live; sliders merge into one undo step. */
export function SettingsPanel() {
  const { state, actions } = useEditor();
  const [pickColour, setPickColour] = useState(false);
  const objs = state.design ? state.design.objects.filter((o) => state.selectedIds.includes(o.id)) : [];
  if (objs.length === 0) return null;
  const ids = objs.map((o) => o.id);
  const first = objs[0];
  const fills = objs.filter((o): o is FillObject => o.kind === "fill");
  const runs = objs.filter((o): o is RunObject => o.kind === "run");
  const satins = objs.filter((o): o is SatinObject => o.kind === "satin");
  const thread = state.design?.threads.find((t) => t.id === first.threadId);
  const closedShape = (o: DesignObject) => o.kind === "fill" || (o.kind === "run" && o.geometry.closed && o.params.type !== "manual");
  const canConvert = objs.every(closedShape);
  const locked = objs.every((o) => o.locked);

  const merge = (key: string) => ({ merge: `set:${key}` });
  const done = () => actions.endGroup();
  const editFills = (label: string, key: string, fn: (p: FillParams) => void) =>
    actions.updateObjects(
      fills.map((o) => o.id),
      label,
      (o) => {
        if (o.kind === "fill") fn(o.params);
      },
      merge(key),
    );
  const editRuns = (label: string, key: string, fn: (o: RunObject) => void) =>
    actions.updateObjects(
      runs.map((o) => o.id),
      label,
      (o) => {
        if (o.kind === "run") fn(o);
      },
      merge(key),
    );
  const editSatinParams = (label: string, key: string, fn: (p: Partial<SatinParams>, o: DesignObject) => void) => {
    actions.updateObjects(
      ids,
      label,
      (o) => {
        if (o.kind === "satin") fn(o.params, o);
        else if (o.kind === "run" && runTypeOf(o) === "satin") {
          o.params.satin = { ...o.params.satin };
          fn(o.params.satin, o);
        }
      },
      merge(key),
    );
  };

  return (
    <aside className="panel panel-left" aria-label="Настройки" data-tour="settings-panel">
      <h2>{objs.length > 1 ? `${objs.length} ${objs.length >= 2 && objs.length <= 4 ? "фигуры" : "фигур"}` : first.name}</h2>
      {locked && <p className="muted small">Заблокировано. Разблокируйте на панели инструментов.</p>}

      <DimensionsSection />

      <Section title="Цвет" help="Нить, которой вышивается фигура. Выбор из каталогов Brother, Country и Brothread." id="colour">
        <button className="colour-current" onClick={() => setPickColour((v) => !v)} aria-expanded={pickColour}>
          <span className="swatch" style={{ background: thread?.hex }} aria-hidden="true" />
          <span>{thread ? `${thread.brand} ${thread.code} ${thread.name}` : "Выберите цвет"}</span>
        </button>
        {pickColour && (
          <ThreadPicker
            current={first.threadId}
            onPick={(t) => {
              actions.setObjectThread(ids, t);
              setPickColour(false);
            }}
          />
        )}
      </Section>

      {canConvert && (
        <Section title="Стиль" help="Заливка — вся область. Контур — только край, с любым типом линии." id="style">
          <Segmented
            label="Контур или заливка"
            value={fills.length === objs.length ? "fill" : runs.length === objs.length ? "outline" : "fill"}
            options={[
              { id: "fill", label: "Заливка", help: "Вышить всю фигуру." },
              { id: "outline", label: "Контур", help: "Вышить только край." },
            ]}
            onChange={(v) => {
              const isFill = fills.length === objs.length;
              if ((v === "fill") !== isFill) actions.convertSelectionOutline();
            }}
          />
        </Section>
      )}

      {runs.length > 0 && (
        <Section title="Тип контура" help="Как прошивается линия. Ниже настройки для каждого типа." id="runtype">
          <div className="type-grid" role="listbox" aria-label="Тип контура">
            {RUN_TYPES.map((t) => (
              <button
                key={t.id}
                role="option"
                aria-selected={runTypeOf(runs[0]) === t.id}
                className={runTypeOf(runs[0]) === t.id ? "active" : ""}
                title={t.help}
                onClick={() =>
                  editRuns("Тип контура", "runtype", (o) => {
                    o.params.type = t.id;
                    o.params.repeats = t.id === "triple" ? 3 : 1;
                    o.params.widthMm = RUN_WIDTH_DEFAULT[t.id] ?? o.params.widthMm;
                  })
                }
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="hint-row">
            <HintList ids={["runtype.single", "runtype.triple", "runtype.satin", "runtype.estitch", "runtype.doublerope", "runtype.triplerope", "runtype.manual"]} label="Справка: о типах контура" guideId="run-types" name="runtype.types" />
            <span className="muted small">О каждом типе</span>
          </div>
          <RunSettings runs={runs} editRuns={editRuns} done={done} />
        </Section>
      )}

      {(satins.length > 0 || runs.some((o) => runTypeOf(o) === "satin")) && (
        <SatinSettings objs={objs} editSatinParams={editSatinParams} done={done} />
      )}

      {fills.length > 0 && <FillSettings fills={fills} editFills={editFills} done={done} />}

      {first.mapGroup && (
        <Section title="Размещение по пути" help="Копии вдоль пути. Измените число и интервал или отвяжите." id="map">
          <div className="button-row">
            <button onClick={() => actions.openMapDraft()}>Изменить…</button>
            <button onClick={() => actions.detachMap(first.mapGroup!)}>Отвязать</button>
          </div>
        </Section>
      )}
    </aside>
  );
}

function RunSettings({ runs, editRuns, done }: { runs: RunObject[]; editRuns: (label: string, key: string, fn: (o: RunObject) => void) => void; done: () => void }) {
  const r = runs[0];
  const type = runTypeOf(r);
  const p = r.params;
  if (type === "manual") return <p className="muted small">Каждый стежок там, где вы его поставили. Меняйте узлы, чтобы сдвинуть.</p>;
  return (
    <>
      {type === "single" || type === "triple" ? (
        <SafeSlider label="Длина стежка" param="runStitchLength" value={p.stitchLengthMm} limits={{ min: 0.5, max: 8, step: 0.1 }} help="Расстояние между проколами вдоль линии." onChange={(v) => editRuns("Длина стежка", "len", (o) => void (o.params.stitchLengthMm = Math.max(0.3, v)))} onDone={done} />
      ) : (
        <Field label="Длина стежка" value={p.stitchLengthMm} min={0.5} max={8} step={0.1} unit="mm" help="Расстояние между проколами вдоль линии." onChange={(v) => editRuns("Длина стежка", "len", (o) => void (o.params.stitchLengthMm = Math.max(0.3, v)))} onDone={done} />
      )}
      {(type === "single" || type === "triple") && (
        <Field label="Допуск" value={p.toleranceMm ?? 0.1} min={0.1} max={2} step={0.05} unit="mm" help="Насколько стежок может отклоняться от кривой. Меньше — точнее по кривым (мин. 0,1 мм)." onChange={(v) => editRuns("Допуск", "tol", (o) => void (o.params.toleranceMm = Math.max(0.1, v)))} onDone={done} />
      )}
      {(type === "estitch" || type === "doublerope" || type === "triplerope") && (
        <Field
          label="Ширина"
          value={p.widthMm ?? RUN_WIDTH_DEFAULT[type] ?? 1}
          min={type === "estitch" ? 1 : 0.2}
          max={type === "estitch" ? 8 : 2}
          step={0.1}
          unit="mm"
          help={type === "estitch" ? "Насколько далеко «зубцы» выходят от линии." : "Насколько широк скрученный шнур."}
          onChange={(v) => editRuns("Ширина", "width", (o) => void (o.params.widthMm = v))}
          onDone={done}
        />
      )}
      {type === "estitch" && <Toggle label="Отражён" checked={!!p.flipped} onChange={(v) => editRuns("Отразить E-стежок", "flip", (o) => void (o.params.flipped = v))} help="Зубцы с другой стороны линии." />}
    </>
  );
}

function SatinSettings({ objs, editSatinParams, done }: { objs: DesignObject[]; editSatinParams: (label: string, key: string, fn: (p: Partial<SatinParams>, o: DesignObject) => void) => void; done: () => void }) {
  const { actions } = useEditor();
  const o = objs.find((x) => x.kind === "satin" || (x.kind === "run" && runTypeOf(x) === "satin"))!;
  const p: SatinParams = { ...DEFAULT_SATIN_PARAMS, ...(o.kind === "satin" ? o.params : o.kind === "run" ? o.params.satin : {}) };
  const isRun = o.kind === "run";
  return (
    <Section title="Атлас" help="Атласная колонка: плотность, компенсация краёв и подложка." id="satin">
      {isRun && (
        <SafeSlider
          label="Ширина"
          param="satinWidth"
          value={(o as RunObject).params.widthMm ?? 2.5}
          help="Ширина колонки."
          onChange={(v) =>
            actions.updateObjects(
              objs.filter((x) => x.kind === "run").map((x) => x.id),
              "Ширина атласа",
              (x) => void (x.kind === "run" && (x.params.widthMm = v)),
              { merge: "set:swidth" },
            )
          }
          onDone={done}
        />
      )}
      <SafeSlider label="Плотность (интервал)" param="satinDensity" value={p.densityMm} hint={satinHint(p.densityMm)} help="Расстояние между проколами на одной стороне колонки — обычная цифра оцифровки. 0,40 — стандарт для нити 40 wt; меньше — плотнее, 0,35 — почти предел для 40 wt. Стежок пересекает колонку, поэтому 0,40 ≈ стежок каждые 0,2 мм." onChange={(v) => editSatinParams("Плотность", "density", (q) => void (q.densityMm = v))} onDone={done} />
      <SafeSlider label="Компенсация стягивания" param="pullComp" value={p.pullCompMm} limits={{ min: 0, max: 0.8, step: 0.05 }} help="Немного расширяет стороны — ткань стягивает стежки внутрь." onChange={(v) => editSatinParams("Компенсация стягивания", "pull", (q) => void (q.pullCompMm = v))} onDone={done} />
      <Field label="Делить выше" value={p.splitMaxWidthMm ?? 0} min={0} max={12} step={0.5} unit="mm" help="Колонки шире делятся пополам, чтобы длинные стежки не цеплялись. 0 — выкл." onChange={(v) => editSatinParams("Деление атласа", "split", (q) => void (q.splitMaxWidthMm = v > 0 ? v : undefined))} onDone={done} />
      {(p.splitMaxWidthMm ?? 0) > 0 && (
        <>
          <Field label="Циклы смещения" value={p.staggerCycles ?? 0} min={0} max={8} step={1} help="Длина повтора смещения в стежках. 0 — выкл." onChange={(v) => editSatinParams("Смещение", "stagger", (q) => void (q.staggerCycles = v > 0 ? v : undefined))} onDone={done} />
          <Field label="Величина смещения" value={p.staggerAmountMm ?? 0} min={0} max={2} step={0.1} unit="mm" help="Насколько линии деления сдвигаются вбок между стежками." onChange={(v) => editSatinParams("Величина смещения", "staggeramt", (q) => void (q.staggerAmountMm = v > 0 ? v : undefined))} onDone={done} />
        </>
      )}
      <Toggle label="Короткие стежки на кривых" checked={!!p.shortStitches} onChange={(v) => editSatinParams("Короткие стежки", "short", (q) => void (q.shortStitches = v || undefined))} help="На внутренней стороне крутых поворотов стежки сбиваются — часть укорачивается для ровной колонки." />
      <label className="field-line">
        <span className="field-label">
          Подложка <Hint id="satin.underlay" />
        </span>
        <select aria-label="Подложка атласа" value={p.underlay} onChange={(e) => editSatinParams("Подложка", "underlay", (q) => void (q.underlay = e.target.value as SatinUnderlay))}>
          {UNDERLAYS.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </label>
    </Section>
  );
}

function FillSettings({ fills, editFills, done }: { fills: FillObject[]; editFills: (label: string, key: string, fn: (p: FillParams) => void) => void; done: () => void }) {
  const { actions } = useEditor();
  const f = fills[0];
  const p: FillParams = { ...DEFAULT_FILL_PARAMS, ...f.params };
  const id = p.pattern ?? "tatami";
  const info = patternInfo(id);
  const g = p.gradient;
  const hasUnderlays = !!p.underlays;
  return (
    <>
      <Section title="Узор заливки" help="Фактура заливки. В превью — на фигуре 40×30 мм." id="pattern">
        <PatternPicker
          value={id}
          onPick={(pid) =>
            editFills("Узор заливки", "pattern", (q) => {
              q.pattern = pid;
              q.angleDeg = patternInfo(pid).defaultAngleDeg;
              delete q.patternParams;
              if (!patternInfo(pid).gradient) delete q.gradient;
            })
          }
        />
        <p className="muted small">{info.help}</p>
        {info.settings.map((s) => (
          <Field
            key={s.key}
            label={s.label}
            value={patternValue(id, p.patternParams, s.key)}
            min={s.min}
            max={s.max}
            step={s.step}
            help={s.help}
            hid="pattern.setting"
            onChange={(v) => editFills(s.label, `pp:${s.key}`, (q) => void (q.patternParams = { ...q.patternParams, [s.key]: v }))}
            onDone={done}
          />
        ))}
        {info.centred && <p className="muted small">Перетащите крест на холсте, чтобы сдвинуть центр.</p>}
        {info.guided && (
          <div className="button-row">
            <button onClick={() => actions.setMode("guide")}>Нарисовать направляющую</button>
            {(p.guides?.length ?? 0) > 0 && <button onClick={() => editFills("Убрать направляющие", "guides", (q) => void delete q.guides)}>Убрать направляющие ({p.guides!.length})</button>}
          </div>
        )}
      </Section>

      <Section title="Параметры стежков" help="Для всех узоров: направление, интервал рядов, длина стежка и компенсация края." id="stitching">
        <div className="field-line with-button">
          <Field label="Угол" value={p.angleDeg} min={-180} max={180} step={1} unit="°" help="Направление рядов стежков по часовой стрелке от горизонтали вправо. Поворачивает и узор." onChange={(v) => editFills("Угол стежков", "angle", (q) => void (q.angleDeg = v))} onDone={done} />
          <button className="icon" aria-pressed={false} title="Задать угол на холсте" onClick={() => actions.setMode("angle")}>
            По кругу
          </button>
        </div>
        <SafeSlider label="Интервал рядов" param="fillRowSpacing" value={p.rowSpacingMm} hint={rowsHint(p.rowSpacingMm)} help="Расстояние между рядами. Меньше — плотнее. В мотивных узорах задаёт шаг фигур." onChange={(v) => editFills("Интервал рядов", "spacing", (q) => void (q.rowSpacingMm = Math.max(0.1, v)))} onDone={done} />
        <SafeSlider label="Длина стежка" param="fillStitchLength" value={p.stitchLengthMm} help="Максимальная длина стежка в ряду. Выше ~12 мм машины цепляются." onChange={(v) => editFills("Длина стежка", "slen", (q) => void (q.stitchLengthMm = Math.max(0.5, v)))} onDone={done} />
        <SafeSlider label="Компенсация стягивания" param="pullComp" value={p.pullCompMm} help="Немного увеличивает фигуру, чтобы после стягивания ткани размер совпал с рисунком." onChange={(v) => editFills("Компенсация стягивания", "fpull", (q) => void (q.pullCompMm = v))} onDone={done} />
        <Field label="Ручная вышивка" value={p.handStitch ?? 0} min={0} max={5} step={1} help="Лёгкое случайное смещение стежков — заливка выглядит ручной. 0 — выкл." onChange={(v) => editFills("Ручная вышивка", "hand", (q) => void (q.handStitch = v > 0 ? v : undefined))} onDone={done} />
        <Toggle label="Скрытый проход" checked={!!p.underpath} onChange={(v) => editFills("Скрытый проход", "underpath", (q) => void (q.underpath = v || undefined))} help="Проход внутри заливки под стежками вместо переходов между рядами." />
        <Toggle label="Контур по краю" checked={p.edgeRun !== false} onChange={(v) => editFills("Контур по краю", "edge", (q) => void (q.edgeRun = v))} help="Контурный стежок по краю после заливки — ровная граница." />
      </Section>

      {info.gradient && (
        <Section title="Градиент" help="Разреженность рядов по фигуре. Градиент — с одной стороны; плато — плотнее в центре, реже к краям." open={!!g} id="gradient">
          <Segmented
            label="Тип градиента"
            value={g?.kind ?? "none"}
            options={[
              { id: "none", label: "Нет" },
              { id: "ramp", label: "Градиент" },
              { id: "plateau", label: "Плато" },
            ]}
            onChange={(v) =>
              editFills("Градиент", "gradient", (q) => {
                if (v === "none") delete q.gradient;
                else q.gradient = { kind: v, from: q.gradient?.from ?? 1, to: q.gradient?.to ?? 3, reverse: q.gradient?.reverse };
              })
            }
          />
          {g && (
            <>
              <Field label="Начальный интервал ×" value={g.from} min={0.5} max={5} step={0.1} help="Множитель интервала рядов в начале градиента. 1 — обычный интервал." onChange={(v) => editFills("Градиент", "gfrom", (q) => void (q.gradient = q.gradient && { ...q.gradient, from: v }))} onDone={done} />
              <Field label={g.kind === "ramp" ? "Конечный интервал ×" : "Средний интервал ×"} value={g.to} min={0.5} max={5} step={0.1} help="Множитель на дальнем конце (градиент) или в середине (плато). Больше — реже." onChange={(v) => editFills("Градиент", "gto", (q) => void (q.gradient = q.gradient && { ...q.gradient, to: v }))} onDone={done} />
              <Toggle label="Обратный" checked={!!g.reverse} onChange={(v) => editFills("Градиент", "grev", (q) => void (q.gradient = q.gradient && { ...q.gradient, reverse: v }))} />
            </>
          )}
        </Section>
      )}

      <Section title="Подложка" help="Лёгкие стежки под узором, чтобы ткань не волновалась. Для плотных заливок — несколько проходов под разными углами." open={false} id="underlay">
        {!hasUnderlays && info.underlay && <Toggle label="Подложка" checked={p.underlay} onChange={(v) => editFills("Подложка", "underlay", (q) => void (q.underlay = v))} help="Один лёгкий проход перпендикулярно заливке." />}
        {!hasUnderlays && !info.underlay && <p className="muted small">У открытых узоров нет авто-подложки — она просвечивала бы в прорезях. Добавьте проходы ниже при необходимости.</p>}
        {!hasUnderlays && (
          <button onClick={() => editFills("Свои подложки", "ulist", (q) => void (q.underlays = [{ angleDeg: q.angleDeg + 90, spacingMm: 2.5, stitchLengthMm: 3.5, insetMm: 0.5 }]))}>Настроить подложки…</button>
        )}
        {hasUnderlays && (
          <>
            {p.underlays!.map((u, i) => (
              <div className="underlay-row" key={i}>
                <strong>Проход {i + 1}</strong>
                <Field label="Угол" value={u.angleDeg} min={-180} max={180} step={1} unit="°" onChange={(v) => editFills("Подложка", `u${i}a`, (q) => void (q.underlays![i].angleDeg = v))} onDone={done} />
                <Field label="Интервал" value={u.spacingMm} min={0.5} max={6} step={0.1} unit="mm" onChange={(v) => editFills("Подложка", `u${i}s`, (q) => void (q.underlays![i].spacingMm = v))} onDone={done} />
                <Field label="Длина" value={u.stitchLengthMm} min={1} max={8} step={0.1} unit="mm" onChange={(v) => editFills("Подложка", `u${i}l`, (q) => void (q.underlays![i].stitchLengthMm = v))} onDone={done} />
                <Field label="Отступ" value={u.insetMm} min={0} max={3} step={0.1} unit="mm" help="Насколько внутрь от края останавливается подложка, чтобы не просвечивала." onChange={(v) => editFills("Подложка", `u${i}i`, (q) => void (q.underlays![i].insetMm = v))} onDone={done} />
                <button onClick={() => editFills("Удалить подложку", "uremove", (q) => void q.underlays!.splice(i, 1))}>Убрать</button>
              </div>
            ))}
            <div className="button-row">
              <button onClick={() => editFills("Добавить подложку", "uadd", (q) => void q.underlays!.push({ angleDeg: q.angleDeg + (q.underlays!.length % 2 ? 90 : 45), spacingMm: 3, stitchLengthMm: 3.5, insetMm: 0.8 }))}>Добавить проход</button>
              <button onClick={() => editFills("Простая подложка", "ulist", (q) => void delete q.underlays)}>К простой подложке</button>
            </div>
          </>
        )}
      </Section>
    </>
  );
}
