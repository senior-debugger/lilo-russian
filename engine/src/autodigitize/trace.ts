import initWasm, { initSync, to_svg } from "vtracer-wasm";
import { hexToRgb } from "../color";
import { NO_LABEL, type Quantized } from "./quantize";

/**
 * vtracer (visioncortex, MIT) via `vtracer-wasm` 0.1.0: the vtracer web-app crate compiled to WASM
 * and exposed as `to_svg(rgba, width, height, config)`. Pinned exactly in package.json.
 */

type WasmSource = Parameters<typeof initSync>[0] extends infer T ? (T extends { module: infer M } ? M : T) : never;

let ready: Promise<void> | null = null;

/**
 * Load the WASM. In the browser pass the asset URL (`import url from "vtracer-wasm/vtracer.wasm?url"`);
 * in Node pass the file bytes (see `node.ts`). Safe to call repeatedly; later calls reuse the first.
 */
export function initVtracer(source: string | URL | WasmSource): Promise<void> {
  if (!ready) {
    ready = (async () => {
      if (typeof source === "string" || source instanceof URL) {
        await initWasm({ module_or_path: source });
      } else {
        initSync({ module: source });
      }
    })().catch((e) => {
      ready = null; // allow a retry
      throw e;
    });
  }
  return ready;
}

export const isVtracerInitialised = (): boolean => ready !== null;

export interface TraceConfig {
  /** Drop clusters smaller than this many pixels. */
  filterSpeckle: number;
  cornerThreshold: number;
  lengthThreshold: number;
}

export const DEFAULT_TRACE_CONFIG: TraceConfig = { filterSpeckle: 6, cornerThreshold: 60, lengthThreshold: 4 };

/** Max `colorPrecision` this vtracer build accepts without panicking (visioncortex 0.8.8). */
export const FLAT_PALETTE_COLOR_PRECISION = 6;

/**
 * Well-separated paint colours for an already-flat label map. Thread hexes can sit close together
 * (skin / snow / brown); vtracer must not re-cluster them. Index = label, last entry = background.
 */
/** Hue-spaced swatches (golden-step hues) so vtracer does not merge nearby label slots at precision 6. */
function buildTraceSwatches(count: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < count; i++) {
    const h = (i * 137.508) % 360;
    const c = 255;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    if (h < 60) out.push([c, Math.round(x), 0]);
    else if (h < 120) out.push([Math.round(x), c, 0]);
    else if (h < 180) out.push([0, c, Math.round(x)]);
    else if (h < 240) out.push([0, Math.round(x), c]);
    else if (h < 300) out.push([Math.round(x), 0, c]);
    else out.push([c, 0, Math.round(x)]);
  }
  return out;
}

const TRACE_SWATCHES: [number, number, number][] = buildTraceSwatches(13);

const MARKER_CANDIDATES: [number, number, number][] = [
  [0, 255, 0],
  [255, 0, 255],
  [0, 255, 255],
  [255, 255, 0],
  [128, 128, 128],
  [255, 128, 0],
];

function markerColour(palette: [number, number, number][]): [number, number, number] {
  let best = MARKER_CANDIDATES[0];
  let bestD = -1;
  for (const c of MARKER_CANDIDATES) {
    const d = Math.min(...palette.map((p) => Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2])));
    if (d > bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

function markerHex(marker: [number, number, number]): string {
  return ("#" + marker.map((v) => v.toString(16).padStart(2, "0")).join("")).toUpperCase();
}

function vtracerConfig(config: TraceConfig, opts: { colorPrecision: number; binary: boolean }) {
  return {
    binary: opts.binary,
    mode: "polygon" as const,
    hierarchical: "cutout" as const,
    cornerThreshold: config.cornerThreshold,
    lengthThreshold: config.lengthThreshold,
    maxIterations: 10,
    spliceThreshold: 45,
    filterSpeckle: config.filterSpeckle,
    colorPrecision: opts.colorPrecision,
    layerDifference: 16,
    pathPrecision: 2,
  };
}

function parseFill(tag: string): [number, number, number] | null {
  const fill = /\sfill="([^"]*)"/i.exec(tag)?.[1];
  if (!fill) return null;
  const hex = fill.trim();
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = Number.parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function nearestSwatchIndex(rgb: [number, number, number], colours: [number, number, number][]): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < colours.length; i++) {
    const c = colours[i];
    const d = (rgb[0] - c[0]) ** 2 + (rgb[1] - c[1]) ** 2 + (rgb[2] - c[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function withFill(tag: string, fillHex: string): string {
  const want = fillHex.startsWith("#") ? fillHex : `#${fillHex}`;
  if (/\sfill="/i.test(tag)) return tag.replace(/\sfill="[^"]*"/i, ` fill="${want}"`);
  return tag.replace("<path", `<path fill="${want}"`);
}

function dropMarkerPaths(svg: string, markerFill: string): string[] {
  const paths: string[] = [];
  const re = /<path\b[^>]*>/g;
  let m: RegExpExecArray | null;
  const markerUpper = markerFill.toUpperCase();
  while ((m = re.exec(svg))) {
    const tag = m[0];
    const fill = /\sfill="([^"]*)"/i.exec(tag)?.[1];
    if (fill && fill.toUpperCase() === markerUpper) continue;
    if (!/\sd="/.test(tag)) continue;
    paths.push(tag);
  }
  return paths;
}

export interface TraceResult {
  /** SVG with one `<path>` per colour region (cutout mode: no overlaps), background removed. */
  svg: string;
}

/**
 * Single-pass cutout trace of the real thread colours (legacy). Low `colorPrecision` can merge
 * similar threads — kept for regression tests only.
 */
export function traceQuantizedSinglePass(q: Quantized, config: TraceConfig, colorPrecision: number): TraceResult {
  if (!isVtracerInitialised()) throw new Error("vtracer is not initialised: call initVtracer() first");
  const { width: w, height: h, labels, palette } = q;
  const colours = palette.map((c) => hexToRgb(c.thread.hex));
  const marker = markerColour(colours);
  const px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const l = labels[i];
    const c = l === NO_LABEL ? marker : colours[l];
    px[i * 4] = c[0];
    px[i * 4 + 1] = c[1];
    px[i * 4 + 2] = c[2];
    px[i * 4 + 3] = 255;
  }
  const raw = to_svg(px, w, h, vtracerConfig(config, { binary: false, colorPrecision }));
  const svg = dropMarkerPaths(raw, markerHex(marker)).join("\n");
  return { svg };
}

/**
 * Trace the flat-colour label image with vtracer in *cutout* mode: every region is its own shape
 * with holes where other colours sit, so nothing overlaps (no double stitching). Labels are painted
 * with well-separated swatches so vtracer cannot merge nearby thread colours; fills are mapped back
 * to the catalogue hex.
 */
export function traceQuantized(q: Quantized, config: TraceConfig = DEFAULT_TRACE_CONFIG): TraceResult {
  if (!isVtracerInitialised()) throw new Error("vtracer is not initialised: call initVtracer() first");
  const { width: w, height: h, labels, palette } = q;
  if (palette.length + 1 > TRACE_SWATCHES.length) {
    throw new Error(`Too many thread colours to trace (${palette.length}).`);
  }
  const swatches = TRACE_SWATCHES.slice(0, palette.length + 1);
  const bgIndex = palette.length;
  const px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const l = labels[i];
    const c = l === NO_LABEL || l >= palette.length ? swatches[bgIndex] : swatches[l];
    px[i * 4] = c[0];
    px[i * 4 + 1] = c[1];
    px[i * 4 + 2] = c[2];
    px[i * 4 + 3] = 255;
  }
  const raw = to_svg(px, w, h, vtracerConfig(config, { binary: false, colorPrecision: FLAT_PALETTE_COLOR_PRECISION }));
  const paths: string[] = [];
  const re = /<path\b[^>]*>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const tag = m[0];
    if (!/\sd="/.test(tag)) continue;
    const rgb = parseFill(tag);
    if (!rgb) continue;
    const exact = swatches.findIndex((s) => s[0] === rgb[0] && s[1] === rgb[1] && s[2] === rgb[2]);
    const idx = exact >= 0 ? exact : nearestSwatchIndex(rgb, swatches);
    if (idx === bgIndex) continue;
    paths.push(withFill(tag, palette[idx].thread.hex));
  }
  return { svg: paths.join("\n") };
}
