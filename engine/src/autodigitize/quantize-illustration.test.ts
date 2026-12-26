import { describe, expect, it } from "vitest";
import { getCatalogue } from "../threads";
import { prep } from "./prep";
import { quantize } from "./quantize";

/** Dark foliage, black outline strokes, bright baubles, white margins (like a Christmas-card raster). */
function ornamentCard(): { image: { width: number; height: number; data: Uint8ClampedArray }; needleIdx: number[] } {
  const w = 120;
  const h = 100;
  const data = new Uint8ClampedArray(w * h * 4);
  const white: [number, number, number] = [252, 250, 245];
  const black: [number, number, number] = [0, 0, 0];
  const needle: [number, number, number] = [18, 72, 28];
  const balls: [number, number, number][] = [
    [200, 40, 45],
    [35, 120, 210],
    [170, 50, 200],
    [220, 180, 40],
  ];
  const needleIdx: number[] = [];
  const paint = (x: number, y: number, c: [number, number, number]) => {
    data.set([...c, 255], (y * w + x) * 4);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) paint(x, y, white);
  }
  for (let y = 20; y < 85; y++) {
    for (let x = 8; x < 55; x++) {
      const i = y * w + x;
      paint(x, y, needle);
      needleIdx.push(i);
    }
  }
  for (let y = 12; y < 92; y++) {
    for (let x = 54; x < 60; x++) paint(x, y, black);
  }
  const spots: [number, number][] = [
    [75, 30],
    [95, 45],
    [78, 62],
    [100, 72],
  ];
  spots.forEach(([cx, cy], k) => {
    const c = balls[k % balls.length];
    for (let dy = -9; dy <= 9; dy++) {
      for (let dx = -9; dx <= 9; dx++) {
        if (dx * dx + dy * dy > 81) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < w && y >= 0 && y < h) paint(x, y, c);
      }
    }
  });
  return { image: { width: w, height: h, data }, needleIdx };
}

describe("quantize illustrations", () => {
  const threads = getCatalogue("brother-embroidery").threads;

  it("keeps dark green foliage on a green thread, not black, beside black outlines", () => {
    const { image, needleIdx } = ornamentCard();
    const q = quantize(prep(image, true), 10, threads, { majorityFilter: false, minClusterShare: 0.001 });
    const names = q.palette.map((c) => c.thread.name);
    expect(names.some((n) => /green/i.test(n))).toBe(true);
    expect(names.some((n) => n === "Black")).toBe(true);

    let greenLabels = 0;
    let blackLabels = 0;
    for (const i of needleIdx) {
      const l = q.labels[i];
      if (l === 255) continue;
      const name = q.palette[l].thread.name.toLowerCase();
      if (name.includes("black")) blackLabels++;
      else if (name.includes("green")) greenLabels++;
    }
    expect(greenLabels).toBeGreaterThan(needleIdx.length * 0.55);
    expect(greenLabels).toBeGreaterThan(blackLabels * 4);
  });

  it("still separates logo red and blue on white", () => {
    const w = 60;
    const h = 30;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let c: [number, number, number] = [255, 255, 255];
        if (x >= 10 && x < 30) c = [237, 23, 31];
        else if (x > 30 && x < 50) c = [10, 85, 163];
        if (y < 5 || y >= 25) c = [255, 255, 255];
        data.set([...c, 255], (y * w + x) * 4);
      }
    }
    const q = quantize(prep({ width: w, height: h, data }, true), 6, threads);
    expect(q.palette.map((c) => c.thread.name).sort()).toEqual(["Blue", "Red"]);
  });
});