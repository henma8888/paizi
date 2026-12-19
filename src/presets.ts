import type { Project, SavedStyle } from "./types";

export const PRINT_DPI = 300;
export const MIN_CANVAS_PX = 64;
export const MAX_CANVAS_PX = 8000;

export type Preset = {
  id: string;
  label: string;
  detail: string;
  width: number;
  height: number;
  millimetres?: { width: number; height: number };
};

export function mmToPx(millimetres: number, dpi = PRINT_DPI): number {
  return Math.round((millimetres / 25.4) * dpi);
}

export const PRESETS: Preset[] = [
  { id: "story", label: "限時動態", detail: "1080×1920 px", width: 1080, height: 1920 },
  { id: "portrait", label: "直向貼文", detail: "1080×1350 px", width: 1080, height: 1350 },
  { id: "square", label: "正方形", detail: "1080×1080 px", width: 1080, height: 1080 },
  { id: "landscape", label: "橫向", detail: "1920×1080 px", width: 1920, height: 1080 },
  {
    id: "a5",
    label: "A5",
    detail: "148×210 mm",
    width: mmToPx(148),
    height: mmToPx(210),
    millimetres: { width: 148, height: 210 },
  },
  {
    id: "a4",
    label: "A4",
    detail: "210×297 mm",
    width: mmToPx(210),
    height: mmToPx(297),
    millimetres: { width: 210, height: 297 },
  },
  {
    id: "a3",
    label: "A3",
    detail: "297×420 mm",
    width: mmToPx(297),
    height: mmToPx(420),
    millimetres: { width: 297, height: 420 },
  },
];

export type ColorPalette = {
  id: string;
  label: string;
  colors: string[];
};

export const COLOR_PALETTES: ColorPalette[] = [
  {
    id: "classic",
    label: "經典書寫",
    colors: ["#ffffff", "#f6f1e7", "#1c1915", "#4a433b", "#9f2d20", "#1c4d3e", "#1e3a5f", "#c45c26"],
  },
  {
    id: "morandi",
    label: "莫蘭迪",
    colors: ["#e8dfd5", "#d8c3b3", "#c6a49a", "#a3b1a6", "#8ea3b0", "#9e94a8", "#b98b73", "#6d6864"],
  },
  {
    id: "japan",
    label: "日本傳統",
    colors: ["#f7e7e2", "#e8b4b8", "#d9826c", "#e9c46a", "#88a07a", "#5f8596", "#6b5b7b", "#2f2c29"],
  },
  {
    id: "highlight",
    label: "螢光點綴",
    colors: ["#fff066", "#ffd166", "#ffb5c2", "#a8f0c6", "#9be3ff", "#d4b5ff", "#ff9b71", "#f4f4f2"],
  },
];

export const TEXT_COLORS = COLOR_PALETTES[0].colors;

export const BACKGROUND_COLORS = [
  "#fff066",
  "#f6f1e7",
  "#f3d5c0",
  "#e2ece6",
  "#dce7f2",
  "#efe3ee",
  "#1c1915",
  "#1c4d3e",
];

export const WEIGHTS = [
  { value: 300, label: "細" },
  { value: 400, label: "常" },
  { value: 500, label: "中" },
  { value: 700, label: "粗" },
];

export const BUILTIN_STYLE_PRESETS: SavedStyle[] = [
  {
    id: "preset-white-shadow",
    label: "清透白字",
    builtin: true,
    style: {
      fontId: "lxgw-wenkai",
      fontWeight: 700,
      color: "#ffffff",
      opacity: 1,
      align: "center",
      direction: "horizontal",
      lineHeight: 1.32,
      letterSpacing: 4,
      plate: { mode: "none", color: "#f6f1e7", padding: 24, radius: 18, opacity: 0.9 },
      frame: { kind: "none", fill: "#fff066", stroke: "#1c1915", strokeWidth: 6, imageId: "", opacity: 0.72 },
      outline: { width: 0, color: "#1c1915" },
      shadow: { preset: "soft", color: "#1c1915", blur: 18, offsetX: 0, offsetY: 6, opacity: 0.48 },
    },
  },
  {
    id: "preset-highlighter",
    label: "螢光重點",
    builtin: true,
    style: {
      fontId: "zen-maru",
      fontWeight: 700,
      color: "#1c1915",
      opacity: 1,
      align: "center",
      direction: "horizontal",
      lineHeight: 1.38,
      letterSpacing: 3,
      plate: { mode: "none", color: "#f6f1e7", padding: 20, radius: 16, opacity: 0.92 },
      frame: { kind: "highlighter", fill: "#fff066", stroke: "#1c1915", strokeWidth: 0, imageId: "", opacity: 0.85 },
      outline: { width: 0, color: "#ffffff" },
      shadow: { preset: "none", color: "#1c1915", blur: 0, offsetX: 0, offsetY: 0, opacity: 0 },
    },
  },
  {
    id: "preset-brush-ink",
    label: "毛筆掃痕",
    builtin: true,
    style: {
      fontId: "noto-serif",
      fontWeight: 700,
      color: "#fffdf8",
      opacity: 1,
      align: "center",
      direction: "horizontal",
      lineHeight: 1.28,
      letterSpacing: 6,
      plate: { mode: "none", color: "#1c1915", padding: 24, radius: 18, opacity: 0.9 },
      frame: { kind: "brush", fill: "#1c4d3e", stroke: "#1c1915", strokeWidth: 0, imageId: "", opacity: 0.92 },
      outline: { width: 0, color: "#1c1915" },
      shadow: { preset: "soft", color: "#1c1915", blur: 10, offsetX: 0, offsetY: 3, opacity: 0.35 },
    },
  },
  {
    id: "preset-pill-lines",
    label: "奶油貼合底",
    builtin: true,
    style: {
      fontId: "chiron-hei",
      fontWeight: 500,
      color: "#2f2c29",
      opacity: 1,
      align: "center",
      direction: "horizontal",
      lineHeight: 1.45,
      letterSpacing: 2,
      plate: { mode: "lines", color: "#f6f1e7", padding: 20, radius: 22, opacity: 0.92 },
      frame: { kind: "none", fill: "#f6f1e7", stroke: "#1c1915", strokeWidth: 0, imageId: "", opacity: 0.9 },
      outline: { width: 0, color: "#ffffff" },
      shadow: { preset: "none", color: "#1c1915", blur: 0, offsetX: 0, offsetY: 0, opacity: 0 },
    },
  },
  {
    id: "preset-washi-tape",
    label: "日系紙膠帶",
    builtin: true,
    style: {
      fontId: "klee-one",
      fontWeight: 600,
      color: "#3a2e26",
      opacity: 1,
      align: "center",
      direction: "horizontal",
      lineHeight: 1.35,
      letterSpacing: 4,
      plate: { mode: "none", color: "#f6f1e7", padding: 24, radius: 16, opacity: 0.9 },
      frame: { kind: "tape", fill: "#e8dfd5", stroke: "#1c1915", strokeWidth: 0, imageId: "", opacity: 0.86 },
      outline: { width: 0, color: "#ffffff" },
      shadow: { preset: "none", color: "#1c1915", blur: 0, offsetX: 0, offsetY: 0, opacity: 0 },
    },
  },
  {
    id: "preset-sticker-outline",
    label: "描邊立體貼紙",
    builtin: true,
    style: {
      fontId: "zen-maru",
      fontWeight: 700,
      color: "#fffdf8",
      opacity: 1,
      align: "center",
      direction: "horizontal",
      lineHeight: 1.25,
      letterSpacing: 3,
      plate: { mode: "none", color: "#f6f1e7", padding: 20, radius: 16, opacity: 0.9 },
      frame: { kind: "none", fill: "#fffdf8", stroke: "#1c1915", strokeWidth: 0, imageId: "", opacity: 0.9 },
      outline: { width: 10, color: "#2f2c29" },
      shadow: { preset: "hard", color: "#2f2c29", blur: 0, offsetX: 6, offsetY: 8, opacity: 0.85 },
    },
  },
  {
    id: "preset-vertical-poem",
    label: "直排詩意",
    builtin: true,
    style: {
      fontId: "shippori-mincho",
      fontWeight: 500,
      color: "#f6f1e7",
      opacity: 1,
      align: "center",
      direction: "vertical",
      lineHeight: 1.48,
      letterSpacing: 6,
      plate: { mode: "none", color: "#1c1915", padding: 24, radius: 16, opacity: 0.8 },
      frame: { kind: "watercolor", fill: "#5f8596", stroke: "#1c1915", strokeWidth: 0, imageId: "", opacity: 0.58 },
      outline: { width: 0, color: "#1c1915" },
      shadow: { preset: "soft", color: "#1c1915", blur: 14, offsetX: 0, offsetY: 4, opacity: 0.45 },
    },
  },
];

export function presetById(id: string): Preset | undefined {
  return PRESETS.find((preset) => preset.id === id);
}

export function presetForSize(width: number, height: number): Preset | undefined {
  return PRESETS.find((preset) => preset.width === width && preset.height === height);
}

export function clampCanvasPx(value: number): number {
  return Math.min(MAX_CANVAS_PX, Math.max(MIN_CANVAS_PX, Math.round(value)));
}

export function exportFilename(project: Project): string {
  const preset = presetById(project.presetId);
  const label = preset?.label ?? "自訂";
  const background = project.background.mode === "transparent" ? "透明" : "純色";
  return `排字-${label}-${project.width}x${project.height}-${background}.png`;
}
