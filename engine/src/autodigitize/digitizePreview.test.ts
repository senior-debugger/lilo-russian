import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { initVtracerNode } from "../node";
import { kLogo } from "../../test/fixtures/fixtures";
import { decodePng } from "../../test/fixtures/png";
import { autoDigitize } from "./index";

beforeAll(async () => {
  await initVtracerNode();
});

describe("autoDigitize preview after crop", () => {
  it("keeps the quantized preview in the parent image frame", async () => {
    const img = kLogo();
    let quantized: { width: number; height: number } | null = null;
    const result = await autoDigitize(img, {}, (event) => {
      if (event.stage === "quantize") quantized = { width: event.image.width, height: event.image.height };
    });
    expect(result.imageWidth).toBe(img.width);
    expect(result.imageHeight).toBe(img.height);
    expect(quantized).toEqual({ width: img.width, height: img.height });
    expect(result.sourceAnalysis?.complex).toBe(false);
    expect(result.digitizeNotices?.some((n) => n.code === "complex-source")).toBeFalsy();
    expect(result.palette.length).toBeLessThanOrEqual(6);
  });
});

describe("complex raster presets", () => {
  it("uses more colours and keeps the scene background when options are omitted", async () => {
    const png = join(dirname(fileURLToPath(import.meta.url)), "../../test/fixtures/illustration-santa-frame.png");
    const img = decodePng(readFileSync(png));
    const result = await autoDigitize(img, {});
    const logoDefaults = await autoDigitize(img, { colors: 6, removeBackground: true });
    expect(result.sourceAnalysis?.complex).toBe(true);
    expect(result.palette.length).toBeGreaterThan(logoDefaults.palette.length);
    expect(result.sourceAnalysis?.fgShare).toBeGreaterThan(0.95);
    const designHex = new Set(result.design.threads.map((t) => t.hex.toLowerCase()));
    const paletteHex = new Set(result.palette.map((c) => c.thread.hex.toLowerCase()));
    expect(designHex).toEqual(paletteHex);
  }, 120_000);

  it("honours an explicit colour count on a complex source", async () => {
    const png = join(dirname(fileURLToPath(import.meta.url)), "../../test/fixtures/illustration-santa-frame.png");
    const img = decodePng(readFileSync(png));
    const result = await autoDigitize(img, { colors: 4, removeBackground: false });
    expect(result.palette.length).toBeLessThanOrEqual(4);
  }, 120_000);
});
