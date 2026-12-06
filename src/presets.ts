import type { Project } from "./types";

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

export const TEXT_COLORS = ["#1c1915", "#ffffff", "#f6f1e7", "#e6d3a3", "#9f2d20", "#1c4d3e", "#1e3a5f", "#c45c26"];

export const BACKGROUND_COLORS = ["#f6f1e7", "#f3e0c4", "#ffffff", "#1c1915", "#1a3330", "#1e3a5f", "#8f2d2d", "#efe6f2"];

export const WEIGHTS = [
  { value: 300, label: "細" },
  { value: 400, label: "常" },
  { value: 500, label: "中" },
  { value: 700, label: "粗" },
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
