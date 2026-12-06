import { PRESETS, clampCanvasPx, presetForSize } from "./presets";
import type { Project, TextBlock, TextFrame, TextOutline, TextPlate } from "./types";

export function defaultPlate(): TextPlate {
  return { mode: "none", color: "#f6f1e7", padding: 28 };
}

export function defaultFrame(): TextFrame {
  return { kind: "none", fill: "#fffdf8", stroke: "#1c1915", strokeWidth: 8, imageId: "" };
}

export function defaultOutline(): TextOutline {
  return { width: 0, color: "#1c1915" };
}

const STORAGE_KEY = "paizi-project-v1";

export function createId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
}

export function isDarkColor(hex: string): boolean {
  const value = hex.replace("#", "");
  if (value.length < 6) return false;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  if ([red, green, blue].some((channel) => Number.isNaN(channel))) return false;
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255 < 0.58;
}

export function createBlock(partial: Partial<TextBlock> = {}): TextBlock {
  return {
    id: partial.id ?? createId(),
    text: partial.text ?? "輸入文字",
    x: partial.x ?? 0.5,
    y: partial.y ?? 0.36,
    width: partial.width ?? 0.84,
    fontId: partial.fontId ?? "chiron-hei",
    fontSize: partial.fontSize ?? 96,
    fontWeight: partial.fontWeight ?? 500,
    color: partial.color ?? "#1c1915",
    align: partial.align ?? "center",
    lineHeight: partial.lineHeight ?? 1.25,
    letterSpacing: partial.letterSpacing ?? 0,
    rotation: partial.rotation ?? 0,
    plate: partial.plate ?? defaultPlate(),
    frame: partial.frame ?? defaultFrame(),
    outline: partial.outline ?? defaultOutline(),
  };
}

export function defaultProject(): Project {
  const story = PRESETS[0];
  return {
    version: 1,
    presetId: story.id,
    width: story.width,
    height: story.height,
    background: { mode: "solid", color: "#1a3330" },
    blocks: [
      createBlock({
        id: "demo-kicker",
        text: "星期六下午",
        x: 0.5,
        y: 0.12,
        width: 0.8,
        fontId: "chiron-hei",
        fontSize: 42,
        fontWeight: 500,
        color: "#e4d2a8",
        align: "center",
        lineHeight: 1.2,
        letterSpacing: 12,
      }),
      createBlock({
        id: "demo-title",
        text: "去飲茶",
        x: 0.5,
        y: 0.28,
        width: 0.9,
        fontId: "noto-serif",
        fontSize: 196,
        fontWeight: 700,
        color: "#f7f3ea",
        align: "center",
        lineHeight: 1.02,
        letterSpacing: 6,
      }),
      createBlock({
        id: "demo-body",
        text: "叫埋屋企人\n慢慢食，慢慢傾",
        x: 0.5,
        y: 0.5,
        width: 0.78,
        fontId: "chiron-hei",
        fontSize: 48,
        fontWeight: 400,
        color: "#d5e4dc",
        align: "center",
        lineHeight: 1.55,
        letterSpacing: 1,
      }),
    ],
  };
}

export function blankProject(): Project {
  const story = PRESETS[0];
  return {
    version: 1,
    presetId: story.id,
    width: story.width,
    height: story.height,
    background: { mode: "solid", color: "#f6f1e7" },
    blocks: [
      createBlock({
        text: "輸入文字",
        y: 0.4,
        fontId: "noto-serif",
        fontSize: 120,
        fontWeight: 700,
        color: "#1c1915",
      }),
    ],
  };
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function sanitizeBlock(value: unknown): TextBlock | null {
  if (!value || typeof value !== "object") return null;
  const block = value as Partial<TextBlock>;
  if (typeof block.id !== "string" || typeof block.text !== "string") return null;
  const align = block.align === "left" || block.align === "right" || block.align === "center" ? block.align : "center";
  return {
    id: block.id,
    text: block.text.slice(0, 800),
    x: numberOr(block.x, 0.5),
    y: numberOr(block.y, 0.3),
    width: Math.min(4, Math.max(0.05, numberOr(block.width, 0.84))),
    fontId: typeof block.fontId === "string" ? block.fontId : "chiron-hei",
    fontSize: Math.min(2400, Math.max(8, numberOr(block.fontSize, 72))),
    fontWeight: numberOr(block.fontWeight, 400),
    color: typeof block.color === "string" ? block.color : "#1c1915",
    align,
    lineHeight: Math.min(2.4, Math.max(0.8, numberOr(block.lineHeight, 1.25))),
    letterSpacing: Math.min(400, Math.max(-40, numberOr(block.letterSpacing, 0))),
    rotation: numberOr(block.rotation, 0),
    plate: sanitizePlate(block.plate),
    frame: sanitizeFrame(block.frame),
    outline: sanitizeOutline(block.outline),
  };
}

function sanitizePlate(value: TextPlate | undefined): TextPlate {
  const fallback = defaultPlate();
  if (!value) return fallback;
  return {
    mode: value.mode === "solid" ? "solid" : "none",
    color: typeof value.color === "string" ? value.color : fallback.color,
    padding: Math.min(400, Math.max(0, numberOr(value.padding, fallback.padding))),
  };
}

function sanitizeFrame(value: TextFrame | undefined): TextFrame {
  const fallback = defaultFrame();
  const kinds = new Set(["none", "rect", "square", "round", "ellipse", "circle", "cloud", "brush", "image"]);
  if (!value) return fallback;
  return {
    kind: kinds.has(value.kind) ? value.kind : "none",
    fill: typeof value.fill === "string" ? value.fill : fallback.fill,
    stroke: typeof value.stroke === "string" ? value.stroke : fallback.stroke,
    strokeWidth: Math.min(200, Math.max(0, numberOr(value.strokeWidth, fallback.strokeWidth))),
    imageId: typeof value.imageId === "string" ? value.imageId : "",
  };
}

function sanitizeOutline(value: TextOutline | undefined): TextOutline {
  const fallback = defaultOutline();
  if (!value) return fallback;
  return {
    width: Math.min(200, Math.max(0, numberOr(value.width, 0))),
    color: typeof value.color === "string" ? value.color : fallback.color,
  };
}

export function sanitizeProject(value: unknown): Project | null {
  if (!value || typeof value !== "object") return null;
  const project = value as Partial<Project>;
  if (project.version !== 1 || !Array.isArray(project.blocks)) return null;
  const blocks = project.blocks.map(sanitizeBlock).filter((block): block is TextBlock => block !== null);
  const width = clampCanvasPx(numberOr(project.width, PRESETS[0].width));
  const height = clampCanvasPx(numberOr(project.height, PRESETS[0].height));
  const matched = presetForSize(width, height);
  const background = project.background;
  const mode = background?.mode === "transparent" ? "transparent" : "solid";
  const color = typeof background?.color === "string" ? background.color : "#f6f1e7";
  return {
    version: 1,
    presetId: matched?.id ?? "custom",
    width,
    height,
    background: { mode, color },
    blocks,
  };
}

export function resizeProject(project: Project, width: number, height: number): Project {
  const nextWidth = clampCanvasPx(width);
  const nextHeight = clampCanvasPx(height);
  const scale = Math.sqrt((nextWidth * nextHeight) / (project.width * project.height)) || 1;
  return {
    ...project,
    presetId: presetForSize(nextWidth, nextHeight)?.id ?? "custom",
    width: nextWidth,
    height: nextHeight,
    blocks: project.blocks.map((block) => ({
      ...block,
      fontSize: Math.min(2400, Math.max(8, block.fontSize * scale)),
      letterSpacing: block.letterSpacing * scale,
      plate: { ...block.plate, padding: block.plate.padding * scale },
      frame: { ...block.frame, strokeWidth: block.frame.strokeWidth * scale },
      outline: { ...block.outline, width: block.outline.width * scale },
    })),
  };
}

export function loadProject(): Project {
  if (typeof localStorage === "undefined") return defaultProject();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProject();
    return sanitizeProject(JSON.parse(raw)) ?? defaultProject();
  } catch {
    return defaultProject();
  }
}

export function saveProject(project: Project): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
}

export function textColorForBackground(mode: Project["background"]["mode"], color: string): string {
  if (mode === "transparent") return "#1c1915";
  return isDarkColor(color) ? "#f6f1e7" : "#1c1915";
}
