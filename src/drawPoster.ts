import { applyFont } from "./fonts";
import { blockFrame, frameOuterBounds, handlePoints, layoutBlock, plateBounds, rotatePoint, rotatedArtworkBox } from "./textLayout";
import type { Bounds } from "./textLayout";
import type { CustomFont, Project, TextBlock } from "./types";

export type FrameImage = { id: string; image: CanvasImageSource };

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
  frameImages: FrameImage[] = [],
): void {
  ctx.clearRect(0, 0, project.width, project.height);
  if (project.background.mode === "solid") {
    ctx.fillStyle = project.background.color;
    ctx.fillRect(0, 0, project.width, project.height);
  }
  for (const block of project.blocks) drawBlock(ctx, block, project, customFonts, frameImages);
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
  frameImages: FrameImage[] = [],
): void {
  const scale = Number.isFinite(resolutionScale) && resolutionScale > 0 ? resolutionScale : 1;
  canvas.width = Math.max(1, Math.round(project.width * scale));
  canvas.height = Math.max(1, Math.round(project.height * scale));
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawPoster(ctx, project, customFonts, options, frameImages);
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
  frameImages: FrameImage[],
): void {
  applyFont(ctx, block, customFonts);
  const measure = (text: string) => ctx.measureText(text).width;
  const laid = layoutBlock(measure, block, project.width, project.height);
  const frame = blockFrame(measure, block, project.width, project.height);
  withRotation(ctx, frame.centerX, frame.centerY, frame.rotation, () => {
    drawFrameShape(ctx, block, frame.bounds, frameImages);
    const plate = plateBounds(block, frame.bounds);
    if (plate) {
      ctx.fillStyle = block.plate.color;
      ctx.fillRect(plate.left, plate.top, plate.width, plate.height);
    }
    applyFont(ctx, block, customFonts);
    if (block.outline.width > 0) {
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      ctx.lineWidth = block.outline.width;
      ctx.strokeStyle = block.outline.color;
      for (const line of laid.lines) {
        if (!line.text) continue;
        ctx.strokeText(line.text, line.x, line.y);
      }
    }
    for (const line of laid.lines) {
      if (!line.text) continue;
      ctx.fillText(line.text, line.x, line.y);
    }
  });
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fillAndStroke(ctx: CanvasRenderingContext2D, block: TextBlock): void {
  ctx.fillStyle = block.frame.fill;
  ctx.fill();
  if (block.frame.strokeWidth > 0) {
    ctx.lineWidth = block.frame.strokeWidth;
    ctx.strokeStyle = block.frame.stroke;
    ctx.stroke();
  }
}

function drawFrameShape(ctx: CanvasRenderingContext2D, block: TextBlock, textBounds: Bounds, frameImages: FrameImage[]): void {
  const outer = frameOuterBounds(block, textBounds);
  if (!outer || block.frame.kind === "none") return;
  const { left, top, width, height } = outer;
  ctx.save();
  if (block.frame.kind === "rect" || block.frame.kind === "square") {
    ctx.beginPath();
    ctx.rect(left, top, width, height);
    fillAndStroke(ctx, block);
  } else if (block.frame.kind === "round") {
    roundRectPath(ctx, left, top, width, height, Math.min(width, height) * 0.28);
    fillAndStroke(ctx, block);
  } else if (block.frame.kind === "ellipse" || block.frame.kind === "circle") {
    ctx.beginPath();
    ctx.ellipse(left + width / 2, top + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, block);
  } else if (block.frame.kind === "cloud") {
    drawCloud(ctx, left, top, width, height, block.frame.fill);
  } else if (block.frame.kind === "brush") {
    drawBrush(ctx, left, top, width, height, block.frame.fill);
  } else if (block.frame.kind === "image") {
    const asset = frameImages.find((item) => item.id === block.frame.imageId);
    if (asset) drawContainedImage(ctx, asset.image, left, top, width, height);
  }
  ctx.restore();
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: string): void {
  ctx.fillStyle = color;
  const puffs: Array<[number, number, number, number]> = [
    [0.5, 0.68, 0.46, 0.26],
    [0.28, 0.52, 0.2, 0.2],
    [0.5, 0.4, 0.24, 0.24],
    [0.72, 0.5, 0.18, 0.18],
    [0.16, 0.66, 0.12, 0.12],
    [0.84, 0.64, 0.12, 0.12],
  ];
  for (const [cx, cy, rx, ry] of puffs) {
    ctx.beginPath();
    ctx.ellipse(x + width * cx, y + height * cy, width * rx, height * ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBrush(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(8, height * 0.22);
  ctx.beginPath();
  ctx.moveTo(x + width * 0.02, y + height * 0.72);
  ctx.quadraticCurveTo(x + width * 0.28, y + height * 0.98, x + width * 0.52, y + height * 0.7);
  ctx.quadraticCurveTo(x + width * 0.78, y + height * 0.42, x + width * 0.98, y + height * 0.66);
  ctx.stroke();
  ctx.lineWidth = Math.max(6, height * 0.1);
  ctx.beginPath();
  ctx.moveTo(x + width * 0.08, y + height * 0.28);
  ctx.quadraticCurveTo(x + width * 0.4, y + height * 0.08, x + width * 0.7, y + height * 0.3);
  ctx.quadraticCurveTo(x + width * 0.9, y + height * 0.42, x + width * 0.96, y + height * 0.24);
  ctx.stroke();
}

function drawContainedImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const source = image as CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number };
  const sourceWidth = source.naturalWidth || source.width || 0;
  const sourceHeight = source.naturalHeight || source.height || 0;
  if (!sourceWidth || !sourceHeight) return;
  const scale = Math.min(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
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

export function paintTightLine(
  canvas: HTMLCanvasElement,
  block: TextBlock,
  project: Project,
  customFonts: CustomFont[],
  frameImages: FrameImage[] = [],
): void {
  const measureCanvas = measureContext();
  applyFont(measureCanvas, block, customFonts);
  const measure = (text: string) => measureCanvas.measureText(text).width;
  const frame = blockFrame(measure, block, project.width, project.height);
  const box = rotatedArtworkBox(block, frame.bounds, frame.centerX, frame.centerY);
  const pad = 6;
  const left = Math.floor(box.left) - pad;
  const top = Math.floor(box.top) - pad;
  const width = Math.max(1, Math.ceil(box.right) + pad - left);
  const height = Math.max(1, Math.ceil(box.bottom) + pad - top);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.translate(-left, -top);
  drawBlock(ctx, block, project, customFonts, frameImages);
}

export async function posterBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((result) => resolve(result), "image/png"));
  if (!blob) throw new Error("匯出失敗，請再試一次。");
  return blob;
}
