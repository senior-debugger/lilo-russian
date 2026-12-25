/**
 * Placement guides: translucent outlines of where a design usually goes on a garment, with the largest
 * design that usually looks right there. These are APPROXIMATE rules of thumb from common tailoring and
 * embroidery practice (not from a standard, and not checked against a manufacturer): a tailor's own
 * pattern always wins. Sizes in mm, centred on the hoop's centre.
 */

export type PlacementKind = "rect" | "cap" | "cuff" | "pocket";

export interface PlacementGuide {
  id: string;
  label: string;
  /** The garment area, mm. */
  widthMm: number;
  heightMm: number;
  /** The largest design that usually looks right there, mm. */
  maxDesignMm: { w: number; h: number };
  kind: PlacementKind;
  /** One line shown with the guide. */
  note: string;
}

export const PLACEMENT_GUIDES: readonly PlacementGuide[] = [
  {
    id: "suit-lining-pocket",
    label: "Подкладка пиджака, внутренний карман",
    widthMm: 150,
    heightMm: 170,
    maxDesignMm: { w: 90, h: 40 },
    kind: "pocket",
    note: "Область вокруг внутреннего нагрудного кармана подкладки. Монограмма или имя помещается над клапаном; не заходите на швы.",
  },
  {
    id: "shirt-cuff",
    label: "Манжета рубашки",
    widthMm: 100,
    heightMm: 70,
    maxDesignMm: { w: 40, h: 25 },
    kind: "cuff",
    note: "Лицевая сторона цилиндрической манжеты. Инициалы высотой около 25 мм — над краем петли под пуговицу.",
  },
  {
    id: "cap-front",
    label: "Перед кепки",
    widthMm: 140,
    heightMm: 60,
    maxDesignMm: { w: 110, h: 50 },
    kind: "cap",
    note: "Передняя панель жёсткой кепки в развёртке. Обычный предел около 110 × 50 мм; нужна рамка для кепок.",
  },
  {
    id: "garment-bag-panel",
    label: "Панель чехла для одежды",
    widthMm: 400,
    heightMm: 600,
    maxDesignMm: { w: 200, h: 120 },
    kind: "rect",
    note: "Верхняя передняя часть чехла. Логотип шириной около 200 мм, на ладонь ниже верхнего шва.",
  },
  {
    id: "left-chest",
    label: "Левая грудь",
    widthMm: 160,
    heightMm: 160,
    maxDesignMm: { w: 100, h: 100 },
    kind: "rect",
    note: "Левая сторона передней части рубашки или пиджака. Логотип до около 100 мм (4 дюйма) — обычный предел.",
  },
];

export const findPlacementGuide = (id: string | null | undefined): PlacementGuide | undefined => PLACEMENT_GUIDES.find((g) => g.id === id);

export interface PlacementCheck {
  fits: boolean;
  /** How far the design is over the recommended maximum, mm per axis (0 = within). */
  overMm: { w: number; h: number };
}

/** Is a design of `size` within the guide's recommended maximum? */
export function checkPlacement(guide: PlacementGuide, size: { w: number; h: number }): PlacementCheck {
  const w = Math.max(0, size.w - guide.maxDesignMm.w);
  const h = Math.max(0, size.h - guide.maxDesignMm.h);
  return { fits: w <= 1e-9 && h <= 1e-9, overMm: { w, h } };
}