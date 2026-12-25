import { beforeAll, describe, expect, it } from "vitest";
import { initVtracerNode } from "../node";
import { kLogo } from "../../test/fixtures/fixtures";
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
  });
});
