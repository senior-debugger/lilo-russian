import { describe, expect, it } from "vitest";
import { badge, kLogo, thinLines } from "../../test/fixtures/fixtures";
import { prep } from "./prep";
import { analyzePrepped, analyzeRasterImage, cropPreppedToForeground } from "./sourceAnalysis";
import type { ImageDataLike } from "./types";

function solid(w: number, h: number, c: [number, number, number, number]): ImageDataLike {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(c, i * 4);
  return { width: w, height: h, data };
}
const setPx = (img: ImageDataLike, x: number, y: number, c: [number, number, number, number]) => img.data.set(c, (y * img.width + x) * 4);

describe("cropPreppedToForeground", () => {
  it("crops a small logo centered on a large white canvas", () => {
    const img = solid(200, 200, [250, 250, 250, 255]);
    for (let y = 80; y < 120; y++) for (let x = 80; x < 120; x++) setPx(img, x, y, [200, 0, 0, 255]);
    const p = prep(img, true);
    const { prepped, offset, parentWidth, parentHeight } = cropPreppedToForeground(p);
    expect(parentWidth).toBe(200);
    expect(parentHeight).toBe(200);
    expect(offset.x).toBeGreaterThan(0);
    expect(offset.y).toBeGreaterThan(0);
    expect(prepped.width).toBeLessThan(200);
    expect(prepped.height).toBeLessThan(200);
    expect(prepped.fg.some((v) => v === 1)).toBe(true);
  });

  it("skips crop when foreground fills the frame", () => {
    const img = solid(40, 40, [20, 20, 120, 255]);
    const p = prep(img, false);
    const c = cropPreppedToForeground(p);
    expect(c.offset).toEqual({ x: 0, y: 0, width: 40, height: 40 });
    expect(c.prepped).toBe(p);
  });
});

describe("analyzePrepped", () => {
  it("flags a noisy gradient as complex", () => {
    const img = solid(80, 80, [250, 250, 250, 255]);
    for (let y = 0; y < 80; y++) {
      for (let x = 0; x < 80; x++) {
        const t = (x + y) / 158;
        setPx(img, x, y, [Math.round(40 + 180 * t), Math.round(80 + 100 * (1 - t)), 120, 255]);
      }
    }
    const a = analyzePrepped(prep(img, false));
    expect(a.complex).toBe(true);
    expect(a.uniqueColours).toBeGreaterThan(20);
  });

  it("treats a flat logo patch as simple", () => {
    const img = solid(60, 60, [250, 250, 250, 255]);
    for (let y = 15; y < 45; y++) for (let x = 15; x < 45; x++) setPx(img, x, y, [200, 0, 0, 255]);
    const a = analyzePrepped(prep(img, true));
    expect(a.complex).toBe(false);
    expect(a.flatShare).toBeGreaterThan(0.5);
  });

  it("does not flag anti-aliased golden logos as complex", () => {
    for (const make of [kLogo, badge, thinLines]) {
      const a = analyzeRasterImage(make(), true);
      expect(a.complex).toBe(false);
    }
  });
});

describe("analyzeRasterImage", () => {
  it("does not throw when the image is all background", () => {
    const img = solid(32, 32, [255, 255, 255, 255]);
    expect(() => analyzeRasterImage(img, true)).not.toThrow();
    expect(analyzeRasterImage(img, true).complex).toBe(false);
  });
});