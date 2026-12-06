import { paintCanvas, posterBlob } from "./drawPoster";
import { ensureFonts } from "./fonts";
import { exportFilename } from "./presets";
import type { CustomFont, Project } from "./types";

export async function renderPosterBlob(project: Project, customFonts: CustomFont[]): Promise<{ blob: Blob; fontsReady: boolean }> {
  const fontsReady = await ensureFonts(project, customFonts);
  const canvas = document.createElement("canvas");
  paintCanvas(canvas, project, customFonts, { guides: false }, 1);
  if (canvas.width !== project.width || canvas.height !== project.height) {
    throw new Error("匯出尺寸唔啱。");
  }
  const blob = await posterBlob(canvas);
  return { blob, fontsReady };
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadPoster(project: Project, customFonts: CustomFont[]): Promise<boolean> {
  const { blob, fontsReady } = await renderPosterBlob(project, customFonts);
  saveBlob(blob, exportFilename(project));
  return fontsReady;
}
