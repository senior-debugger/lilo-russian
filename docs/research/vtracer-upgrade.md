# VTracer 1.0 upgrade evaluation (Lilo auto-digitize)

## Current stack

- npm package: [`vtracer-wasm@0.1.0`](https://www.npmjs.com/package/vtracer-wasm) (jsscheller wrapper).
- Underlying engine: VTracer ~0.8.8, compiled to a single `to_svg(rgba, w, h, config)` entry point.
- Lilo paints an already-snapped label map with well-separated swatches, traces once in `polygon` + `cutout` with `colorPrecision: 6`, then maps fills back to catalogue thread hexes. `colorPrecision: 8` panics in this WASM build; `7` collapses the image.

## What VTracer 1.0 adds

Upstream [`visioncortex/vtracer`](https://github.com/visioncortex/vtracer) 1.0.x introduces seam-free cutout mosaics, optional `palette` / `maxColors`, and watershed clustering. These mainly improve **boundary seams** between adjacent flat regions, not recovery of shaded illustration detail (that loss happens earlier in Wu quantise and stitch classification).

## npm / browser feasibility

| Artifact | Notes |
|----------|--------|
| `vtracer` 1.0.8 on npm | Node-oriented; not a drop-in WASM build for the editor worker. |
| `vtracer-wasm` 0.1.0 | Last publish; no 1.0 track. |
| Custom `wasm-pack --target web` | Required for browser + Vitest; must pin visioncortex commit, ship `vtracer.wasm` in `editor` and `@lilo/engine/node`. |

## Recommendation

1. **Keep the current WASM pin.** Palette survival is handled by swatch painting, not by a library swap.
2. **Next infra step:** fork or refresh `vtracer-wasm` against VTracer 1.0, run engine tests / golden fixtures (`k-logo`, `badge`, `thin-lines`) and compare PES hashes before flipping the dependency pin.
3. **Out of scope for tracer-only work:** photo / sketch embroidery modes — see [Авто-оцифровка: режим постера](../guide/auto-digitize.md).

## Regression checklist (when WASM is upgraded)

- `engine/test/golden.test.ts` PES SHA-256 unchanged or consciously rebased after `formats-crosscheck`.
- `engine/test/tracePalette.test.ts` still keeps every snapped thread colour.
- Editor worker bundle size and cold-start time (`vtracer.wasm`).
