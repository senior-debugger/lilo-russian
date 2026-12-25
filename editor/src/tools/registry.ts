/**
 * The tool registry: one entry per tool in the bottom toolbar, command palette and keyboard
 * shortcuts. Handlers for the drawing tools live in `canvas/tools.ts`.
 *
 * The Text tool opens the lettering panel (`lettering/TextPanel.tsx`); a click on the canvas sets
 * where new text lands (`canvas/controller.ts`).
 */

export type ToolId = "select" | "pan" | "measure" | "open" | "closed" | "circle" | "rect" | "pen" | "satin" | "text" | "manual" | "clickstitch";

export interface ToolInfo {
  id: ToolId;
  label: string;
  /** Single-key shortcut (also shown on the button). */
  key: string;
  /** Short glyph for the button; real icons are SVG paths in `Toolbar`. */
  help: string;
  /** False for placeholders another milestone fills in. */
  enabled: boolean;
}

export const TOOLS: readonly ToolInfo[] = [
  { id: "select", label: "Выделение", key: "s", help: "Щёлкните для выделения, перетащите для перемещения, на пустом месте — рамкой. Shift добавляет к выделению.", enabled: true },
  { id: "pan", label: "Панорама", key: " ", help: "Перетаскивайте вид. Пробел — быстрая панорама с любым инструментом.", enabled: true },
  { id: "measure", label: "Измерение", key: "m", help: "Проведите между двумя точками, чтобы узнать расстояние.", enabled: true },
  { id: "open", label: "Открытый контур", key: "1", help: "Щёлкайте для точек. ПКМ или двойной щелчок — точка кривой. Enter — готово, Esc — отмена.", enabled: true },
  { id: "closed", label: "Замкнутый контур", key: "2", help: "Как открытый контур, но контур замыкается в заливку. Щёлкните первую точку или Enter.", enabled: true },
  { id: "circle", label: "Круг", key: "3", help: "Потяните рамку для эллипса. Ctrl — идеальный круг.", enabled: true },
  { id: "rect", label: "Прямоугольник", key: "4", help: "Потяните рамку. Ctrl — квадрат.", enabled: true },
  { id: "pen", label: "Перо", key: "5", help: "Рисуйте от руки; линия сглаживается при отпускании. Завершите у начала, чтобы замкнуть.", enabled: true },
  { id: "satin", label: "Атласные блоки", key: "6", help: "Левый край, затем правый, повторяйте вдоль колонки. Enter — готово.", enabled: true },
  { id: "text", label: "Текст", key: "t", help: "Щёлкните место текста и введите в панели. Выделите слово для правки.", enabled: true },
  { id: "clickstitch", label: "Щелчок для стежка", key: "k", help: "После изображения: выберите заливку или контур, щёлкайте области трассировки. Shift — несколько, Enter — вышить.", enabled: true },
  { id: "manual", label: "Ручной стежок", key: "7", help: "Щёлкайте, где должна быть игла. Enter — готово.", enabled: true },
];

export const toolInfo = (id: ToolId): ToolInfo => TOOLS.find((t) => t.id === id) ?? TOOLS[0];

/** Tool for a typed key, or null. Disabled tools don't respond. */
export function toolForKey(key: string): ToolId | null {
  const k = key.toLowerCase();
  const t = TOOLS.find((x) => x.key === k && x.enabled && x.id !== "pan");
  return t ? t.id : null;
}

/** Tools that draw a new object (as opposed to select, pan and measure). */
export const DRAWING_TOOLS: readonly ToolId[] = ["open", "closed", "circle", "rect", "pen", "satin", "manual", "text"];
