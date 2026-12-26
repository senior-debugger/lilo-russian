import { init as initStitch } from "@stitchables/stitchjs";
import { resolveSewingSetup } from "../presets";
import { DEFAULT_CATALOGUE_ID, getCatalogue } from "../threads";
import { regionsToDesign, regionsTransform } from "./cleanup";
import { buildTraceRegions } from "./traceRegions";
import { prep, downscale } from "./prep";
import { analyzePrepped, cropPreppedToForeground, DIGITIZE_WARN_COMPLEX_RU, DIGITIZE_WARN_CROP_RU } from "./sourceAnalysis";
import { quantize } from "./quantize";
import { svgToRegions, tracedSvgToRegions } from "./regions";
import { parseSvgDocument } from "./svg";
import { traceQuantized, DEFAULT_TRACE_CONFIG } from "./trace";
import {
  DEFAULT_AUTODIGITIZE_OPTIONS,
  type AutoDigitizeOptions,
  type AutoDigitizeResult,
  type DigitizeNotice,
  type ImageDataLike,
  type ProgressCallback,
} from "./types";

export * from "./types";
export { initVtracer, isVtracerInitialised } from "./trace";
export { regionsToDesign, regionsTransform, RUN_MAX_WIDTH_MM, SATIN_MAX_WIDTH_MM, type UnitsToMm } from "./cleanup";
export { parseSvgDocument } from "./svg";
export { satinParamsFor, satinDensityMm, satinPullCompMm, satinUnderlayFor } from "./profile";
export { trimJunctions, trimStripEnds, resampleStrip } from "./junction";
export {
  analyzePrepped,
  analyzeRasterImage,
  cropPreppedToForeground,
  type SourceAnalysis,
  DIGITIZE_WARN_COMPLEX_RU,
  DIGITIZE_WARN_CROP_RU,
} from "./sourceAnalysis";

/** Place a cropped preview back into the parent frame so the canvas overlay stays aligned. */
function padImageToParent(img: ImageDataLike, offset: { x: number; y: number }, parentWidth: number, parentHeight: number): ImageDataLike {
  if (img.width === parentWidth && img.height === parentHeight && offset.x === 0 && offset.y === 0) return img;
  const data = new Uint8ClampedArray(parentWidth * parentHeight * 4);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const si = (y * img.width + x) * 4;
      const di = ((offset.y + y) * parentWidth + (offset.x + x)) * 4;
      data[di] = img.data[si];
      data[di + 1] = img.data[si + 1];
      data[di + 2] = img.data[si + 2];
      data[di + 3] = img.data[si + 3];
    }
  }
  return { width: parentWidth, height: parentHeight, data };
}

function resolve(options: Partial<AutoDigitizeOptions>) {
  const o: AutoDigitizeOptions = { ...DEFAULT_AUTODIGITIZE_OPTIONS, ...options };
  o.colors = Math.max(2, Math.min(12, Math.round(o.colors)));
  const threads = o.threads ?? getCatalogue(o.catalogueId || DEFAULT_CATALOGUE_ID).threads;
  // The presets are the single source of every quality / thread / fabric dependent number.
  // (`setup` wins over the flat fields, but only for the fields it actually sets.)
  const sewing = resolveSewingSetup({
    quality: o.setup?.quality ?? o.quality,
    threadWeight: o.setup?.threadWeight ?? o.threadWeight,
    fabric: o.setup?.fabric ?? o.fabric,
  }).engine;
  return { o: { ...o, sewing }, threads };
}

/**
 * Auto-digitize a raster image into a `Design`.
 *
 *   prep (downscale, background key) -> quantise (image-q) + snap to threads -> trace (vtracer)
 *   -> cleanup (px->mm, simplify, merge specks, classify run/satin/fill, order) -> Design
 *
 * Each stage is a pure function; this wires them together and reports progress for the UI. The
 * vtracer WASM must be loaded first (`initVtracer(url)` in browsers, `initVtracerNode()` from
 * `@lilo/engine/node` in Node).
 */
export async function autoDigitize(
  image: ImageDataLike,
  options: Partial<AutoDigitizeOptions> = {},
  onProgress?: ProgressCallback,
): Promise<AutoDigitizeResult> {
  const { o, threads } = resolve(options);
  await initStitch(); // loads the straight-skeleton WASM used for satin/run centre lines

  const small = downscale(image, o.maxImageSide);
  let p = prep(small, o.removeBackground);
  let sourceAnalysis = analyzePrepped(p);
  // Illustrations often use a light field as part of the scene; keep it unless the caller asked to key.
  if (options.removeBackground === undefined && sourceAnalysis.complex) {
    p = prep(small, false);
    sourceAnalysis = analyzePrepped(p);
    o.removeBackground = false;
  }
  if (options.colors === undefined && sourceAnalysis.complex) o.colors = 10;
  const notices: DigitizeNotice[] = [];
  if (sourceAnalysis.complex) {
    notices.push({ code: "complex-source", message: DIGITIZE_WARN_COMPLEX_RU });
  }

  const cropped = cropPreppedToForeground(p);
  const work = cropped.prepped;
  if (cropped.offset.x !== 0 || cropped.offset.y !== 0 || work.width !== p.width || work.height !== p.height) {
    notices.push({ code: "cropped-margins", message: DIGITIZE_WARN_CROP_RU });
  }

  {
    const rgba = new Uint8ClampedArray(p.width * p.height * 4);
    for (let i = 0; i < p.width * p.height; i++) {
      rgba[i * 4] = p.rgb[i * 3];
      rgba[i * 4 + 1] = p.rgb[i * 3 + 1];
      rgba[i * 4 + 2] = p.rgb[i * 3 + 2];
      rgba[i * 4 + 3] = p.fg[i] ? 255 : 0;
    }
    onProgress?.({ stage: "prep", image: { width: p.width, height: p.height, data: rgba }, background: p.background });
  }

  const q = quantize(work, o.colors, threads, {
    majorityFilter: !sourceAnalysis.complex,
    minClusterShare: sourceAnalysis.complex && o.colors >= 8 ? 0.001 : 0.003,
  });
  onProgress?.({ stage: "quantize", image: padImageToParent(q.image, cropped.offset, cropped.parentWidth, cropped.parentHeight), palette: q.palette });

  // Speckle filter in pixels: ~1/8 of the minimum region, using the size the image will be stitched at.
  const mmPerPx = (o.widthMm ?? o.heightMm ?? 60) / Math.max(work.width, work.height);
  const speckle = Math.max(DEFAULT_TRACE_CONFIG.filterSpeckle, Math.floor(o.minRegionMm2 / (mmPerPx * mmPerPx) / 8));
  const { svg } = traceQuantized(q, { ...DEFAULT_TRACE_CONFIG, filterSpeckle: speckle });
  const regions = tracedSvgToRegions(svg);
  const imageToMmCrop = regionsTransform(regions, o);
  const imageToMm = {
    scale: imageToMmCrop.scale,
    cx: imageToMmCrop.cx + cropped.offset.x,
    cy: imageToMmCrop.cy + cropped.offset.y,
  };
  onProgress?.({ stage: "trace", svg, width: cropped.parentWidth, height: cropped.parentHeight, imageToMm });

  const design = regionsToDesign(regions, threads, o);
  onProgress?.({ stage: "cleanup", design });
  onProgress?.({ stage: "done", design });
  const traceRegions = buildTraceRegions(regions, threads, imageToMmCrop);
  return {
    design,
    svg,
    palette: q.palette,
    imageWidth: cropped.parentWidth,
    imageHeight: cropped.parentHeight,
    imageToMm,
    imageOrigin: [0, 0],
    traceRegions,
    sourceAnalysis,
    digitizeNotices: notices.length ? notices : undefined,
  };
}

/**
 * Digitize an SVG document: no tracing, the fills/strokes become regions directly, then the same
 * cleanup as raster input. Colours are snapped to threads but not reduced to `options.colors`.
 */
export async function autoDigitizeSvg(
  svgText: string,
  options: Partial<AutoDigitizeOptions> = {},
  onProgress?: ProgressCallback,
): Promise<AutoDigitizeResult> {
  const { o, threads } = resolve(options);
  await initStitch();
  const doc = parseSvgDocument(svgText);
  const regions = svgToRegions(doc);
  if (regions.length === 0) throw new Error("The SVG has no filled or stroked shapes to digitize.");
  const design = regionsToDesign(regions, threads, o);
  const palette = design.threads.map((t) => ({
    thread: threads.find((e) => e.code === t.code && e.line === t.line)!,
    sourceHex: t.hex,
    share: 1 / design.threads.length,
  }));
  onProgress?.({ stage: "cleanup", design });
  onProgress?.({ stage: "done", design });
  const imageToMm = regionsTransform(regions, o);
  return { design, svg: svgText, palette, imageWidth: doc.width, imageHeight: doc.height, imageToMm, imageOrigin: [doc.minX, doc.minY], traceRegions: buildTraceRegions(regions, threads, imageToMm) };
}
