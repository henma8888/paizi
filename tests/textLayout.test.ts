import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultProject, sanitizeProject } from "../src/project";
import { exportFilename } from "../src/presets";
import { centerHorizontally, hitTest, layoutBlock, wrapText } from "../src/textLayout";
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
    lineHeight: 1,
    letterSpacing: 0,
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
});

describe("layout", () => {
  it("centers a left-aligned block on the canvas", () => {
    const item = block({ text: "ab", x: 0, align: "left" });
    const centered = centerHorizontally(item, measure, 100, 100);
    const laid = layoutBlock(measure, centered, 100, 100);
    const visualCenter = laid.bounds.left + laid.bounds.width / 2;
    assert.ok(Math.abs(visualCenter - 50) < 0.01);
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
  it("starts as an Instagram story", () => {
    const project = defaultProject();
    assert.equal(project.width, 1080);
    assert.equal(project.height, 1920);
    assert.equal(project.presetId, "story");
    assert.equal(project.background.mode, "solid");
  });

  it("names transparent exports apart from solid ones", () => {
    const project = defaultProject();
    assert.equal(exportFilename(project), "排字-限時動態-1080x1920-純色.png");
    assert.match(exportFilename({ ...project, background: { mode: "transparent", color: "#ffffff" } }), /透明/);
  });

  it("rejects a corrupt save", () => {
    assert.equal(sanitizeProject(null), null);
    assert.equal(sanitizeProject({ version: 2, blocks: [] }), null);
  });
});
