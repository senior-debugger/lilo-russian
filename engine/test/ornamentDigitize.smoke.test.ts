import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { autoDigitize } from "../src/autodigitize/index";
import { initVtracerNode } from "../src/node";
import { decodePng, encodePng } from "./fixtures/png";

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), "fixtures/ornament-6balls.png");

describe("ornament 6balls digitize smoke", () => {
  beforeAll(initVtracerNode);

  it("reports palette and writes trace artifacts", async () => {
    const img = decodePng(readFileSync(FIXTURE));
    const defaults = await autoDigitize(img, {});
    const rec = await autoDigitize(img, { colors: 12, removeBackground: true, minRegionMm2: 2, quality: "premium" });

    const log = (label: string, r: typeof defaults) => {
      const lines = [
        label,
        `complex=${r.sourceAnalysis?.complex} palette=${r.palette.length}`,
        ...r.palette.map((c) => `  ${c.thread.name} ${c.thread.hex} ${(c.share * 100).toFixed(1)}%`),
      ];
      return lines.join("\n");
    };
    const reportText = [log("defaults", defaults), log("recommended", rec)].join("\n\n");
    // eslint-disable-next-line no-console
    console.log(reportText);

    expect(defaults.palette.length).toBeGreaterThan(3);
    expect(defaults.design.objects.length).toBeGreaterThan(0);
    expect(new Set(defaults.design.threads.map((t) => t.hex.toLowerCase()))).toEqual(
      new Set(defaults.palette.map((c) => c.thread.hex.toLowerCase())),
    );

    let qPreview: { width: number; height: number; data: Uint8ClampedArray } | null = null;
    await autoDigitize(img, { colors: 12, removeBackground: true }, (e) => {
      if (e.stage === "quantize") qPreview = e.image;
    });

    const out = join(dirname(FIXTURE), "../.ornament-digitize-report");
    mkdirSync(out, { recursive: true });
    if (qPreview) writeFileSync(join(out, "quantize-12-bg-off.png"), encodePng(qPreview.width, qPreview.height, qPreview.data));
    writeFileSync(join(out, "trace-default.svg"), defaults.svg);
    writeFileSync(join(out, "trace-recommended.svg"), rec.svg);
    writeFileSync(join(out, "report.txt"), reportText);
  }, 180_000);
});