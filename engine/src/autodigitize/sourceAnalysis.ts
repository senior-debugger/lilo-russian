import { prep, type Prepped } from "./prep";
import type { ImageDataLike } from "./types";

/** How well an image fits flat logo auto-digitize (computed after `prep`). */
export interface SourceAnalysis {
  /** True when the image looks like a photo, illustration with shading, or heavy texture. */
  complex: boolean;
  /** Share of pixels marked foreground (0..1). */
  fgShare: number;
  /** Share of foreground pixels that look like flat interior colour (0..1). */
  flatShare: number;
  /** Approximate distinct colours in a foreground sample, after 5-bit quantisation. */
  uniqueColours: number;
  /** Mean luminance variation of flat interior pixels in 8×8 blocks (higher = more texture/gradient). */
  blockVariance: number;
  /** Bbox of foreground in prep pixel space (full image when no crop). */
  fgBounds: { x0: number; y0: number; x1: number; y1: number };
}

const EDGE_THRESHOLD = 28;

function flatMaskOnPrepped(p: Prepped): Uint8Array {
  const { width: w, height: h, rgb, fg } = p;
  const flat = new Uint8Array(w * h);
  const d = (a: number, b: number) =>
    Math.hypot(rgb[a * 3] - rgb[b * 3], rgb[a * 3 + 1] - rgb[b * 3 + 1], rgb[a * 3 + 2] - rgb[b * 3 + 2]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!fg[i]) continue;
      const edge =
        (x < w - 1 && d(i, i + 1) > EDGE_THRESHOLD) || (y < h - 1 && d(i, i + w) > EDGE_THRESHOLD);
      if (!edge) flat[i] = 1;
    }
  }
  return flat;
}

function foregroundBounds(p: Prepped): SourceAnalysis["fgBounds"] {
  const { width: w, height: h, fg } = p;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!fg[y * w + x]) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return { x0: 0, y0: 0, x1: w - 1, y1: h - 1 };
  return { x0, y0, x1, y1 };
}

function uniqueColourEstimate(p: Prepped, flat: Uint8Array, maxSamples = 12_000): number {
  const { width: w, rgb, fg } = p;
  const seenFlat = new Set<number>();
  const seenFg = new Set<number>();
  let flatSamples = 0;
  const stride = Math.max(1, Math.floor((w * p.height) / maxSamples));
  const keyOf = (i: number) => ((rgb[i * 3] >> 3) << 10) | ((rgb[i * 3 + 1] >> 3) << 5) | (rgb[i * 3 + 2] >> 3);
  for (let i = 0; i < w * p.height; i += stride) {
    if (!fg[i]) continue;
    const key = keyOf(i);
    seenFg.add(key);
    if (flat[i]) {
      seenFlat.add(key);
      flatSamples++;
    }
    if (seenFg.size > 512) break;
  }
  // Anti-aliased edges invent extra colours; interiors carry the real palette.
  return flatSamples >= 8 ? seenFlat.size : seenFg.size;
}

function meanBlockVariance(p: Prepped, flat: Uint8Array): number {
  const { width: w, height: h, rgb, fg } = p;
  const bs = 8;
  let sum = 0;
  let blocks = 0;
  for (let y0 = 0; y0 < h; y0 += bs) {
    for (let x0 = 0; x0 < w; x0 += bs) {
      const vals: number[] = [];
      for (let y = y0; y < Math.min(h, y0 + bs); y++) {
        for (let x = x0; x < Math.min(w, x0 + bs); x++) {
          const i = y * w + x;
          if (!fg[i] || !flat[i]) continue;
          vals.push(0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]);
        }
      }
      if (vals.length < 4) continue;
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const v = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
      sum += Math.sqrt(v);
      blocks++;
    }
  }
  return blocks > 0 ? sum / blocks : 0;
}

/** Score raster artwork complexity after background separation. */
export function analyzePrepped(p: Prepped): SourceAnalysis {
  const n = p.width * p.height;
  let fgCount = 0;
  for (let i = 0; i < n; i++) if (p.fg[i]) fgCount++;
  const fgShare = fgCount / Math.max(1, n);
  const flat = flatMaskOnPrepped(p);
  let flatCount = 0;
  for (let i = 0; i < n; i++) if (p.fg[i] && flat[i]) flatCount++;
  const flatShare = fgCount > 0 ? flatCount / fgCount : 1;
  const uniqueColours = uniqueColourEstimate(p, flat);
  const blockVariance = meanBlockVariance(p, flat);
  const fgBounds = foregroundBounds(p);
  const complex =
    uniqueColours >= 18 ||
    flatShare < 0.38 ||
    blockVariance >= 14 ||
    (fgShare > 0.82 && flatShare < 0.45);

  return { complex, fgShare, flatShare, uniqueColours, blockVariance, fgBounds };
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CroppedPrepped {
  prepped: Prepped;
  /** Offset in the parent `prep` image; (0,0) when nothing was cropped. */
  offset: CropRect;
  /** Parent size before crop (for reference-layer alignment). */
  parentWidth: number;
  parentHeight: number;
}

const MIN_CROP_PAD_PX = 4;
const MIN_CROP_PAD_FRAC = 0.02;

/**
 * Trim empty margins around foreground. Skips when the bbox already covers most of the frame.
 */
export function cropPreppedToForeground(p: Prepped): CroppedPrepped {
  const parentWidth = p.width;
  const parentHeight = p.height;
  const b = foregroundBounds(p);
  const bw = b.x1 - b.x0 + 1;
  const bh = b.y1 - b.y0 + 1;
  const full = bw * bh;
  const parentArea = parentWidth * parentHeight;
  if (full >= parentArea * 0.92) {
    return { prepped: p, offset: { x: 0, y: 0, width: parentWidth, height: parentHeight }, parentWidth, parentHeight };
  }

  const pad = Math.max(MIN_CROP_PAD_PX, Math.round(Math.max(bw, bh) * MIN_CROP_PAD_FRAC));
  const x0 = Math.max(0, b.x0 - pad);
  const y0 = Math.max(0, b.y0 - pad);
  const x1 = Math.min(parentWidth - 1, b.x1 + pad);
  const y1 = Math.min(parentHeight - 1, b.y1 + pad);
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;

  const rgb = new Uint8Array(cw * ch * 3);
  const fg = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const si = (y0 + y) * parentWidth + (x0 + x);
      const di = y * cw + x;
      rgb[di * 3] = p.rgb[si * 3];
      rgb[di * 3 + 1] = p.rgb[si * 3 + 1];
      rgb[di * 3 + 2] = p.rgb[si * 3 + 2];
      fg[di] = p.fg[si];
    }
  }

  return {
    prepped: {
      width: cw,
      height: ch,
      rgb,
      fg,
      background: p.background,
      hadTransparency: p.hadTransparency,
    },
    offset: { x: x0, y: y0, width: cw, height: ch },
    parentWidth,
    parentHeight,
  };
}

const EMPTY_ANALYSIS: SourceAnalysis = {
  complex: false,
  fgShare: 0,
  flatShare: 1,
  uniqueColours: 0,
  blockVariance: 0,
  fgBounds: { x0: 0, y0: 0, x1: 0, y1: 0 },
};

/** Run `analyzePrepped` on decoded RGBA (same rules as digitize `prep`). */
export function analyzeRasterImage(image: ImageDataLike, removeBackground: boolean): SourceAnalysis {
  try {
    return analyzePrepped(prep(image, removeBackground));
  } catch {
    return { ...EMPTY_ANALYSIS, fgBounds: { x0: 0, y0: 0, x1: Math.max(0, image.width - 1), y1: Math.max(0, image.height - 1) } };
  }
}

export const DIGITIZE_WARN_COMPLEX_RU =
  "Похоже на рисунок с тенями и текстурой: авто-оцифровка построит упрощённый постер из нитей, а не копию картинки. Лучше SVG, больше цветов или «Щелчок для стежка»; режим эскиза/фото — в планах.";

export const DIGITIZE_WARN_CROP_RU = "Пустые поля вокруг рисунка обрезаны перед трассировкой.";