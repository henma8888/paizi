import { applyFont } from "./fonts";
import { blockFrame, frameOuterBounds, handlePoints, layoutBlock, plateBounds, rotatePoint, rotatedArtworkBox } from "./textLayout";
import type { Bounds, LaidLine } from "./textLayout";
import type { BrushStroke, CustomFont, Project, TextBlock } from "./types";

export type FrameImage = { id: string; image: CanvasImageSource };

export type DrawOptions = {
  guides: boolean;
  selectedId?: string | null;
  /** CSS pixels per project pixel, used to keep the selection stroke a constant screen size. */
  displayScale?: number;
};

const VERTICAL_ROTATE_CHARS = new Set("「」『』（）【】《》〈〉()[]{}—–─…⋯～~".split(""));
const VERTICAL_CORNER_PUNCT = new Set("，。、".split(""));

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

function hexToRgba(hex: string, alpha: number): string {
  const clamped = Math.min(1, Math.max(0, alpha));
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length === 3) {
    const r = Number.parseInt(cleaned[0] + cleaned[0], 16);
    const g = Number.parseInt(cleaned[1] + cleaned[1], 16);
    const b = Number.parseInt(cleaned[2] + cleaned[2], 16);
    if (![r, g, b].some(Number.isNaN)) return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  if (cleaned.length >= 6) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    if (![r, g, b].some(Number.isNaN)) return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  return hex;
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

function traceSmoothPath(ctx: CanvasRenderingContext2D, points: Array<{ x: number; y: number }>): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 1) {
    ctx.lineTo(points[0].x + 0.1, points[0].y + 0.1);
    return;
  }
  for (let i = 1; i < points.length - 1; i += 1) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

function drawFreehandStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: readonly BrushStroke[] | undefined,
  canvasWidth: number,
  canvasHeight: number,
): void {
  if (!strokes || strokes.length === 0) return;
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    const pts = stroke.points.map((point) => ({ x: point.x * canvasWidth, y: point.y * canvasHeight }));
    ctx.save();
    if (stroke.tool === "highlighter") {
      ctx.globalAlpha = Math.min(1, Math.max(0.08, stroke.opacity * 0.65));
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineCap = "butt";
      ctx.lineJoin = "round";
      traceSmoothPath(ctx, pts);
      ctx.stroke();
    } else if (stroke.tool === "watercolor") {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = stroke.color;
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = stroke.size * 0.45;
      ctx.globalAlpha = Math.min(1, Math.max(0.06, stroke.opacity * 0.28));
      ctx.lineWidth = stroke.size * 1.3;
      traceSmoothPath(ctx, pts);
      ctx.stroke();

      ctx.shadowBlur = stroke.size * 0.18;
      ctx.globalAlpha = Math.min(1, Math.max(0.08, stroke.opacity * 0.42));
      ctx.lineWidth = stroke.size * 0.85;
      traceSmoothPath(ctx, pts);
      ctx.stroke();
    } else {
      // Calligraphy multi-bristle brush
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = stroke.color;
      ctx.globalAlpha = Math.min(1, Math.max(0.1, stroke.opacity * 0.92));
      ctx.lineWidth = stroke.size;
      traceSmoothPath(ctx, pts);
      ctx.stroke();

      const offsets = [-0.36, 0.34, -0.18];
      for (const factor of offsets) {
        const shift = stroke.size * factor;
        ctx.globalAlpha = Math.min(1, Math.max(0.08, stroke.opacity * 0.48));
        ctx.lineWidth = Math.max(2, stroke.size * 0.22);
        traceSmoothPath(
          ctx,
          pts.map((p) => ({ x: p.x + shift * 0.45, y: p.y + shift })),
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawGlyphLines(
  ctx: CanvasRenderingContext2D,
  block: TextBlock,
  lines: readonly LaidLine[],
  mode: "stroke" | "fill",
): void {
  const isVertical = block.direction === "vertical";
  if (!isVertical) {
    for (const line of lines) {
      if (!line.text) continue;
      if (mode === "stroke") ctx.strokeText(line.text, line.x, line.y);
      else ctx.fillText(line.text, line.x, line.y);
    }
    return;
  }

  const charStep = Math.max(block.fontSize * 0.65, block.fontSize + (block.letterSpacing ?? 0));
  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  ctx.save();
  try {
    spaced.letterSpacing = "0px";
  } catch {
    // Ignore if browser does not support canvas letterSpacing.
  }
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  for (const col of lines) {
    if (!col.text) continue;
    const chars = [...col.text];
    const centerX = col.x + block.fontSize / 2;
    chars.forEach((char, idx) => {
      const centerY = col.y + idx * charStep + block.fontSize / 2;
      if (VERTICAL_ROTATE_CHARS.has(char)) {
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(Math.PI / 2);
        if (mode === "stroke") ctx.strokeText(char, 0, 0);
        else ctx.fillText(char, 0, 0);
        ctx.restore();
      } else if (VERTICAL_CORNER_PUNCT.has(char)) {
        const dx = block.fontSize * 0.26;
        const dy = -block.fontSize * 0.24;
        if (mode === "stroke") ctx.strokeText(char, centerX + dx, centerY + dy);
        else ctx.fillText(char, centerX + dx, centerY + dy);
      } else {
        if (mode === "stroke") ctx.strokeText(char, centerX, centerY);
        else ctx.fillText(char, centerX, centerY);
      }
    });
  }
  ctx.restore();
}

function drawBlock(
  ctx: CanvasRenderingContext2D,
  block: TextBlock,
  project: Project,
  customFonts: CustomFont[],
  frameImages: FrameImage[],
): void {
  // 1. Freehand brush strokes sit in canvas space behind the text.
  drawFreehandStrokes(ctx, block.strokes, project.width, project.height);

  applyFont(ctx, block, customFonts);
  const measure = (text: string) => ctx.measureText(text).width;
  const laid = layoutBlock(measure, block, project.width, project.height);
  const frame = blockFrame(measure, block, project.width, project.height);

  withRotation(ctx, frame.centerX, frame.centerY, frame.rotation, () => {
    // 2. Automatic frame / brush / highlighter / watercolor / tape behind text
    drawFrameShape(ctx, block, frame.bounds, laid.lines, frameImages);

    // 3. Text backing plate (solid rounded card or per-line snug pill)
    drawPlate(ctx, block, frame.bounds, laid.lines);

    // 4. Text with shadow, crisp outer outline, and fill
    applyFont(ctx, block, customFonts);
    const textOpacity = block.opacity ?? 1;
    const shadow = block.shadow;
    const hasShadow = Boolean(shadow && shadow.preset !== "none" && shadow.opacity > 0);
    const hasOutline = block.outline.width > 0;

    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0.05, textOpacity));

    const applyShadow = () => {
      if (!shadow || !hasShadow) return;
      ctx.shadowColor = hexToRgba(shadow.color, shadow.opacity);
      ctx.shadowBlur = shadow.blur;
      ctx.shadowOffsetX = shadow.offsetX;
      ctx.shadowOffsetY = shadow.offsetY;
    };

    const clearShadow = () => {
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    };

    if (hasOutline) {
      ctx.save();
      applyShadow();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.miterLimit = 2;
      // 2x width drawn underneath fill gives a true outer border without thinning the glyphs.
      ctx.lineWidth = block.outline.width * 2;
      ctx.strokeStyle = block.outline.color;
      drawGlyphLines(ctx, block, laid.lines, "stroke");
      ctx.restore();

      clearShadow();
      ctx.fillStyle = block.color;
      drawGlyphLines(ctx, block, laid.lines, "fill");
    } else if (hasShadow) {
      ctx.save();
      applyShadow();
      ctx.fillStyle = block.color;
      drawGlyphLines(ctx, block, laid.lines, "fill");
      ctx.restore();
    } else {
      ctx.fillStyle = block.color;
      drawGlyphLines(ctx, block, laid.lines, "fill");
    }

    ctx.restore();
  });
}

function drawPlate(
  ctx: CanvasRenderingContext2D,
  block: TextBlock,
  textBounds: Bounds,
  lines: readonly LaidLine[],
): void {
  if (block.plate.mode === "none") return;
  const opacity = block.plate.opacity ?? 0.92;
  const radius = block.plate.radius ?? 18;
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0.05, opacity));
  ctx.fillStyle = block.plate.color;

  if (block.plate.mode === "lines") {
    const padX = block.plate.padding;
    const padY = block.direction === "vertical" ? block.plate.padding : Math.max(6, block.plate.padding * 0.55);
    for (const line of lines) {
      if (!line.text) continue;
      const x = line.x - padX;
      const y = line.y - padY;
      const w = line.width + padX * 2;
      const h = line.height + padY * 2;
      roundRectPath(ctx, x, y, w, h, radius);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const plate = plateBounds(block, textBounds);
  if (plate) {
    roundRectPath(ctx, plate.left, plate.top, plate.width, plate.height, radius);
    ctx.fill();
  }
  ctx.restore();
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

function drawFrameShape(
  ctx: CanvasRenderingContext2D,
  block: TextBlock,
  textBounds: Bounds,
  lines: readonly LaidLine[],
  frameImages: FrameImage[],
): void {
  const outer = frameOuterBounds(block, textBounds);
  if (!outer || block.frame.kind === "none") return;
  const { left, top, width, height } = outer;
  const alpha = block.frame.opacity ?? 0.92;
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0.08, alpha));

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
    drawCalligraphyBrush(ctx, left, top, width, height, block.frame.fill);
  } else if (block.frame.kind === "highlighter") {
    drawHighlighter(ctx, block, lines);
  } else if (block.frame.kind === "watercolor") {
    drawWatercolor(ctx, left, top, width, height, block.frame.fill);
  } else if (block.frame.kind === "tape") {
    drawWashiTape(ctx, left, top, width, height, block.frame.fill);
  } else if (block.frame.kind === "image") {
    const asset = frameImages.find((item) => item.id === block.frame.imageId);
    if (asset) drawContainedImage(ctx, asset.image, left, top, width, height);
  }
  ctx.restore();
}

function drawHighlighter(ctx: CanvasRenderingContext2D, block: TextBlock, lines: readonly LaidLine[]): void {
  ctx.fillStyle = block.frame.fill;
  const isVertical = block.direction === "vertical";
  const pad = Math.max(block.fontSize * 0.22, 12);

  for (const line of lines) {
    if (!line.text) continue;
    if (isVertical) {
      const stripW = line.width * 0.56;
      const x = line.x + line.width * 0.36;
      const y = line.y - pad * 0.7;
      const h = line.height + pad * 1.4;
      const slant = Math.min(12, stripW * 0.24);
      ctx.beginPath();
      ctx.moveTo(x, y + slant);
      ctx.lineTo(x + stripW, y);
      ctx.lineTo(x + stripW, y + h - slant);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
    } else {
      const stripH = line.height * 0.54;
      const x = line.x - pad;
      const y = line.y + line.height * 0.48;
      const w = line.width + pad * 2;
      const slant = Math.min(16, stripH * 0.28);
      ctx.beginPath();
      ctx.moveTo(x + slant, y);
      ctx.lineTo(x + w, y - slant * 0.18);
      ctx.lineTo(x + w - slant, y + stripH);
      ctx.lineTo(x, y + stripH + slant * 0.12);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawCalligraphyBrush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Main expressive organic ink band
  ctx.beginPath();
  ctx.moveTo(x + width * 0.03, y + height * 0.22);
  ctx.bezierCurveTo(
    x + width * 0.28,
    y + height * 0.06,
    x + width * 0.72,
    y + height * 0.14,
    x + width * 0.96,
    y + height * 0.16,
  );
  ctx.quadraticCurveTo(x + width * 0.99, y + height * 0.48, x + width * 0.93, y + height * 0.82);
  ctx.bezierCurveTo(
    x + width * 0.68,
    y + height * 0.94,
    x + width * 0.24,
    y + height * 0.86,
    x + width * 0.05,
    y + height * 0.84,
  );
  ctx.quadraticCurveTo(x + width * 0.01, y + height * 0.52, x + width * 0.03, y + height * 0.22);
  ctx.closePath();
  ctx.fill();

  // Dry-brush trailing bristles on right & left edges
  const bristles: Array<[number, number, number, number, number]> = [
    [0.01, 0.34, 0.99, 0.28, 0.09],
    [0.06, 0.74, 0.98, 0.76, 0.075],
    [0.72, 0.18, 1.0, 0.14, 0.045],
    [0.76, 0.84, 0.99, 0.88, 0.04],
  ];
  for (const [x1, y1, x2, y2, wRatio] of bristles) {
    ctx.lineWidth = Math.max(3, height * wRatio);
    ctx.beginPath();
    ctx.moveTo(x + width * x1, y + height * y1);
    ctx.quadraticCurveTo(
      x + width * ((x1 + x2) / 2),
      y + height * ((y1 + y2) / 2 + (y1 > 0.5 ? 0.06 : -0.05)),
      x + width * x2,
      y + height * y2,
    );
    ctx.stroke();
  }
}

function drawWatercolor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
): void {
  const blobs: Array<[number, number, number, number, number]> = [
    [0.5, 0.52, 0.44, 0.38, 0.48],
    [0.28, 0.46, 0.26, 0.3, 0.38],
    [0.72, 0.54, 0.26, 0.32, 0.36],
    [0.44, 0.34, 0.28, 0.22, 0.28],
    [0.58, 0.68, 0.3, 0.22, 0.3],
  ];
  const baseAlpha = ctx.globalAlpha;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = Math.max(12, Math.min(width, height) * 0.14);
  for (const [cx, cy, rx, ry, a] of blobs) {
    ctx.globalAlpha = baseAlpha * a;
    ctx.beginPath();
    ctx.ellipse(x + width * cx, y + height * cy, width * rx, height * ry, (cx - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = baseAlpha;
}

function drawWashiTape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
): void {
  const teeth = Math.max(5, Math.min(12, Math.round(height / 18)));
  const jag = Math.min(16, width * 0.045);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + jag, y);
  ctx.lineTo(x + width - jag, y);
  for (let i = 0; i < teeth; i += 1) {
    const t1 = y + ((i + 0.5) / teeth) * height;
    const t2 = y + ((i + 1) / teeth) * height;
    ctx.lineTo(x + width - (i % 2 === 0 ? 0 : jag * 0.45), t1);
    ctx.lineTo(x + width - jag, t2);
  }
  ctx.lineTo(x + jag, y + height);
  for (let i = teeth - 1; i >= 0; i -= 1) {
    const t1 = y + ((i + 0.5) / teeth) * height;
    const t2 = y + (i / teeth) * height;
    ctx.lineTo(x + (i % 2 === 0 ? 0 : jag * 0.45), t1);
    ctx.lineTo(x + jag, t2);
  }
  ctx.closePath();
  ctx.fill();

  // Subtle translucent paper highlight along top edge
  ctx.save();
  ctx.globalAlpha = ctx.globalAlpha * 0.25;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x + jag, y + height * 0.08, width - jag * 2, Math.max(3, height * 0.1));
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
    ctx.strokeStyle = "#d96846";
    ctx.lineWidth = 2 / displayScale;
    ctx.setLineDash([10 / displayScale, 7 / displayScale]);
    ctx.strokeRect(
      frame.bounds.left - pad,
      frame.bounds.top - pad,
      frame.bounds.width + pad * 2,
      frame.bounds.height + pad * 2,
    );
    ctx.restore();
  });
  ctx.save();
  ctx.strokeStyle = "#d96846";
  ctx.fillStyle = "#fffdf8";
  ctx.lineWidth = 2 / displayScale;
  ctx.beginPath();
  ctx.moveTo(stem.x, stem.y);
  ctx.lineTo(handles.rotate.x, handles.rotate.y);
  ctx.stroke();
  const radius = 7.5 / displayScale;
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
  exportScale = 2,
): void {
  const measureCanvas = measureContext();
  applyFont(measureCanvas, block, customFonts);
  const measure = (text: string) => measureCanvas.measureText(text).width;
  const frame = blockFrame(measure, block, project.width, project.height);
  const box = rotatedArtworkBox(block, frame.bounds, frame.centerX, frame.centerY, project.width, project.height);
  const pad = 12;
  const left = Math.floor(box.left) - pad;
  const top = Math.floor(box.top) - pad;
  const rawWidth = Math.max(1, Math.ceil(box.right) + pad - left);
  const rawHeight = Math.max(1, Math.ceil(box.bottom) + pad - top);
  // Keep exported PNG razor-sharp while capping giant canvases around 2800px for clipboard reliability.
  const maxDim = Math.max(rawWidth, rawHeight);
  const scale = Math.min(exportScale, maxDim > 0 ? Math.max(1, 2600 / maxDim) : 1);
  canvas.width = Math.max(1, Math.round(rawWidth * scale));
  canvas.height = Math.max(1, Math.round(rawHeight * scale));
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
  drawBlock(ctx, block, project, customFonts, frameImages);
}

export async function posterBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((result) => resolve(result), "image/png"));
  if (!blob) throw new Error("匯出失敗，請再試一次。");
  return blob;
}
