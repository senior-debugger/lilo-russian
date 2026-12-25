import { FILL_PATTERNS, HOOPS, isObjectLocked, lockedLayerIds, PLACEMENT_GUIDES, patternInfo, type RunType } from "@lilo/engine/light";
import { clearGuides, hoopViewStore, setHoopView } from "../state/hoopViewStore";
import type { EditorActions, EditorState, ShapeMode } from "../state/editorStore";
import type { AppApi } from "../app/AppContext";
import { TOOLS } from "./registry";

export interface Command {
  id: string;
  label: string;
  /** Shown on the right, e.g. "⌘Z". */
  shortcut?: string;
  /** Extra search words. */
  keywords?: string;
  group: "Инструменты" | "Edit" | "Shape" | "Stitch" | "Узор заливки" | "View" | "File" | "Go" | "Threads" | "Pixel art";
  enabled: boolean;
  run: () => void;
}

const RUN_TYPE_LABELS: [RunType, string][] = [
  ["single", "Одиночный"],
  ["triple", "Тройной"],
  ["satin", "Атлас"],
  ["estitch", "E-стежок"],
  ["doublerope", "Двойная верёвка"],
  ["triplerope", "Тройная верёвка"],
  ["manual", "Ручной"],
];

export interface CommandHost {
  state: EditorState;
  actions: EditorActions;
  /** Open the file picker for an image. */
  openImage: () => void;
  fit: () => void;
  /** Screen navigation, when the host has screens (the app does; a lone editor shell in a test doesn't). */
  app?: AppApi;
  /** Commands from other parts of the app (projects, pixel art), added to the list. */
  extra?: readonly Command[];
}

/** Every action and tool the palette can run. Rebuilt on each open, so `enabled` reflects the selection. */
export function buildCommands({ state, actions, openImage, fit, app, extra }: CommandHost): Command[] {
  const objs = state.design ? state.design.objects.filter((o) => state.selectedIds.includes(o.id)) : [];
  const has = objs.length > 0;
  const single = objs.length === 1;
  const fills = objs.filter((o) => o.kind === "fill");
  const runs = objs.filter((o) => o.kind === "run");
  const layerLocks = state.design ? lockedLayerIds(state.design) : new Set<string>();
  const unlocked = has && !objs.every((o) => isObjectLocked(o, layerLocks));
  const closedish = has && objs.every((o) => o.kind === "fill" || (o.kind === "run" && o.geometry.closed && o.params.type !== "manual"));
  const cmds: Command[] = [];
  const add = (c: Omit<Command, "enabled"> & { enabled?: boolean }) => cmds.push({ enabled: true, ...c });
  const mode = (m: ShapeMode) => () => actions.setMode(state.mode === m ? "none" : m);

  for (const t of TOOLS) {
    add({ id: `tool.${t.id}`, group: "Инструменты", label: `Инструмент «${t.label}»`, shortcut: t.key === " " ? "Space" : t.key.toUpperCase(), keywords: "tool draw", enabled: t.enabled, run: () => actions.setTool(t.id) });
  }

  add({ id: "edit.undo", group: "Правка", label: "Отменить", shortcut: "⌘Z", enabled: state.canUndo, run: actions.undo });
  add({ id: "edit.redo", group: "Правка", label: "Повторить", shortcut: "⇧⌘Z", enabled: state.canRedo, run: actions.redo });
  add({ id: "edit.selectAll", group: "Правка", label: "Выделить всё", shortcut: "⌘A", enabled: (state.design?.objects.length ?? 0) > 0, run: actions.selectAll });
  add({ id: "edit.deselect", group: "Правка", label: "Снять выделение", shortcut: "Esc", enabled: has, run: () => actions.setSelection([]) });
  add({ id: "edit.duplicate", group: "Правка", label: "Дублировать", shortcut: "⌘D", enabled: has, run: actions.duplicateSelection });
  add({ id: "edit.delete", group: "Правка", label: "Удалить", shortcut: "⌫", enabled: unlocked, run: actions.deleteSelection });
  add({ id: "edit.lock", group: "Правка", label: objs.length && objs.every((o) => o.locked) ? "Разблокировать" : "Заблокировать", keywords: "lock unlock", enabled: has, run: actions.toggleLockSelection });
  add({ id: "edit.flipH", group: "Правка", label: "Отразить по горизонтали", keywords: "mirror", enabled: unlocked, run: () => actions.flipSelection("h") });
  add({ id: "edit.flipV", group: "Правка", label: "Отразить по вертикали", keywords: "mirror", enabled: unlocked, run: () => actions.flipSelection("v") });
  add({ id: "edit.rotate90", group: "Правка", label: "Повернуть на 90°", enabled: unlocked, run: () => actions.rotateSelection(90) });
  add({ id: "edit.groupColour", group: "Правка", label: "Сгруппировать по цвету", keywords: "sequence order thread changes", enabled: (state.design?.objects.length ?? 0) > 1, run: actions.groupByColour });

  add({ id: "shape.reshape", group: "Контур", label: "Редактировать узлы", keywords: "nodes edit", enabled: single && unlocked, run: mode("reshape") });
  add({ id: "shape.hole", group: "Контур", label: "Вырезать отверстие", keywords: "subtract", enabled: single && fills.length === 1 && unlocked, run: mode("hole") });
  add({ id: "shape.knife", group: "Контур", label: "Нож: разрезать фигуру", keywords: "cut slice", enabled: unlocked, run: mode("knife") });
  add({ id: "shape.start", group: "Контур", label: "Задать начало", enabled: single && unlocked, run: mode("setStart") });
  add({ id: "shape.end", group: "Контур", label: "Задать конец", enabled: single && unlocked, run: mode("setEnd") });
  add({ id: "shape.angle", group: "Контур", label: "Угол стежков", keywords: "dial direction", enabled: fills.length > 0 && unlocked, run: mode("angle") });
  add({ id: "shape.map", group: "Контур", label: "Разместить по пути", shortcut: "P", keywords: "repeat along", enabled: unlocked, run: () => actions.openMapDraft() });
  add({ id: "shape.convert", group: "Контур", label: "Контур ↔ заливка", keywords: "outlined filled", enabled: closedish && unlocked, run: actions.convertSelectionOutline });
  add({ id: "shape.redwork", group: "Контур", label: "Авто красная работа", keywords: "outline edges", enabled: has, run: actions.redworkSelection });

  for (const [id, label] of RUN_TYPE_LABELS) {
    add({
      id: `run.${id}`,
      group: "Стежки",
      label: `Тип контура: ${label}`,
      keywords: "line stitch",
      enabled: runs.length > 0 && unlocked,
      run: () =>
        actions.updateObjects(
          runs.map((o) => o.id),
          "Тип контура",
          (o) => {
            if (o.kind === "run") {
              o.params.type = id;
              o.params.repeats = id === "triple" ? 3 : 1;
            }
          },
        ),
    });
  }
  for (const p of FILL_PATTERNS) {
    add({
      id: `fill.${p.id}`,
      group: "Узор заливки",
      label: `Узор заливки: ${p.label}`,
      keywords: `${p.family} ${p.help}`,
      enabled: fills.length > 0 && unlocked,
      run: () =>
        actions.updateObjects(
          fills.map((o) => o.id),
          "Узор заливки",
          (o) => {
            if (o.kind === "fill") {
              o.params.pattern = p.id;
              o.params.angleDeg = patternInfo(p.id).defaultAngleDeg;
              delete o.params.patternParams;
              if (!p.gradient) delete o.params.gradient;
            }
          },
        ),
    });
  }

  const hasTrace = state.trace !== null;
  add({ id: "stitch.click", group: "Стежки", label: "Щелчок: выбрать области трассировки", keywords: "trace regions hit manual image", enabled: hasTrace, run: () => actions.setTool("clickstitch") });
  add({ id: "stitch.clickPending", group: "Стежки", label: `Щелчок: вышить ${state.pendingRegions.length} выбранн${state.pendingRegions.length === 1 ? "ую область" : "ые области"}`, keywords: "enter batch", enabled: state.pendingRegions.length > 0, run: actions.stitchPending });
  add({ id: "stitch.clear", group: "Стежки", label: "Очистить стежки (начать с трассировки)", keywords: "click to stitch automatic empty", enabled: (state.design?.objects.length ?? 0) > 0, run: actions.clearStitches });

  add({ id: "view.realistic", group: "Вид", label: `${state.view.realistic ? "Скрыть" : "Показать"} реалистичный вид`, keywords: "thread shading", run: () => actions.setView({ realistic: !state.view.realistic }) });
  add({ id: "view.grid", group: "Вид", label: `${state.view.grid ? "Скрыть" : "Показать"} сетку`, run: () => actions.setView({ grid: !state.view.grid }) });
  add({ id: "view.reference", group: "Вид", label: `${state.view.reference ? "Скрыть" : "Показать"} эталонные изображения`, run: () => actions.setView({ reference: !state.view.reference }) });
  add({ id: "view.jumps", group: "Вид", label: `${state.view.jumps ? "Скрыть" : "Показать"} переходные стежки`, run: () => actions.setView({ jumps: !state.view.jumps }) });
  add({ id: "view.fit", group: "Вид", label: "Вместить в окно", run: fit });
  const hoopView = hoopViewStore.getState();
  add({ id: "view.actual", group: "Вид", label: "Натуральный размер (1 мм на экране = 1 мм)", keywords: "1:1 real size dpi zoom", run: () => window.dispatchEvent(new Event("lilo:actual-size")) });
  add({ id: "view.calibrate", group: "Вид", label: "Калибровка экрана для натурального размера…", keywords: "credit card ruler dpi", run: () => setHoopView({ calibrationOpen: true }) });
  add({ id: "view.rulers", group: "Вид", label: `${hoopView.showRulers ? "Скрыть" : "Показать"} линейки`, keywords: "guides mm inches", run: () => setHoopView({ showRulers: !hoopView.showRulers }) });
  add({ id: "view.hoopFrame", group: "Вид", label: `${hoopView.showFrame ? "Скрыть" : "Показать"} рамку пялец`, keywords: "clamp ring realistic", run: () => setHoopView({ showFrame: !hoopView.showFrame }) });
  add({ id: "view.safeArea", group: "Вид", label: `${hoopView.showSafeArea ? "Скрыть" : "Показать"} безопасное поле`, keywords: "hoop edge dashed", run: () => setHoopView({ showSafeArea: !hoopView.showSafeArea }) });
  add({ id: "view.clearGuides", group: "Вид", label: "Убрать направляющие", keywords: "rulers", enabled: hoopView.guides.length > 0, run: clearGuides });
  add({ id: "hoop.pick", group: "Вид", label: "Пяльцы: выбрать из библиотеки…", keywords: "brother janome bernina machine custom", run: () => setHoopView({ pickerOpen: true }) });
  add({ id: "hoop.custom", group: "Вид", label: "Пяльцы: добавить свои…", keywords: "custom size", run: () => setHoopView({ customEditor: { id: null } }) });
  add({ id: "placement.none", group: "Вид", label: "Шаблон размещения: нет", enabled: hoopView.placementId !== null, run: () => setHoopView({ placementId: null }) });
  for (const g of PLACEMENT_GUIDES) add({ id: `placement.${g.id}`, group: "Вид", label: `Шаблон размещения: ${g.label}`, keywords: "template garment", run: () => setHoopView({ placementId: g.id }) });
  add({ id: "view.units", group: "Вид", label: `Единицы: ${state.units === "mm" ? "дюймы" : "миллиметры"}`, keywords: "mm in cm", run: () => actions.setUnits(state.units === "mm" ? "in" : "mm") });
  for (const h of HOOPS) add({ id: `hoop.${h.name}`, group: "Вид", label: `Пяльцы: ${h.name}`, keywords: "nv2700 size", run: () => actions.setHoop(h) });
  add({ id: "view.seq.images", group: "Вид", label: "Порядок: эталонные изображения", run: () => actions.setSeqTab("images") });
  add({ id: "view.seq.colours", group: "Вид", label: "Порядок: цвета", run: () => actions.setSeqTab("colours") });
  add({ id: "view.seq.layers", group: "Вид", label: "Порядок: слои", run: () => actions.setSeqTab("layers") });

  add({ id: "file.open", group: "Файл", label: "Открыть изображение для авто-оцифровки…", keywords: "import png jpg svg", run: openImage });
  add({ id: "file.export", group: "Файл", label: "Экспорт…", keywords: "pes dst jef save", enabled: (state.planResult?.stats.stitchCount ?? 0) > 0, run: () => actions.setDialog("export") });
  add({ id: "file.send", group: "Файл", label: "Отправить на машину…", keywords: "brother wifi", enabled: (state.planResult?.stats.stitchCount ?? 0) > 0, run: () => actions.setDialog("send") });
  add({ id: "file.history", group: "Файл", label: "История версий…", keywords: "restore autosave snapshots older versions", run: () => (app?.go("editor"), actions.setDialog("history")) });

  // My Threads
  const toEditor = () => app?.go("editor");
  add({ id: "threads.open", group: "Нити", label: "Мои нити…", keywords: "shelf spools thread library", run: () => (toEditor(), actions.setSeqTab("threads")) });
  add({ id: "threads.photo", group: "Нити", label: "Добавить катушку по фото…", keywords: "ocr label scan camera shelf my threads", run: () => (toEditor(), actions.setSeqTab("threads")) });
  add({ id: "threads.use", group: "Нити", label: `Авто-оцифровка: ${state.options.useMyThreads ? "не использовать" : "использовать"} мои нити`, keywords: "snap colours shelf spools", run: () => actions.setOptions({ useMyThreads: !state.options.useMyThreads }) });

  // Screens
  if (app) {
    for (const [id, label, kw] of [
      ["home", "Главная", "recent projects launch"],
      ["editor", "Редактор", "canvas"],
      ["pixel", "Пиксель-арт", "grid cross tatami"],
      ["converter", "Конвертер", "convert pes dst jef vp3 png svg"],
      ["link", "Lilo Link", "send machine wifi brother"],
    ] as const) {
      add({ id: `go.${id}`, group: "Переход", label: `Перейти: ${label}`, keywords: kw, enabled: app.view !== id, run: () => app.go(id) });
    }
  }
  return [...cmds, ...(extra ?? [])];
}

/** Rank commands for a query: every word must appear in the label or keywords; label matches and earlier matches first. */
export function searchCommands(cmds: Command[], query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return cmds;
  const scored: { c: Command; score: number }[] = [];
  for (const c of cmds) {
    const label = c.label.toLowerCase();
    const hay = `${label} ${c.group.toLowerCase()} ${c.keywords?.toLowerCase() ?? ""}`;
    let score = 0;
    let ok = true;
    for (const w of words) {
      const at = label.indexOf(w);
      if (at >= 0) score += at === 0 ? 0 : label[at - 1] === " " ? 1 : 3;
      else if (hay.includes(w)) score += 6;
      else {
        ok = false;
        break;
      }
    }
    if (ok) scored.push({ c, score: score + (c.enabled ? 0 : 20) });
  }
  return scored.sort((a, b) => a.score - b.score).map((s) => s.c);
}
