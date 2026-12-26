import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, beforeAll } from "vitest";
import { downscale, prep } from "../src/autodigitize/prep";
import { quantize } from "../src/autodigitize/quantize";
import { tracedSvgToRegions } from "../src/autodigitize/regions";
import { traceQuantized, traceQuantizedSinglePass } from "../src/autodigitize/trace";
import { getCatalogue } from "../src/threads";
import { initVtracerNode } from "../src/node";
import { decodePng } from "./fixtures/png";
import type { ImageDataLike } from "../src/autodigitize/types";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const SANTA = join(fixtureDir, "illustration-santa-frame.png");

function regionHexes(svg: string): Set<string> {
  return new Set(tracedSvgToRegions(svg).map((r) => r.hex.toLowerCase()));
}

function stripes(colours: [number, number, number][]): ImageDataLike {
  const w = 90;
  const h = 60;
  const data = new Uint8ClampedArray(w * h * 4);
  const band = Math.floor(w / colours.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = colours[Math.min(colours.length - 1, Math.floor(x / band))];
      data.set([...c, 255], (y * w + x) * 4);
    }
  }
  return { width: w, height: h, data };
}

describe("trace preserves quantised palette", () => {
  beforeAll(initVtracerNode);

  it("keeps a light thread when nearby dark threads would trigger a similar-colour path", () => {
    const threads = getCatalogue("brother-embroidery").threads;
    const colours: [number, number, number][] = [[168, 222, 235], [42, 19, 1], [0, 0, 0]];
    const w = 200;
    const h = 60;
    const data = new Uint8ClampedArray(w * h * 4);
    const band = Math.floor(w / colours.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = colours[Math.min(colours.length - 1, Math.floor(x / band))];
        data.set([...c, 255], (y * w + x) * 4);
      }
    }
    const q = quantize(prep({ width: w, height: h, data }, false), 6, threads, { majorityFilter: false });
    const paletteHexes = q.palette.map((c) => c.thread.hex.toLowerCase());
    expect(paletteHexes.length).toBeGreaterThanOrEqual(3);
    const traced = regionHexes(traceQuantized(q, { filterSpeckle: 0, cornerThreshold: 60, lengthThreshold: 4 }).svg);
    for (const hex of paletteHexes) expect(traced.has(hex)).toBe(true);
  });

  it("keeps ten distinct stripe colours through quantize and trace", () => {
    const bands: [number, number, number][] = [
      [200, 30, 30],
      [30, 180, 40],
      [40, 60, 200],
      [240, 220, 40],
      [180, 40, 200],
      [40, 200, 200],
      [240, 120, 20],
      [100, 40, 180],
      [20, 140, 100],
      [220, 80, 120],
    ];
    const w = 200;
    const h = 60;
    const data = new Uint8ClampedArray(w * h * 4);
    const band = Math.floor(w / bands.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = bands[Math.min(bands.length - 1, Math.floor(x / band))];
        data.set([...c, 255], (y * w + x) * 4);
      }
    }
    const threads = getCatalogue("brother-embroidery").threads;
    const q = quantize(prep({ width: w, height: h, data }, false), 10, threads, { majorityFilter: false, minClusterShare: 0.001 });
    expect(q.palette.length).toBeGreaterThanOrEqual(8);
    const paletteHexes = q.palette.map((c) => c.thread.hex.toLowerCase());
    const traced = regionHexes(traceQuantized(q, { filterSpeckle: 0, cornerThreshold: 60, lengthThreshold: 4 }).svg);
    expect([...traced].every((h) => paletteHexes.includes(h))).toBe(true);
    for (const chip of q.palette) {
      if (chip.share < 0.04) continue;
      expect(traced.has(chip.thread.hex.toLowerCase())).toBe(true);
    }
  });

  it("keeps every snapped thread colour on the original illustration frame", () => {
    const raw = decodePng(readFileSync(SANTA));
    const p = prep(downscale(raw, 480), false);
    const threads = getCatalogue("brother-embroidery").threads;
    const q = quantize(p, 10, threads, { majorityFilter: false });
    const paletteHexes = q.palette.map((c) => c.thread.hex.toLowerCase());
    expect(paletteHexes.length).toBeGreaterThanOrEqual(4);

    const current = regionHexes(traceQuantized(q, { filterSpeckle: 4, cornerThreshold: 60, lengthThreshold: 4 }).svg);
    expect([...current].every((h) => paletteHexes.includes(h))).toBe(true);
    for (const hex of paletteHexes) expect(current.has(hex)).toBe(true);

    const legacy = regionHexes(traceQuantizedSinglePass(q, { filterSpeckle: 4, cornerThreshold: 60, lengthThreshold: 4 }, 1).svg);
    expect(legacy.size).toBeGreaterThan(paletteHexes.length);
  }, 120_000);
});
