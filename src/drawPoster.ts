import { applyFont } from "./fonts";
import { blockFrame, handlePoints, layoutBlock, rotatePoint } from "./textLayout";
import type { CustomFont, Project, TextBlock } from "./types";

export type DrawOptions = {
  guides: boolean;
  selectedId?: string | null;
  /** CSS pixels per project pixel, used to keep the selection stroke a constant screen size. */
  displayScale?: number;
};

let measureCtx: CanvasRenderingContext2D | null = null;

export function measureContext(): CanvasRenderingContext2D {
  if (!measureCtx) {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("呢部瀏覽器畫唔到圖。");
    measureCtx = context;
  }
  return measureCtx;
}

export function measurerFor(block: TextBlock, customFonts: CustomFont[]): (text: string) => number {
  const context = measureContext();
  applyFont(context, block, customFonts);
  return (text) => context.measureText(text).width;
}

export function drawPoster(
  ctx: CanvasRenderingContext2D,
  project: Project,
  customFonts: CustomFont[],
  options: DrawOptions,
): void {
  ctx.clearRect(0, 0, project.width, project.height);
  if (project.background.mode === "solid") {
    ctx.fillStyle = project.background.color;
    ctx.fillRect(0, 0, project.width, project.height);
  }
  for (const block of project.blocks) drawBlock(ctx, block, project, customFonts);
  if (!options.guides || !options.selectedId) return;
  const selected = project.blocks.find((block) => block.id === options.selectedId);
  if (selected) drawGuide(ctx, selected, project, customFonts, options.displayScale ?? 1);
}

export function paintCanvas(
  canvas: HTMLCanvasElement,
  project: Project,
  customFonts: CustomFont[],
  options: DrawOptions,
  resolutionScale = 1,
): void {
  const scale = Number.isFinite(resolutionScale) && resolutionScale > 0 ? resolutionScale : 1;
  canvas.width = Math.max(1, Math.round(project.width * scale));
  canvas.height = Math.max(1, Math.round(project.height * scale));
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawPoster(ctx, project, customFonts, options);
}

function withRotation(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  degrees: number,
  draw: () => void,
): void {
  ctx.save();
  if (degrees) {
    ctx.translate(centerX, centerY);
    ctx.rotate((degrees * Math.PI) / 180);
    ctx.translate(-centerX, -centerY);
  }
  draw();
  ctx.restore();
}

function drawBlock(
  ctx: CanvasRenderingContext2D,
  block: TextBlock,
  project: Project,
  customFonts: CustomFont[],
): void {
  applyFont(ctx, block, customFonts);
  const measure = (text: string) => ctx.measureText(text).width;
  const laid = layoutBlock(measure, block, project.width, project.height);
  const frame = blockFrame(measure, block, project.width, project.height);
  withRotation(ctx, frame.centerX, frame.centerY, frame.rotation, () => {
    for (const line of laid.lines) {
      if (!line.text) continue;
      ctx.fillText(line.text, line.x, line.y);
    }
  });
}

function drawGuide(
  ctx: CanvasRenderingContext2D,
  block: TextBlock,
  project: Project,
  customFonts: CustomFont[],
  displayScale: number,
): void {
  applyFont(ctx, block, customFonts);
  const measure = (text: string) => ctx.measureText(text).width;
  const frame = blockFrame(measure, block, project.width, project.height);
  const pad = 12 / displayScale;
  const handles = handlePoints(frame, displayScale);
  const stem = rotatePoint(frame.centerX, frame.bounds.top - pad, frame.centerX, frame.centerY, frame.rotation);
  withRotation(ctx, frame.centerX, frame.centerY, frame.rotation, () => {
    ctx.save();
    ctx.strokeStyle = "#ff5a36";
    ctx.lineWidth = 2.5 / displayScale;
    ctx.setLineDash([12 / displayScale, 8 / displayScale]);
    ctx.strokeRect(
      frame.bounds.left - pad,
      frame.bounds.top - pad,
      frame.bounds.width + pad * 2,
      frame.bounds.height + pad * 2,
    );
    ctx.restore();
  });
  ctx.save();
  ctx.strokeStyle = "#ff5a36";
  ctx.fillStyle = "#fffdf8";
  ctx.lineWidth = 2.5 / displayScale;
  ctx.beginPath();
  ctx.moveTo(stem.x, stem.y);
  ctx.lineTo(handles.rotate.x, handles.rotate.y);
  ctx.stroke();
  const radius = 8 / displayScale;
  for (const point of [handles.nw, handles.ne, handles.sw, handles.se, handles.rotate]) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export async function posterBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((result) => resolve(result), "image/png"));
  if (!blob) throw new Error("匯出失敗，請再試一次。");
  return blob;
}
