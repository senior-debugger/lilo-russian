import type { FillParams } from "../model";
import { DEFAULTS } from "./defaults";

/**
 * Sewing presets: fabric x thread weight x quality, the single source for every number that depends
 * on what is being sewn on and with what. The auto-digitizer reads `resolveSewingSetup(...).engine`;
 * the UI renders the labels, descriptions and the "Before you sew" checklist from the same tables.
 *
 * Where the numbers come from (researched 2026-10-03; all are practitioner guidance, not a vendor
 * spec, so every figure is a STARTING POINT to confirm with a test sew-out. UNVERIFIED = recalled
 * from general digitizing practice, no source found):
 *
 *  [IS-SATIN]  Ink/Stitch satin column docs, https://inkstitch.org/docs/stitches/satin-column/
 *              (centre-walk "may be all you need for thin columns", contour underlay for small and
 *              medium widths, zig-zag + contour = "German underlay", wide/challenging: all three;
 *              pull compensation grows outward from the column centre by a fixed length per side).
 *  [IS-SRC]    Ink/Stitch source defaults, lib/elements/satin_column/satin_column.py and
 *              lib/elements/fill_stitch.py (GPL-3, ported here as ideas): short stitch distance
 *              0.25 mm and inset 15 %, contour underlay inset 0.4 mm, zig-zag underlay 3 mm
 *              peak-to-peak, fill underlay row spacing 3x the top spacing, underlay at 90 deg.
 *  [IS-FILL]   https://inkstitch.org/docs/stitches/fill-stitch/ (underlay = perpendicular fill with
 *              much wider spacing; "the goal is to flatten the fabric and give the top stitches rails").
 *  [EH-WILCOM] embroideryhooping.com, "Wilcom satin stitch settings that actually stitch clean":
 *              0.38-0.40 mm satin spacing for cotton/twill, centre run under 2 mm, edge run + double
 *              zig-zag from 7 mm, stitch length 1.5-12 mm, 60 wt with 65/9-70/10 needles for micro text,
 *              pull comp 0.17 mm default and 0.30 mm for bold/thin columns.
 *  [EH-THEORY] embroideryhooping.com, "Embroidery digitizing theory that improves your sew-out": underlay
 *              by width (<3 centre run, 3-5 zig-zag or edge run, >5 double zig-zag/tatami), pull comp
 *              0.20-0.40 mm (knits towards 0.40), towel: tear-away + water-soluble topping, heavy
 *              zig-zag + edge run, no satin under 2 mm; leather/vinyl: medium tear-away, 75/11 sharp,
 *              spacing about 0.60 mm; knit: 2.5 oz cut-away, taut but not stretched.
 *  [HS-CHEAT]  hoopingstation.com digitizing cheat sheet: satin minimum 1.5 mm, sweet spot 2-9 mm,
 *              "density 0.40 mm" is the gap between stitch lines (lower = denser).
 *  [TD-PULL]   truedigitizing.com pull/push compensation guide: 0.15-0.2 mm for 2-4 mm columns,
 *              0.25-0.3 mm for 5-7 mm, push (fill) 0.3-0.4 mm, extra on stretchy fabric.
 *  [MF-60WT]   maggieframes.com on 60 wt: 65/9 needle (70/10 or 75/11 for tougher cloth), spacing about
 *              0.35-0.40 mm, minimum stitch about 1.0 mm, cut-away gives the cleanest small detail,
 *              5-6 mm block letters shrink to about 3 mm.
 *  [NAA]       naandesigns.com, 40 vs 60 wt: swapping the cone without changing the file loses coverage.
 *
 * UNIT NOTE: satin "density" is the commercial same-side spacing, mm between two needle penetrations on
 * the same side of the column (Hatch "stitch spacing", Wilcom "density 0.40"), and `SatinParams.densityMm`
 * stores exactly that; stitchjs takes it unchanged. The numbers live in `defaults.ts`.
 */

export type Quality = "standard" | "premium";
export type ThreadWeight = 40 | 60;
export type FabricId = "suiting" | "shirting" | "twill" | "knit" | "denim" | "towel" | "leather";
/** Names older callers use: "woven" is suiting, "cap" is twill. */
export type FabricInput = FabricId | "woven" | "cap";

export const FABRIC_ALIASES: Readonly<Record<"woven" | "cap", FabricId>> = { woven: "suiting", cap: "twill" };
export const canonicalFabric = (f: FabricInput): FabricId => (f === "woven" || f === "cap" ? FABRIC_ALIASES[f] : f);

export interface SewingSetupInput {
  fabric?: FabricInput;
  threadWeight?: ThreadWeight;
  quality?: Quality;
}

export interface NeedleAdvice {
  /** Metric/imperial size, e.g. "75/11". */
  size: string;
  /** Point type, e.g. "sharp" or "ballpoint". */
  type: "sharp" | "ballpoint" | "leather/wedge";
  note: string;
}

export interface StabiliserAdvice {
  type: "cut-away" | "tear-away" | "no-show mesh";
  weight: string;
  note: string;
}

/** The numbers the auto-digitizer takes from a fabric. */
export interface FabricEngine {
  /** Multiplies the width-scaled satin pull compensation (1 = woven suiting). */
  pullCompFactor: number;
  /** Multiplies satin and fill line spacing (above 1 = looser, fewer stitches). */
  densityFactor: number;
  /** Scales the width at which heavier underlay starts (below 1 = heavier underlay on narrower columns). */
  underlayBias: number;
  /** Wide columns get a zig-zag underlay on top of the edge walk. Off where it would perforate or bulk. */
  zigzagUnderlay: boolean;
  /** Fill pull compensation per side, mm. */
  fillPullCompMm: number;
  /** Narrowest satin column worth sewing on this cloth, mm (finer ones sink into the pile or the weave). */
  minSatinFloorMm: number;
}

export interface FabricPreset {
  id: FabricId;
  label: string;
  description: string;
  needle: NeedleAdvice;
  stabiliser: StabiliserAdvice;
  topping: "none" | "water-soluble";
  hooping: string[];
  engine: FabricEngine;
  /** Source ids from the list above (or UNVERIFIED). */
  sources: string[];
}

export const FABRICS: Readonly<Record<FabricId, FabricPreset>> = {
  suiting: {
    id: "suiting",
    label: "Костюмная ткань (шерсть / смеси)",
    description: "Пиджачная и другая плотная ткань. Держит форму — самый простой случай.",
    needle: { size: "75/11", type: "sharp", note: "Острая новая игла проходит плотное переплетение, не раздвигая нити." },
    stabiliser: { type: "cut-away", weight: "средняя, около 1,5–2 oz (50–60 г/м²)", note: "Отрезаемая подложка удерживает тонкие засечки при носке; обрежьте близко к строчке." },
    topping: "none",
    hooping: ["Закрепите ткань вместе с подложкой в пяльцах, натянув как барабан, но без растяжения.", "Не зажимайте готовую полочку пиджака в обруче — лучше фиксируйте на клеевой подложке, чтобы не осталось следов."],
    engine: { pullCompFactor: 1, densityFactor: 1, underlayBias: 1, zigzagUnderlay: true, fillPullCompMm: 0.2, minSatinFloorMm: 0 },
    sources: ["CAL woven baseline 0.40 / pull 0.15-0.20", "EXTRAPOLATED from woven for suiting"],
  },
  shirting: {
    id: "shirting",
    label: "Рубашечная / подкладочная (лёгкая ткань)",
    description: "Тонкий хлопок, шёлк или подкладка. Легко мнётся и заметны отверстия от иглы — настройки мягче и реже.",
    needle: { size: "70/10", type: "sharp", note: "Тонкое острие — меньше отверстия; 65/9 для самого тонкого шёлка." },
    stabiliser: { type: "no-show mesh", weight: "лёгкая, около 1 oz (30 г/м²)", note: "Мягкая сетчатая отрезаемая подложка, не просвечивает и не царапает; отрывная оставляет дырки вдоль строчки." },
    topping: "none",
    hooping: ["Натягивайте слабо: ткань должна лежать ровно, без натяжения.", "Подкладка без складок и волн в пяльцах."],
    engine: { pullCompFactor: 1, densityFactor: 1, underlayBias: 1.25, zigzagUnderlay: true, fillPullCompMm: 0.2, minSatinFloorMm: 0 },
    sources: ["CAL woven baseline", "EXTRAPOLATED from woven for shirting; UNVERIFIED underlay bias 1.25"],
  },
  twill: {
    id: "twill",
    label: "Саржа / кепки",
    description: "Хлопковая саржа, чиносы и жёсткие кепки. Стабильная, но плотная ткань «съедает» тонкие линии — нужно больше подложки.",
    needle: { size: "75/11", type: "sharp", note: "80/12 на толстых кепках или если рвётся нить." },
    stabiliser: { type: "cut-away", weight: "средняя, 2 oz (60 г/м²)", note: "На кепках — плотная отрывная или кепочная подложка и рамка для кепок." },
    topping: "none",
    hooping: ["Саржу натяните как барабан.", "Кепки: рамка для кепок, шов по центру."],
    engine: { pullCompFactor: 1, densityFactor: 1.06, underlayBias: 0.85, zigzagUnderlay: true, fillPullCompMm: 0.2, minSatinFloorMm: 0 },
    sources: ["CAL twill density 0.40-0.45 (0.425 used)", "UNVERIFIED underlay bias 0.85"],
  },
  knit: {
    id: "knit",
    label: "Трикотаж / поло / джерси",
    description: "Эластичная ткань. Смещается под иглой — нужна плотная подложка, больше компенсации по краю и надёжная подложка стежками.",
    needle: { size: "75/11", type: "ballpoint", note: "Шариковая игла проходит между петлями, не разрывая их." },
    stabiliser: { type: "cut-away", weight: "средне-тяжёлая, 2,5 oz (75 г/м²)", note: "На трикотаже только отрезаемая подложка; отрывная даёт растяжение и деформацию после стирки." },
    topping: "none",
    hooping: ["Натянуто, но без растягивания: растянутый трикотаж в пружинит и мнётся вокруг рисунка.", "Магнитные пяльцы держат трикотаж без вытягивания."],
    engine: { pullCompFactor: 1.8, densityFactor: 1.19, underlayBias: 0.8, zigzagUnderlay: true, fillPullCompMm: 0.4, minSatinFloorMm: 1.5 },
    sources: ["CAL knit pull 0.35-0.40 (0.36 = 0.20 x 1.8)", "CAL pique density 0.45-0.50 (0.475 used)", "EH-THEORY"],
  },
  denim: {
    id: "denim",
    label: "Деним",
    description: "Плотный тугой хлопок. Выдержит плотную вышивку, но ломает тонкие иглы.",
    needle: { size: "90/14", type: "sharp", note: "Игла для джинсов (80/12 на лёгком дениме); тонкая погнётся или сломается." },
    stabiliser: { type: "cut-away", weight: "средняя, 2 oz (60 г/м²)", note: "Отрывная допустима на тяжёлом нерстяжимом дениме." },
    topping: "none",
    hooping: ["Натяните как барабан; толстые швы не под рисунком."],
    engine: { pullCompFactor: 1, densityFactor: 1, underlayBias: 0.85, zigzagUnderlay: true, fillPullCompMm: 0.2, minSatinFloorMm: 0 },
    sources: ["CAL denim density 0.35-0.45 (0.40 used)", "UNVERIFIED denim needle and underlay bias"],
  },
  towel: {
    id: "towel",
    label: "Полотенце / махра / флис",
    description: "Ворсовая ткань. Стежки уходят в петли — тонкие линии пропадают; берите крупнее формы и водорастворимый верхний слой.",
    needle: { size: "75/11", type: "sharp", note: "80/12 при глубоком ворсе." },
    stabiliser: { type: "tear-away", weight: "средняя", note: "Плюс смываемый верхний слой, чтобы нить лежала над ворсом." },
    topping: "water-soluble",
    hooping: ["Закрепите подложку и ткань вместе, не придавливая ворс.", "Положите водорастворимый слой сверху перед вышивкой и снимите после."],
    engine: { pullCompFactor: 1.5, densityFactor: 1.6, underlayBias: 0.75, zigzagUnderlay: true, fillPullCompMm: 0.35, minSatinFloorMm: 2 },
    sources: ["CAL terry density 0.55-0.70 (0.64 used), heavy zig-zag + topping", "EH-THEORY", "UNVERIFIED pull factor 1.5"],
  },
  leather: {
    id: "leather",
    label: "Кожа / экокожа / винил",
    description: "Каждое отверстие от иглы навсегда. Реже стежки и лёгкая подложка, чтобы не получилась перфорация.",
    needle: { size: "75/11", type: "leather/wedge", note: "Острая или кожаная игла, не тяжёлая — меньше отверстий." },
    stabiliser: { type: "tear-away", weight: "средняя", note: "Только отрывная: отрезаемая дубеет и виден срез." },
    topping: "none",
    hooping: ["Кожу в обруч не закрепляйте — остаётся кольцо: на клеевой подложке, зажимами или лентой.", "Пробная вышивка на обрезке: распороть без следов нельзя."],
    engine: { pullCompFactor: 0.8, densityFactor: 1.3, underlayBias: 1.3, zigzagUnderlay: false, fillPullCompMm: 0.15, minSatinFloorMm: 1.5 },
    sources: ["CAL leather density 0.45-0.60 (0.52 used)", "UNVERIFIED pull factor and underlay bias"],
  },
};

export interface ThreadPreset {
  weight: ThreadWeight;
  label: string;
  description: string;
  needle: string;
  /** Multiplies satin and fill line spacing: finer thread needs lines closer together for the same cover. */
  densityFactor: number;
  /** Narrowest premium satin column, mm. */
  premiumMinSatinMm: number;
  /** Smallest block letter height that stays legible, mm (informational). */
  minLetterHeightMm: number;
  sources: string[];
}

export const THREAD_WEIGHTS: Readonly<Record<ThreadWeight, ThreadPreset>> = {
  40: {
    weight: 40,
    label: "40 нитей (стандарт)",
    description: "Обычная вышивальная нить. Хорошее покрытие колонок и заливок; буквы от около 6 мм; 60 нитей — от около 4 мм.",
    needle: "75/11 на большинстве тканей (70/10 на подкладке)",
    densityFactor: 1,
    premiumMinSatinMm: DEFAULTS.satin.minWidthMm.premium40,
    minLetterHeightMm: DEFAULTS.satin.minCapHeightMm.w40,
    sources: ["EH-WILCOM", "MF-60WT"],
  },
  60: {
    weight: 60,
    label: "60 нитей (тонкая)",
    description: "Тоньше — для мелкой чёткой детали. Плотность сатина 0,35 мм вместо 0,40 (примерно на 12 % плотнее), допускаются более узкие колонки. Не подставляйте в файл под 40 нитей без переоцифровки: покрытие падает.",
    needle: "65/9 или 70/10 (75/11 на плотной ткани)",
    densityFactor: 0.875,
    premiumMinSatinMm: DEFAULTS.satin.minWidthMm.premium60,
    minLetterHeightMm: DEFAULTS.satin.minCapHeightMm.w60,
    sources: ["MF-60WT", "NAA", "CAL 60 wt density 0.35 (= 0.40 x 0.875)"],
  },
};

export interface QualityPreset {
  quality: Quality;
  label: string;
  /** Plain-English "what changes". */
  summary: string;
  /**
   * Typical stitch count relative to Standard on logo-style artwork. Measured (about 1.2x to 1.6x) on a high-contrast serif
   * wordmark and on the DOVE fixture (see engine/src/autodigitize/premium.test.ts); it varies by design.
   */
  stitchCountMultiplier: number;
}

export const QUALITIES: Readonly<Record<Quality, QualityPreset>> = {
  standard: {
    quality: "standard",
    label: "Стандарт",
    summary: "Базовые настройки авто-оцифровки: фиксированная плотность 0,40 мм и подложка по ширине колонки, тонкие штрихи — одной беговой линией. Быстро и предсказуемо.",
    stitchCountMultiplier: 1,
  },
  premium: {
    quality: "premium",
    label: "Премиум",
    summary:
      "Настройки профессионального оцифровщика: шаг и компенсация стягивания по ширине колонки, подложка по ширине, тонкие штрихи — узкий сатин вместо бледной линии, у заливок обход края и поперечная подложка, стыкующиеся колонки подрезаются с лёгким нахлёстом.",
    stitchCountMultiplier: 1.3,
  },
};

/** What the auto-digitizer takes. `legacy` modes reproduce the original output exactly. */
export interface SewingEngineParams {
  quality: Quality;
  fabric: FabricId;
  threadWeight: ThreadWeight;
  /** Narrowest satin column (mm); thinner strokes become `hairlines`. */
  minSatinWidthMm: number;
  /** Shortest centre-line piece kept (mm). */
  minRunMm: number;
  /** Strokes below `minSatinWidthMm` become narrow satin at that width (else a single/triple run). */
  hairlinesAsSatin: boolean;
  /** Hairlines shorter than this (mm) are a triple run instead of narrow satin. */
  hairlineSatinMinLengthMm: number;
  /** `legacy`: fixed density and the original underlay/pull rules. `width-scaled`: per column width. */
  satinMode: "legacy" | "width-scaled";
  /** Premium satin density (mm between needle penetrations on the same side) for columns up to 1.5 mm wide (small text), mm. */
  satinDensityNarrowMm: number;
  /** Same, for columns 2.5 to 5 mm wide. */
  satinDensityMediumMm: number;
  /** Standard (fixed-density) quality: the one density for every column, mm. */
  satinDensityStandardMm: number;
  /** Same, for columns 8 mm and wider (eases in between), mm. */
  satinDensityWideMm: number;
  /** Multiplies the satin pull compensation. */
  pullCompFactor: number;
  /** Underlay thresholds scale (see `FabricEngine.underlayBias`). */
  underlayBias: number;
  zigzagUnderlay: boolean;
  /** Split columns wider than this (mm) into staggered halves; null = never. */
  splitMaxWidthMm: number | null;
  /** Shorten stitches on the inside of tight curves. */
  shortStitches: boolean;
  /** Target overlap (mm) where columns meet; null = leave the strips as the skeleton cut them. */
  junctionOverlapMm: number | null;
  /** Overrides for the fill stitch settings of generated fills. */
  fill: Partial<FillParams>;
}

export interface SewingSetup {
  input: Required<SewingSetupInput>;
  fabric: FabricPreset;
  thread: ThreadPreset;
  quality: QualityPreset;
  engine: SewingEngineParams;
  /** Plain-English "Before you sew" card, one line per item. */
  checklist: string[];
  /** One or two sentences describing the setup. */
  summary: string;
}

export const DEFAULT_SEWING_SETUP: Required<SewingSetupInput> = { fabric: "suiting", threadWeight: 40, quality: "standard" };

const round = (v: number, d = 3): number => Math.round(v * 10 ** d) / 10 ** d;

/**
 * Premium satin density, 40 wt, same-side spacing: 0.45 on columns up to 1.5 mm (small text), 0.38 from
 * 2.5 to 5 mm, 0.42 from 8 mm [CAL]. Never tighter than 0.35 (scaled with the thread), never looser than 0.70.
 */
const DENSITY_NARROW_MM = DEFAULTS.satin.premiumDensityNarrowMm;
const DENSITY_MEDIUM_MM = DEFAULTS.satin.premiumDensityMediumMm;
const DENSITY_WIDE_MM = DEFAULTS.satin.premiumDensityWideMm;
const DENSITY_CEIL_MM = DEFAULTS.satin.densityCeilMm;

/** Resolve a setup (any field optional) into engine parameters, a checklist and a summary. Pure. */
export function resolveSewingSetup(input: SewingSetupInput = {}): SewingSetup {
  const fabricId = canonicalFabric(input.fabric ?? DEFAULT_SEWING_SETUP.fabric);
  const weight: ThreadWeight = input.threadWeight === 60 ? 60 : 40;
  const quality: Quality = input.quality === "premium" ? "premium" : "standard";
  const fabric = FABRICS[fabricId];
  const thread = THREAD_WEIGHTS[weight];
  const q = QUALITIES[quality];
  const fe = fabric.engine;
  const premium = quality === "premium";

  const spacingFactor = fe.densityFactor * thread.densityFactor;
  const densityFloor = DEFAULTS.satin.densityFloorMm * Math.min(1, thread.densityFactor);
  const clampDensity = (v: number) => round(Math.min(DENSITY_CEIL_MM, Math.max(densityFloor, v)));
  const fillRow = round(Math.min(DEFAULTS.fill.rowSpacingMaxMm, Math.max(DEFAULTS.fill.rowSpacingMinMm, DEFAULTS.fill.rowSpacingMm * spacingFactor)));

  const fill: Partial<FillParams> = premium
    ? {
        rowSpacingMm: fillRow,
        // [CAL][IS-SRC] fill stitch length 4 mm (3 to 4.5).
        stitchLengthMm: DEFAULTS.fill.stitchLengthMm,
        pullCompMm: fe.fillPullCompMm,
        underlay: true,
        // [CAL][IS-FILL] perpendicular underlay 3 to 4 mm apart, inset 0.4 so it hides under the top.
        underlays: [{ angleDeg: 135, spacingMm: DEFAULTS.fill.underlayRowSpacingMm, stitchLengthMm: DEFAULTS.fill.underlayStitchMm, insetMm: DEFAULTS.fill.underlayInsetMm }],
        edgeWalk: { insetMm: DEFAULTS.fill.premiumEdgeWalkInsetMm, stitchLengthMm: DEFAULTS.fill.premiumEdgeWalkStitchMm },
        edgeRun: true,
      }
    : { pullCompMm: round(DEFAULTS.fill.pullCompMm * fe.pullCompFactor) };

  const minSatin = Math.max(premium ? thread.premiumMinSatinMm : DEFAULTS.satin.minWidthMm.standard, fe.minSatinFloorMm);
  const engine: SewingEngineParams = {
    quality,
    fabric: fabricId,
    threadWeight: weight,
    minSatinWidthMm: minSatin,
    minRunMm: DEFAULTS.run.minRunMm,
    hairlinesAsSatin: premium,
    hairlineSatinMinLengthMm: DEFAULTS.satin.hairlineSatinMinLengthMm,
    satinMode: premium ? "width-scaled" : "legacy",
    satinDensityNarrowMm: clampDensity(DENSITY_NARROW_MM * spacingFactor),
    satinDensityMediumMm: clampDensity(DENSITY_MEDIUM_MM * spacingFactor),
    satinDensityWideMm: clampDensity(DENSITY_WIDE_MM * spacingFactor),
    satinDensityStandardMm: clampDensity(DEFAULTS.satin.densityMm * spacingFactor),
    pullCompFactor: fe.pullCompFactor,
    underlayBias: fe.underlayBias,
    zigzagUnderlay: fe.zigzagUnderlay,
    // [CAL] split above 8 mm (hard cap 12.1); Lilo splits earlier (`DEFAULTS.satin.splitMm`) so legs stay under 7 mm. Both qualities.
    splitMaxWidthMm: DEFAULTS.satin.splitMm,
    shortStitches: premium,
    junctionOverlapMm: DEFAULTS.satin.junctionOverlapMm,
    fill,
  };

  const checklist = [
    `Ткань: ${fabric.label}. ${fabric.description}`,
    `Игла: ${fabric.needle.size} ${fabric.needle.type}${weight === 60 ? ` (для нити 60 нитей: ${thread.needle})` : ""}. ${fabric.needle.note} Начните с новой.`,
    `Подложка: ${fabric.stabiliser.type}, ${fabric.stabiliser.weight}. ${fabric.stabiliser.note}`,
    fabric.topping === "water-soluble" ? "Верхний слой: положите водорастворимую плёнку на зону, чтобы стежки не ушли в ворс." : "Верхний слой: не нужен.",
    ...fabric.hooping.map((h) => `Закрепление: ${h}`),
    `Нить: ${thread.label} сверху${weight === 60 ? "; в шпульке такая же (60 нитей)" : "; в шпульке обычно нить 60 нитей"}. На изнанке сатина должна слегка просвечивать нить шпульки.`,
    "Сначала пробный проход на обрезке той же ткани и подложки: проверьте тонкие линии, «ножку» W и стыки, затем основное изделие.",
    "На первом проходе снизьте скорость (около 600–700 стежков в минуту) и проследите первую минуту.",
  ];

  const summary = `${q.label}, ${fabric.label.toLowerCase()}, ${thread.label}: ${
    premium
      ? `плотность сатина ${engine.satinDensityMediumMm}–${engine.satinDensityNarrowMm} мм по ширине, узкая колонка от ${engine.minSatinWidthMm} мм, подложка по ширине.`
      : `фиксированная плотность сатина ${engine.satinDensityStandardMm} мм` + (fe.pullCompFactor !== 1 ? `, компенсация стягивания ${Math.round(fe.pullCompFactor * 100)} %.` : ".")
  }`;

  return { input: { fabric: fabricId, threadWeight: weight, quality }, fabric, thread, quality: q, engine, checklist, summary };
}

/** The smallest letter (cap height, mm) that stays legible with this thread weight: 6 mm at 40 wt, 4 mm at 60 wt. */
export const minLetterHeightFor = (threadWeight: ThreadWeight | undefined): number => THREAD_WEIGHTS[threadWeight === 60 ? 60 : 40].minLetterHeightMm;

/** Narrowest satin column for custom-font lettering: 1.5 mm, except Premium with 60 wt thread, which allows 1.0 mm. */
export const customMinColumnFor = (quality: Quality | undefined, threadWeight?: ThreadWeight): number => {
  const m = DEFAULTS.lettering.customMinColumnMm;
  return quality === "premium" ? (threadWeight === 60 ? m.premium60 : m.premium40) : m.standard;
};

/**
 * Plain-English warning when letters are too small for the thread in the Sewing setup, or null. Applies to
 * every font (built-in or your own).
 */
export function letterHeightWarning(heightMm: number, threadWeight: ThreadWeight | undefined): string | null {
  const weight: ThreadWeight = threadWeight === 60 ? 60 : 40;
  const min = minLetterHeightFor(weight);
  if (heightMm >= min - 1e-6) return null;
  const fmt = (n: number) => String(Math.round(n * 10) / 10);
  return weight === 40
    ? `Буквы ниже ${min} мм сливаются с нитью 40 нитей (сейчас ${fmt(heightMm)} мм). Увеличьте высоту или в настройках вышивки выберите нить 60 нитей (от ${minLetterHeightFor(60)} мм).`
    : `Буквы ниже ${min} мм сливаются даже с нитью 60 нитей (сейчас ${fmt(heightMm)} мм). Увеличьте высоту.`;
}

export const FABRIC_IDS: readonly FabricId[] = Object.keys(FABRICS) as FabricId[];
export const THREAD_WEIGHT_IDS: readonly ThreadWeight[] = [40, 60];
export const QUALITY_IDS: readonly Quality[] = ["standard", "premium"];
