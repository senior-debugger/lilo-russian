/**
 * Metadata for every fill pattern: what it is called, which extra settings it has and what they do.
 * This is data only (no stitchjs, no geometry), so the editor's main thread can read it to build
 * the pattern picker and the settings panel. The generators live in `stitch/fills`.
 */

export interface PatternSetting {
  /** Key in `FillParams.patternParams`. */
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  /** Shown as the tooltip. */
  help: string;
}

export interface PatternInfo {
  id: string;
  label: string;
  /**
   * - rows: parallel rows of stitches that can be bent or broken (supports the spacing gradient)
   * - motif: a small shape repeated on a lattice
   * - path: rings, spirals, rays or flow lines that follow the shape
   */
  family: "rows" | "motif" | "path";
  /** Who defined it: the 24 standard fills or Lilo's own additions. */
  origin: "standard" | "lilo";
  help: string;
  settings: PatternSetting[];
  /** The gradient setting only applies to row patterns. */
  gradient: boolean;
  /** Pattern has a movable centre. */
  centred?: boolean;
  /** Pattern is steered by guide curves. */
  guided?: boolean;
  /** Stitch angle the picker applies when this pattern is chosen (motifs look best upright). */
  defaultAngleDeg: number;
  /**
   * Does the automatic underlay suit this pattern? Open patterns (motifs, crosshatch...) would show
   * it through the gaps, so they get none unless the user adds underlay passes by hand.
   */
  underlay: boolean;
}

const size = (def: number, label = "Размер"): PatternSetting => ({
  key: "size",
  label,
  min: 2,
  max: 20,
  step: 0.5,
  default: def,
  help: "Ширина каждой повторяющейся фигуры в миллиметрах.",
});

const rows = (id: string, label: string, help: string, settings: PatternSetting[] = [], origin: PatternInfo["origin"] = "standard", underlay = true): PatternInfo => ({
  id,
  label,
  family: "rows",
  origin,
  help,
  settings,
  gradient: true,
  defaultAngleDeg: 45,
  underlay,
});
const motif = (id: string, label: string, help: string, def: number, origin: PatternInfo["origin"] = "standard", extra: PatternSetting[] = []): PatternInfo => ({
  id,
  label,
  family: "motif",
  origin,
  help,
  settings: [size(def, id === "hexweave" ? "Размер ячейки" : "Размер"), ...extra],
  gradient: false,
  defaultAngleDeg: 0,
  underlay: false,
});
const path = (id: string, label: string, help: string, settings: PatternSetting[], extra: Partial<PatternInfo> = {}, origin: PatternInfo["origin"] = "standard"): PatternInfo => ({
  id,
  label,
  family: "path",
  origin,
  help,
  settings,
  gradient: false,
  defaultAngleDeg: 45,
  underlay: true,
  ...extra,
});

const tightness: PatternSetting = { key: "tightness", label: "Сжатие", min: 0.5, max: 4, step: 0.1, default: 1, help: "Большее значение сближает линии." };

/** Every pattern the picker offers, in picker order. 24 standard, 12 of our own. */
export const FILL_PATTERNS: readonly PatternInfo[] = [
  rows("tatami", "Татами", "Классическая заливка: параллельные ряды со смещением стежков в каждом ряду."),
  rows("original", "Оригинал", "Параллельные ряды с четырёхшаговым смещением — мягче и менее регулярно, чем татами."),
  rows("triangle", "Треугольник", "Ряды в виде треугольной волны, стежки образуют ряды мелких треугольников."),
  rows("waves", "Волны", "Плавные волнистые ряды.", [
    { key: "steps", label: "Шаги", min: 2, max: 12, step: 1, default: 4, help: "Точек иглы на полуволну. Больше шагов — более гладкие кривые." },
    { key: "amplitude", label: "Амплитуда", min: 0.2, max: 6, step: 0.1, default: 1, help: "Насколько далеко волна отклоняется вбок, в миллиметрах." },
  ]),
  rows("columns", "Колонки", "Ряды с совпадающими точками иглы — стежки выстраиваются в прямые колонки."),
  rows("offset-columns", "Смещённые колонки", "Как «Колонки», но каждый второй ряд сдвинут на полстежка."),
  motif("hearts-s", "Сердца S", "Решётка из маленьких сердец.", 3.5),
  motif("hearts-m", "Сердца M", "Решётка из средних сердец с внутренним сердцем.", 5.5),
  motif("hearts-l", "Сердца L", "Решётка из больших сердец с двумя внутренними сердцами.", 8),
  motif("diamonds-s", "Ромбы S", "Решётка из маленьких ромбов.", 3.5),
  motif("diamonds-m", "Ромбы M", "Решётка из средних ромбов с внутренним ромбом.", 5.5),
  motif("diamonds-l", "Ромбы L", "Решётка из больших ромбов с двумя внутренними ромбами.", 8),
  rows("zigzag", "Зигзаг", "Ряды зигзагообразных стежков через полосу, как широкий сатин.", [
    { key: "width", label: "Ширина полосы", min: 0.8, max: 8, step: 0.1, default: 2.5, help: "Ширина каждой зигзагообразной полосы." },
  ]),
  motif("circles-s", "Круги S", "Решётка из маленьких кругов.", 3.5),
  motif("circles-m", "Круги M", "Решётка из средних кругов с внутренним кольцом.", 5.5),
  motif("circles-l", "Круги L", "Решётка из больших кругов с двумя внутренними кольцами.", 8),
  rows("heartbeat", "Кардиограмма", "Ряды, которые идут ровно и затем всплесками, как на кардиограмме.", [
    { key: "intensity", label: "Интенсивность", min: 1, max: 5, step: 0.5, default: 2.5, help: "Высота всплесков." },
  ]),
  path("spiral", "Спираль", "Одна или несколько спиральных ветвей из центра.", [
    tightness,
    { key: "rotations", label: "Лучи", min: 1, max: 6, step: 1, default: 1, help: "Сколько спиральных ветвей расходится из центра." },
  ], { centred: true }),
  rows("staircase", "Лестница", "Ряды, поднимающиеся ступеньками.", [
    { key: "stepHeight", label: "Высота ступени", min: 0.2, max: 4, step: 0.1, default: 1, help: "На сколько поднимается каждая ступень, в миллиметрах." },
    { key: "steps", label: "Шаги", min: 1, max: 8, step: 1, default: 2, help: "Стежков по проступи перед следующим подъёмом." },
  ]),
  rows("rainfall", "Дождь", "Случайно смещённые и разной длины стежки, как капли дождя.", [
    { key: "chaos", label: "Хаос", min: 0, max: 1, step: 0.05, default: 0.5, help: "Насколько меняются длины стежков и начала рядов." },
    { key: "density", label: "Плотность", min: 0.4, max: 2, step: 0.1, default: 1, help: "Большее значение сближает ряды." },
  ]),
  motif("hexweave", "Шестиугольное плетение", "Решётка из шестиугольников с тремя спицами, как плетёные кубы.", 6),
  path("tornado", "Торнадо", "Изогнутые линии, закручивающиеся из центра.", [
    tightness,
    { key: "rotations", label: "Витки", min: 0.25, max: 4, step: 0.25, default: 1, help: "Сколько полных оборотов делает каждая линия к краю." },
  ], { centred: true }),
  path("streamlines", "Линии тока", "Линии тока вдоль угла стежка, изгибающиеся к нарисованным направляющим.", [
    { key: "separation", label: "Расстояние", min: 0.25, max: 3, step: 0.05, default: 0.5, help: "Расстояние между соседними линиями тока, в миллиметрах." },
  ], { guided: true }),
  path("circular", "Концентрические круги", "Концентрические кольца вокруг перемещаемого центра.", [], { centred: true }),

  motif("brick", "Кирпичная кладка", "Контуры кирпичей: прямоугольники со смещением в каждом втором ряду.", 5, "lilo"),
  motif("herringbone", "Ёлочка", "Диагональные штрихи, чередующие направление по столбцам.", 4, "lilo"),
  motif("basketweave", "Корзинное плетение", "Квадратные блоки из трёх параллельных линий, чередуя горизонталь и вертикаль.", 6, "lilo"),
  motif("scales", "Чешуя", "Дуги перекрывающейся рыбьей чешуи.", 5, "lilo"),
  motif("stars", "Звёзды", "Решётка из пятиконечных звёзд.", 5, "lilo"),
  motif("chevrons", "Шевроны", "Сложенные буквы V, сливающиеся в зигзагообразные линии.", 4, "lilo"),
  rows("crosshatch", "Перекрёстная штриховка", "Два набора тонких линий под прямым углом.", [
    { key: "pitch", label: "Шаг линий", min: 0.6, max: 6, step: 0.1, default: 1.4, help: "Расстояние между линиями в каждом направлении." },
  ], "lilo", false),
  path("sunburst", "Солнечные лучи", "Прямые лучи, расходящиеся из центра.", [
    { key: "pitch", label: "Шаг лучей", min: 0.4, max: 5, step: 0.1, default: 1.2, help: "Расстояние между соседними лучами на внешнем крае." },
  ], { centred: true, underlay: false }, "lilo"),
  path("contour", "Контур", "Повторы контура фигуры, уходящие к середине.", [
    { key: "pitch", label: "Шаг колец", min: 0.3, max: 4, step: 0.1, default: 0.6, help: "Расстояние между кольцами." },
  ], {}, "lilo"),
  path("stipple", "Точечная заливка", "Случайная сетка из коротких стежков.", [
    { key: "pitch", label: "Расстояние точек", min: 0.8, max: 5, step: 0.1, default: 1.8, help: "Среднее расстояние между точками." },
  ], { underlay: false }, "lilo"),
  motif("honeycomb", "Соты", "Контуры шестиугольников с общими рёбрами.", 5, "lilo"),
  rows("plaid", "Клетка", "Полосы из трёх плотных линий, пересекающиеся под прямым углом с промежутками.", [
    { key: "pitch", label: "Шаг полос", min: 2, max: 12, step: 0.5, default: 4, help: "Расстояние от одной полосы до следующей." },
  ], "lilo", false),
];

export const FILL_PATTERN_IDS: readonly string[] = FILL_PATTERNS.map((p) => p.id);

export const DEFAULT_FILL_PATTERN = "tatami";

export function patternInfo(id: string | undefined): PatternInfo {
  return FILL_PATTERNS.find((p) => p.id === (id ?? DEFAULT_FILL_PATTERN)) ?? FILL_PATTERNS[0];
}

/** A pattern's setting value: the object's override, else the default. */
export function patternValue(id: string | undefined, params: Record<string, number> | undefined, key: string): number {
  const s = patternInfo(id).settings.find((x) => x.key === key);
  const v = params?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : (s?.default ?? 0);
}