import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultProject, resizeProject, sanitizeProject } from "../src/project";
import { BUILTIN_STYLE_PRESETS, COLOR_PALETTES, exportFilename, mmToPx, PRESETS } from "../src/presets";
import {
  artworkLocalBounds,
  blockFrame,
  centerHorizontally,
  handlePoints,
  hitHandle,
  hitTest,
  layoutBlock,
  rotatedArtworkBox,
  scaleBlockAroundCenter,
  wrapText,
} from "../src/textLayout";
import type { TextBlock } from "../src/types";

const measure = (text: string) => [...text].length * 10;

function block(partial: Partial<TextBlock>): TextBlock {
  return {
    id: "t",
    text: "你好",
    x: 0,
    y: 0,
    width: 1,
    fontId: "chiron-hei",
    fontSize: 10,
    fontWeight: 400,
    color: "#111111",
    align: "left",
    direction: "horizontal",
    lineHeight: 1,
    letterSpacing: 0,
    rotation: 0,
    plate: { mode: "none", color: "#ffffff", padding: 10, radius: 16, opacity: 0.9 },
    frame: { kind: "none", fill: "#ffffff", stroke: "#111111", strokeWidth: 4, imageId: "", opacity: 0.85 },
    outline: { width: 0, color: "#111111" },
    shadow: { preset: "none", color: "#111111", blur: 0, offsetX: 0, offsetY: 0, opacity: 0 },
    strokes: [],
    ...partial,
  };
}

describe("wrapText", () => {
  it("keeps punctuation with the previous line", () => {
    const lines = wrapText(measure, "你好，世界", 20);
    assert.equal(lines[0], "你好，");
    assert.equal(lines.some((line) => line.startsWith("，")), false);
  });

  it("preserves blank lines from the source", () => {
    assert.deepEqual(wrapText(measure, "甲\n\n乙", 100), ["甲", "", "乙"]);
  });

  it("wraps a long latin word by character when it does not fit", () => {
    const lines = wrapText(measure, "Hello", 30);
    assert.equal(lines.join(""), "Hello");
    assert.ok(lines.length > 1);
  });

  it("preserves leading, consecutive, and trailing spaces", () => {
    assert.deepEqual(wrapText(measure, "  你好  世界  ", 500), ["  你好  世界  "]);
    assert.deepEqual(wrapText(measure, "   ", 500), ["   "]);
    assert.deepEqual(wrapText(measure, "  甲\n   乙  ", 500), ["  甲", "   乙  "]);
  });
});

describe("layout", () => {
  it("centers a left-aligned block on the canvas", () => {
    const item = block({ text: "ab", x: 0, align: "left" });
    const centered = centerHorizontally(item, measure, 100, 100);
    const laid = layoutBlock(measure, centered, 100, 100);
    const visualCenter = laid.bounds.left + laid.bounds.width / 2;
    assert.ok(Math.abs(visualCenter - 50) < 0.01);
  });

  it("lays out vertical Traditional Chinese columns right-to-left", () => {
    const item = block({ text: "甲乙\n丙丁", x: 0.5, y: 0.2, align: "center", direction: "vertical", fontSize: 20, lineHeight: 1.4 });
    const laid = layoutBlock(measure, item, 400, 400);
    assert.equal(laid.lines.length, 2);
    assert.ok(laid.lines[0].x > laid.lines[1].x);
    assert.ok(laid.bounds.height >= 40);
  });

  it("keeps the visual center when the text is scaled", () => {
    const item = block({ text: "ab", x: 0.5, y: 0.2, align: "center", fontSize: 10, rotation: 0 });
    const before = blockFrame(measure, item, 100, 100);
    const scaled = scaleBlockAroundCenter(item, 2, () => measure, 100, 100);
    const after = blockFrame(measure, scaled, 100, 100);
    assert.equal(scaled.fontSize, 20);
    assert.ok(Math.abs(after.centerX - before.centerX) < 0.01);
    assert.ok(Math.abs(after.centerY - before.centerY) < 0.01);
  });

  it("uses rotation when deciding what was touched", () => {
    const upright = block({ text: "aaaa", x: 0.5, y: 0.45, align: "center", fontSize: 10, rotation: 0 });
    const turned = { ...upright, rotation: 90 };
    assert.equal(hitTest([upright], 115, 95, () => measure, 200, 200, 0), "t");
    assert.equal(hitTest([upright], 100, 80, () => measure, 200, 200, 0), null);
    assert.equal(hitTest([turned], 115, 95, () => measure, 200, 200, 0), null);
    assert.equal(hitTest([turned], 100, 80, () => measure, 200, 200, 0), "t");
  });

  it("keeps plate and frame sizes in proportion when scaling", () => {
    const item = block({
      text: "ab",
      plate: { mode: "solid", color: "#ffffff", padding: 10, radius: 12, opacity: 0.9 },
      frame: { kind: "rect", fill: "#ffffff", stroke: "#111111", strokeWidth: 4, imageId: "", opacity: 0.9 },
      outline: { width: 2, color: "#111111" },
    });
    const scaled = scaleBlockAroundCenter(item, 2, () => measure, 200, 200);
    assert.equal(scaled.plate.padding, 20);
    assert.equal(scaled.frame.strokeWidth, 8);
    assert.equal(scaled.outline.width, 4);
  });

  it("expands bounds for highlighter, shadow, and freehand strokes", () => {
    const highlighted = block({
      text: "你好",
      x: 0.5,
      y: 0.4,
      align: "center",
      fontSize: 20,
      frame: { kind: "highlighter", fill: "#fff066", stroke: "#111111", strokeWidth: 0, imageId: "", opacity: 0.85 },
      shadow: { preset: "soft", color: "#000000", blur: 10, offsetX: 4, offsetY: 6, opacity: 0.5 },
      strokes: [{ id: "s1", tool: "calligraphy", color: "#d96846", size: 20, opacity: 0.9, points: [{ x: 0.1, y: 0.1 }] }],
    });
    const frame = blockFrame(measure, highlighted, 200, 200);
    const local = artworkLocalBounds(highlighted, frame.bounds);
    assert.ok(local.left < frame.bounds.left);
    assert.ok(local.bottom > frame.bounds.bottom);
    const full = rotatedArtworkBox(highlighted, frame.bounds, frame.centerX, frame.centerY, 200, 200);
    assert.ok(full.left <= 20);
    assert.ok(full.top <= 20);
  });

  it("expands a solid plate and squares a short frame", () => {
    const plated = block({
      text: "ab",
      fontSize: 10,
      plate: { mode: "solid", color: "#ffffff", padding: 8, radius: 10, opacity: 0.9 },
    });
    const text = layoutBlock(measure, plated, 200, 200).bounds;
    const art = artworkLocalBounds(plated, text);
    assert.ok(art.left <= text.left - 8);
    assert.ok(art.width >= text.width + 16);

    const wide = block({
      text: "aaaa",
      fontSize: 10,
      lineHeight: 1,
      plate: { mode: "none", color: "#ffffff", padding: 0, radius: 0, opacity: 1 },
      frame: { kind: "square", fill: "#ffffff", stroke: "#111111", strokeWidth: 2, imageId: "", opacity: 1 },
    });
    const wideText = layoutBlock(measure, wide, 400, 400).bounds;
    const square = artworkLocalBounds(wide, wideText);
    assert.ok(Math.abs(square.width - square.height) < 0.01);
    assert.ok(square.width > wideText.height);
  });

  it("hits the topmost block and misses empty space", () => {
    const lower = block({ id: "lower", text: "ab", x: 0.1, y: 0.1 });
    const upper = block({ id: "upper", text: "ab", x: 0.1, y: 0.1 });
    const hit = hitTest([lower, upper], 12, 12, () => measure, 100, 100, 0);
    assert.equal(hit, "upper");
    assert.equal(hitTest([lower], 90, 90, () => measure, 100, 100, 0), null);
  });
});

describe("project", () => {
  it("starts empty as a transparent square sticker project without rotation", () => {
    const project = defaultProject();
    assert.equal(project.width, 1080);
    assert.equal(project.height, 1080);
    assert.equal(project.presetId, "square");
    assert.equal(project.background.mode, "transparent");
    assert.equal(project.blocks[0]?.text, "");
    assert.equal(project.blocks[0]?.rotation, 0);
    assert.equal(project.blocks[0]?.frame.kind, "none");
    assert.ok(COLOR_PALETTES.length >= 4);
    assert.ok(BUILTIN_STYLE_PRESETS.length >= 6);
  });

  it("disables the rotation handle in hitHandle", () => {
    const item = block({ text: "你好", x: 0.5, y: 0.5, align: "center", fontSize: 20 });
    const frame = blockFrame(measure, item, 400, 400);
    const points = handlePoints(frame, 1);
    assert.equal(hitHandle(points.rotate.x, points.rotate.y, item, measure, 400, 400, 1), null);
    assert.equal(hitHandle(points.se.x, points.se.y, item, measure, 400, 400, 1), "se");
  });

  it("names transparent exports apart from solid ones", () => {
    const project = defaultProject();
    assert.equal(exportFilename(project), "排字-正方形-1080x1080-透明.png");
    assert.match(exportFilename({ ...project, background: { mode: "solid", color: "#ffffff" } }), /純色/);
  });

  it("keeps an old save transparent behind the glyphs", () => {
    const saved = sanitizeProject({
      version: 1,
      width: 1080,
      height: 1920,
      background: { mode: "solid", color: "#ffffff" },
      blocks: [
        {
          id: "a",
          text: "字",
          x: 0.5,
          y: 0.3,
          width: 0.8,
          fontId: "chiron-hei",
          fontSize: 40,
          fontWeight: 400,
          color: "#111111",
          align: "center",
          lineHeight: 1.2,
          letterSpacing: 0,
          rotation: 0,
        },
      ],
    });
    assert.equal(saved?.blocks[0]?.plate.mode, "none");
    assert.equal(saved?.blocks[0]?.frame.kind, "none");
    assert.equal(saved?.blocks[0]?.outline.width, 0);
    assert.equal(saved?.blocks[0]?.shadow?.preset, "none");
    assert.equal(saved?.blocks[0]?.direction, "horizontal");
  });

  it("rejects a corrupt save", () => {
    assert.equal(sanitizeProject(null), null);
    assert.equal(sanitizeProject({ version: 2, blocks: [] }), null);
  });

  it("keeps a custom pixel size and names paper exports in millimetre presets", () => {
    const custom = sanitizeProject({
      version: 1,
      presetId: "custom",
      width: 800,
      height: 600,
      background: { mode: "solid", color: "#ffffff" },
      blocks: [],
    });
    assert.equal(custom?.presetId, "custom");
    assert.equal(custom?.width, 800);
    assert.equal(custom?.height, 600);
    assert.equal(exportFilename(custom ?? defaultProject()), "排字-自訂-800x600-純色.png");
    const a4 = PRESETS.find((preset) => preset.id === "a4");
    assert.equal(a4?.width, mmToPx(210));
    assert.equal(a4?.height, mmToPx(297));
    assert.equal(a4?.millimetres?.width, 210);
    const resized = resizeProject(defaultProject(), a4?.width ?? 0, a4?.height ?? 0);
    assert.equal(resized.presetId, "a4");
    assert.ok(resized.blocks[0].fontSize > defaultProject().blocks[0].fontSize);
  });
});
