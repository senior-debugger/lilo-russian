import { useSyncExternalStore } from "react";
import type { ShapeMode } from "../state/editorStore";
import { selectionBox } from "../state/editorStore";
import { hintById } from "../guide/data";
import { HintList } from "../guide/Hint";
import { useEditor } from "../state/store";
import type { CanvasController } from "./controller";
import type { View } from "./viewport";

interface Item {
  id: string;
  label: string;
  title: string;
  active?: boolean;
  disabled?: boolean;
  run: () => void;
}

/** Shape-bar button ids that differ from their hint ids. */
const HINT_KEY: Record<string, string> = { dup: "duplicate", del: "delete" };

/** The contextual toolbar that floats above the selection: shape actions for whatever is selected. */
export function ShapeBar({ controller, view, width, height }: { controller: CanvasController; view: View; width: number; height: number }) {
  const { state, actions } = useEditor();
  const model = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const { design, selectedIds, mode, tool } = state;
  const objs = design ? design.objects.filter((o) => selectedIds.includes(o.id)) : [];
  const box = selectionBox(design, selectedIds);
  if (!box || objs.length === 0 || tool !== "select" || model.drag || model.draft) return null;

  const single = objs.length === 1 ? objs[0] : null;
  const allLocked = objs.every((o) => o.locked);
  const mode_ = (m: ShapeMode) => () => actions.setMode(mode === m ? "none" : m);
  const closedish = objs.every((o) => o.kind === "fill" || (o.kind === "run" && o.geometry.closed && o.params.type !== "manual"));
  const hasPathAndShape = objs.some((o) => o.kind === "run" && !o.geometry.closed) && objs.length > 1;

  const items: Item[] = [
    { id: "reshape", label: "Узлы", title: "Перемещать, добавлять и удалять точки. Двойной щелчок по точке — кривая/прямая. (Двойной щелчок по форме — начать)", active: mode === "reshape", disabled: !single || allLocked, run: mode_("reshape") },
    { id: "hole", label: "Вырез", title: "Нарисуйте замкнутый контур внутри заливки, чтобы вырезать отверстие.", active: mode === "hole", disabled: !single || single.kind !== "fill" || allLocked, run: mode_("hole") },
    { id: "knife", label: "Нож", title: "Проведите линию через форму, чтобы разрезать её.", active: mode === "knife", disabled: allLocked, run: mode_("knife") },
    { id: "start", label: "Старт", title: "Щёлкните на холсте, где начинается вышивка. Перетащите зелёный маркер.", active: mode === "setStart", disabled: !single || allLocked, run: mode_("setStart") },
    { id: "end", label: "Конец", title: "Щёлкните на холсте, где заканчивается вышивка. Перетащите красный маркер.", active: mode === "setEnd", disabled: !single || allLocked, run: mode_("setEnd") },
    { id: "angle", label: "Угол", title: "Изменить угол стежка круговым регулятором на холсте.", active: mode === "angle", disabled: !objs.some((o) => o.kind === "fill") || allLocked, run: mode_("angle") },
    { id: "map", label: hasPathAndShape ? "По пути" : "По пути…", title: "Повторить выделение вдоль открытого пути (P). Выделите формы и открытую линию вместе или выберите путь после.", disabled: allLocked, run: () => actions.openMapDraft() },
    { id: "convert", label: closedish && objs[0].kind === "fill" ? "Контур" : "Заливка", title: "Преобразовать между контуром и заливкой.", disabled: !closedish || allLocked, run: actions.convertSelectionOutline },
    { id: "redwork", label: "Контурная", title: "Добавить беговой контур по всем рёбрам выделения с короткими переходами.", disabled: allLocked, run: actions.redworkSelection },
    { id: "lock", label: allLocked ? "Разблок." : "Блок.", title: "Заблокировать выделение от перемещения и правки.", active: allLocked, run: actions.toggleLockSelection },
    { id: "dup", label: "Копия", title: "Дублировать (⌘D)", run: actions.duplicateSelection },
    { id: "del", label: "Удалить", title: "Удалить (Backspace)", disabled: allLocked, run: actions.deleteSelection },
  ];

  const cx = view.x + ((box.minX + box.maxX) / 2) * view.zoom;
  const top = view.y + box.minY * view.zoom - 46 - 30;
  const left = Math.max(8, Math.min(width - 8, cx));
  const style = { left, top: Math.max(8, Math.min(height - 60, top < 8 ? view.y + box.maxY * view.zoom + 44 : top)) };

  return (
    <div className="shape-bar" role="toolbar" aria-label="Действия с контуром" style={style} onMouseDown={(e) => (e.target as HTMLElement).closest("button") && e.preventDefault()}>
      {items.map((it) => {
        const h = hintById(`shape.${HINT_KEY[it.id] ?? it.id}`);
        return (
          <button key={it.id} className={it.active ? "active" : ""} aria-pressed={it.active} title={h ? `${h.label}: ${h.what} ${h.when}` : it.title} disabled={it.disabled} onClick={it.run} data-action={it.id}>
            {it.label}
          </button>
        );
      })}
      <HintList ids={items.map((it) => `shape.${HINT_KEY[it.id] ?? it.id}`)} label="Справка: действия с контуром" guideId="editing-shapes" name="shape.shape-bar-help" />
    </div>
  );
}
