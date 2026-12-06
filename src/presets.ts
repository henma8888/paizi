import type { Project } from "./types";

export type Preset = {
  id: string;
  label: string;
  detail: string;
  width: number;
  height: number;
};

export const PRESETS: Preset[] = [
  { id: "story", label: "限時動態", detail: "1080×1920", width: 1080, height: 1920 },
  { id: "portrait", label: "直向貼文", detail: "1080×1350", width: 1080, height: 1350 },
  { id: "square", label: "正方形", detail: "1080×1080", width: 1080, height: 1080 },
  { id: "landscape", label: "橫向", detail: "1920×1080", width: 1920, height: 1080 },
];

export const TEXT_COLORS = ["#1c1915", "#ffffff", "#f6f1e7", "#e6d3a3", "#9f2d20", "#1c4d3e", "#1e3a5f", "#c45c26"];

export const BACKGROUND_COLORS = ["#f6f1e7", "#f3e0c4", "#ffffff", "#1c1915", "#1a3330", "#1e3a5f", "#8f2d2d", "#efe6f2"];

export const WEIGHTS = [
  { value: 300, label: "細" },
  { value: 400, label: "常" },
  { value: 500, label: "中" },
  { value: 700, label: "粗" },
];

export function presetById(id: string): Preset {
  return PRESETS.find((preset) => preset.id === id) ?? PRESETS[0];
}

export function exportFilename(project: Project): string {
  const preset = presetById(project.presetId);
  const background = project.background.mode === "transparent" ? "透明" : "純色";
  return `排字-${preset.label}-${project.width}x${project.height}-${background}.png`;
}
