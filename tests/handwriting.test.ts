import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeTightCropBounds,
  cutoutHandwritingPixels,
  defaultHandwritingSettings,
  parseHexRgb,
} from "../src/handwriting";

function solidRgba(width: number, height: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

function setPixel(buf: Uint8ClampedArray, width: number, x: number, y: number, r: number, g: number, b: number, a = 255) {
  const i = (y * width + x) * 4;
  buf[i] = r;
  buf[i + 1] = g;
  buf[i + 2] = b;
  buf[i + 3] = a;
}

describe("handwriting cutout", () => {
  it("removes white paper and keeps dark ink strokes with tight bounds", () => {
    const w = 24;
    const h = 24;
    const buf = solidRgba(w, h, 245, 244, 240);
    for (let x = 8; x <= 14; x += 1) {
      setPixel(buf, w, x, 10, 22, 22, 24);
      setPixel(buf, w, x, 11, 22, 22, 24);
    }

    const out = cutoutHandwritingPixels(buf, w, h, defaultHandwritingSettings());
    // Corner paper is completely transparent
    assert.equal(out[3], 0);
    // Ink pixel is opaque
    assert.ok(out[(10 * w + 10) * 4 + 3] > 230);

    const bounds = computeTightCropBounds(out, w, h);
    assert.deepEqual(bounds, { left: 8, top: 10, width: 7, height: 2 });
  });

  it("removes uneven paper shadow while keeping ink in the shadowed half", () => {
    const w = 40;
    const h = 20;
    const buf = new Uint8ClampedArray(w * h * 4);
    // Left half bright white paper (245), right half shadowed paper (150)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const paper = x < 20 ? 245 : 150;
        setPixel(buf, w, x, y, paper, paper, paper);
      }
    }
    // Dark ink on shadowed side (40)
    for (let x = 28; x <= 32; x += 1) {
      setPixel(buf, w, x, 10, 40, 40, 40);
    }

    const out = cutoutHandwritingPixels(buf, w, h, {
      threshold: 38,
      boldness: 55,
      removeShadow: true,
      colorMode: "original",
      tintColor: "#ffffff",
    });

    // Shadowed paper background is still cleanly removed
    assert.equal(out[(2 * w + 35) * 4 + 3], 0);
    // Ink inside shadowed area stays opaque
    assert.ok(out[(10 * w + 30) * 4 + 3] > 200);
  });

  it("recolors ink strokes uniformly in tint mode", () => {
    const w = 16;
    const h = 16;
    const buf = solidRgba(w, h, 250, 250, 250);
    setPixel(buf, w, 8, 8, 15, 15, 15);

    const out = cutoutHandwritingPixels(buf, w, h, {
      threshold: 35,
      boldness: 60,
      removeShadow: true,
      colorMode: "tint",
      tintColor: "#ffffff",
    });

    const idx = (8 * w + 8) * 4;
    assert.equal(out[idx], 255);
    assert.equal(out[idx + 1], 255);
    assert.equal(out[idx + 2], 255);
    assert.ok(out[idx + 3] > 230);
    assert.deepEqual(parseHexRgb("#1c4d3e"), [28, 77, 62]);
  });

  it("returns null bounds when no ink pixels remain", () => {
    const buf = solidRgba(12, 12, 250, 250, 250);
    const out = cutoutHandwritingPixels(buf, 12, 12, defaultHandwritingSettings());
    assert.equal(computeTightCropBounds(out, 12, 12), null);
  });
});
