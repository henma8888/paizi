import { paintCanvas, paintTightLine, posterBlob, type FrameImage } from "./drawPoster";
import { ensureFonts } from "./fonts";
import { exportFilename } from "./presets";
import type { CustomFont, Project, TextBlock } from "./types";

export async function renderPosterBlob(
  project: Project,
  customFonts: CustomFont[],
  frameImages: FrameImage[] = [],
): Promise<{ blob: Blob; fontsReady: boolean }> {
  const fontsReady = await ensureFonts(project, customFonts);
  const canvas = document.createElement("canvas");
  paintCanvas(canvas, project, customFonts, { guides: false }, 1, frameImages);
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

export async function downloadPoster(
  project: Project,
  customFonts: CustomFont[],
  frameImages: FrameImage[] = [],
): Promise<boolean> {
  const { blob, fontsReady } = await renderPosterBlob(project, customFonts, frameImages);
  saveBlob(blob, exportFilename(project));
  return fontsReady;
}

export async function renderLineBlob(
  block: TextBlock,
  project: Project,
  customFonts: CustomFont[],
  frameImages: FrameImage[] = [],
): Promise<Blob> {
  await ensureFonts({ ...project, blocks: [block] }, customFonts);
  const canvas = document.createElement("canvas");
  paintTightLine(canvas, block, project, customFonts, frameImages);
  return posterBlob(canvas);
}

export async function downloadSticker(
  block: TextBlock,
  project: Project,
  customFonts: CustomFont[],
  frameImages: FrameImage[] = [],
): Promise<void> {
  const blob = await renderLineBlob(block, project, customFonts, frameImages);
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  saveBlob(blob, `下筆貼紙-${stamp}.png`);
}

export async function copyLineImage(blobPromise: Promise<Blob>): Promise<"copied" | "shared" | "downloaded"> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })]);
      return "copied";
    }
  } catch {
    // iOS Safari often prefers resolved Blob or Web Share fallback.
  }
  const blob = await blobPromise;
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      return "copied";
    }
  } catch {
    // Share or download the same tight PNG.
  }
  const file = new File([blob], "下筆貼紙.png", { type: "image/png" });
  try {
    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      await navigator.share({ files: [file], title: "下筆排字貼紙" });
      return "shared";
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "shared";
  }
  saveBlob(blob, "下筆貼紙.png");
  return "downloaded";
}
