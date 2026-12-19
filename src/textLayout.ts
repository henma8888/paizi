import type { Align, BrushStroke, TextBlock } from "./types";

const NO_LINE_START = new Set("，。、！？：；」』）】》〉,…,.!?;:)]}".split(""));

export type LaidLine = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Bounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

export type LaidBlock = {
  lines: LaidLine[];
  bounds: Bounds;
};

function isAtom(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 0x2e80 && code <= 0x9fff) return true;
  if (code >= 0xf900 && code <= 0xfaff) return true;
  if (code >= 0xff00 && code <= 0xffef) return true;
  if (code >= 0x3000 && code <= 0x303f) return true;
  return NO_LINE_START.has(char) || "「『（【《〈\"'".includes(char);
}

export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let word = "";
  const flush = () => {
    if (!word) return;
    tokens.push(word);
    word = "";
  };
  for (const char of text) {
    if (char === " " || char === "\t") {
      flush();
      tokens.push(char);
      continue;
    }
    if (isAtom(char)) {
      flush();
      tokens.push(char);
      continue;
    }
    word += char;
  }
  flush();
  return tokens;
}

function applyKinsoku(lines: string[]): string[] {
  const next = [...lines];
  for (let index = 1; index < next.length; index += 1) {
    while (next[index] && NO_LINE_START.has(next[index][0]) && next[index - 1]) {
      next[index - 1] += next[index][0];
      next[index] = next[index].slice(1);
    }
  }
  const kept = next.filter((line) => line.length > 0);
  return kept.length ? kept : [""];
}

function wrapParagraph(measure: (text: string) => number, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  const push = () => {
    lines.push(line.replace(/[ \t]+$/g, ""));
    line = "";
  };

  for (const token of tokenize(text)) {
    if (token === " " || token === "\t") {
      if (!line) continue;
      if (measure(`${line} `) <= maxWidth) line += " ";
      else push();
      continue;
    }
    if (line && measure(line + token) > maxWidth) push();
    if (!line && measure(token) > maxWidth) {
      let chunk = "";
      for (const char of token) {
        if (chunk && measure(chunk + char) > maxWidth) {
          lines.push(chunk);
          chunk = char;
        } else {
          chunk += char;
        }
      }
      line = chunk;
      continue;
    }
    line += token;
  }

  if (line || lines.length === 0) lines.push(line.replace(/[ \t]+$/g, ""));
  return applyKinsoku(lines);
}

export function wrapText(measure: (text: string) => number, text: string, maxWidth: number): string[] {
  const safeWidth = Math.max(1, maxWidth);
  const lines: string[] = [];
  const paragraphs = text.split("\n");
  paragraphs.forEach((paragraph) => {
    if (paragraph === "") {
      lines.push("");
      return;
    }
    lines.push(...wrapParagraph(measure, paragraph, safeWidth));
  });
  return lines.length ? lines : [""];
}

function wrapVertical(text: string, maxCharsPerCol: number): string[] {
  const limit = Math.max(1, maxCharsPerCol);
  const columns: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (paragraph === "") {
      columns.push("");
      continue;
    }
    const chars = [...paragraph];
    const parts: string[] = [];
    for (let i = 0; i < chars.length; i += limit) {
      parts.push(chars.slice(i, i + limit).join(""));
    }
    columns.push(...applyKinsoku(parts));
  }
  return columns.length ? columns : [""];
}

function lineX(align: Align, anchor: number, lineWidth: number): number {
  if (align === "center") return anchor - lineWidth / 2;
  if (align === "right") return anchor - lineWidth;
  return anchor;
}

export function layoutBlock(
  measure: (text: string) => number,
  block: Pick<TextBlock, "text" | "x" | "y" | "width" | "fontSize" | "lineHeight" | "align"> &
    Partial<Pick<TextBlock, "direction" | "letterSpacing">>,
  canvasWidth: number,
  canvasHeight: number,
): LaidBlock {
  if (block.direction === "vertical") {
    const charStep = Math.max(block.fontSize * 0.65, block.fontSize + (block.letterSpacing ?? 0));
    const maxColHeight = Math.max(block.fontSize * 2, canvasHeight * 0.72);
    const maxChars = Math.max(1, Math.floor(maxColHeight / charStep));
    const cols = block.text.length ? wrapVertical(block.text, maxChars) : [""];
    const colPitch = block.fontSize * block.lineHeight;
    const totalWidth = Math.max(1, cols.length) * colPitch;
    const anchor = block.x * canvasWidth;
    const startLeft = lineX(block.align, anchor, totalWidth);
    const top = block.y * canvasHeight;

    const lines: LaidLine[] = cols.map((text, index) => {
      const charCount = Math.max(1, [...text].length);
      const colHeight = text ? (charCount - 1) * charStep + block.fontSize : block.fontSize;
      // Right-to-left column progression for Traditional Chinese vertical typography.
      const colX = startLeft + (cols.length - 1 - index) * colPitch + (colPitch - block.fontSize) / 2;
      return {
        text,
        x: colX,
        y: top,
        width: block.fontSize,
        height: colHeight,
      };
    });

    const left = Math.min(...lines.map((line) => line.x));
    const right = Math.max(...lines.map((line) => line.x + line.width));
    const bottom = Math.max(...lines.map((line) => line.y + line.height));
    return {
      lines,
      bounds: {
        left,
        top,
        right,
        bottom,
        width: Math.max(right - left, 1),
        height: Math.max(bottom - top, 1),
      },
    };
  }

  const maxWidth = Math.max(8, block.width * canvasWidth);
  const content = block.text.length ? wrapText(measure, block.text, maxWidth) : [""];
  const lineHeight = block.fontSize * block.lineHeight;
  const anchor = block.x * canvasWidth;
  const top = block.y * canvasHeight;
  const lines: LaidLine[] = content.map((text, index) => {
    const measured = text ? measure(text) : block.fontSize;
    const width = Math.max(measured, text ? 0 : block.fontSize);
    return {
      text,
      x: lineX(block.align, anchor, width),
      y: top + index * lineHeight,
      width,
      height: block.fontSize,
    };
  });
  const left = Math.min(...lines.map((line) => line.x));
  const right = Math.max(...lines.map((line) => line.x + line.width));
  const height = Math.max(lines.length, 1) * lineHeight;
  return {
    lines,
    bounds: {
      left,
      top,
      right,
      bottom: top + height,
      width: Math.max(right - left, 1),
      height,
    },
  };
}

export type HandleKind = "nw" | "ne" | "sw" | "se" | "rotate";

export type BlockFrame = {
  bounds: Bounds;
  centerX: number;
  centerY: number;
  rotation: number;
};

export function blockFrame(
  measure: (text: string) => number,
  block: TextBlock,
  canvasWidth: number,
  canvasHeight: number,
): BlockFrame {
  const { bounds } = layoutBlock(measure, block, canvasWidth, canvasHeight);
  return {
    bounds,
    centerX: bounds.left + bounds.width / 2,
    centerY: bounds.top + bounds.height / 2,
    rotation: block.rotation || 0,
  };
}

export function rotatePoint(
  x: number,
  y: number,
  centerX: number,
  centerY: number,
  degrees: number,
): { x: number; y: number } {
  const radians = (degrees * Math.PI) / 180;
  const dx = x - centerX;
  const dy = y - centerY;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: centerX + dx * cos - dy * sin,
    y: centerY + dx * sin + dy * cos,
  };
}

export function canvasToLocal(
  x: number,
  y: number,
  centerX: number,
  centerY: number,
  degrees: number,
): { x: number; y: number } {
  return rotatePoint(x, y, centerX, centerY, -degrees);
}

function expanded(bounds: Bounds, amount: number): Bounds {
  return {
    left: bounds.left - amount,
    top: bounds.top - amount,
    right: bounds.right + amount,
    bottom: bounds.bottom + amount,
    width: bounds.width + amount * 2,
    height: bounds.height + amount * 2,
  };
}

export function unionBounds(parts: Bounds[]): Bounds {
  const left = Math.min(...parts.map((part) => part.left));
  const top = Math.min(...parts.map((part) => part.top));
  const right = Math.max(...parts.map((part) => part.right));
  const bottom = Math.max(...parts.map((part) => part.bottom));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function squareBounds(bounds: Bounds): Bounds {
  const side = Math.max(bounds.width, bounds.height);
  const centerX = bounds.left + bounds.width / 2;
  const centerY = bounds.top + bounds.height / 2;
  return {
    left: centerX - side / 2,
    top: centerY - side / 2,
    right: centerX + side / 2,
    bottom: centerY + side / 2,
    width: side,
    height: side,
  };
}

export function plateBounds(block: TextBlock, textBounds: Bounds): Bounds | null {
  if (block.plate?.mode !== "solid" && block.plate?.mode !== "lines") return null;
  return expanded(textBounds, block.plate.padding);
}

export function frameOuterBounds(block: TextBlock, textBounds: Bounds): Bounds | null {
  if (!block.frame || block.frame.kind === "none") return null;
  const pad = Math.max(block.fontSize * 0.16, block.plate?.mode !== "none" ? block.plate.padding : 0);
  let bounds = expanded(textBounds, pad + block.frame.strokeWidth);
  if (block.frame.kind === "square" || block.frame.kind === "circle") bounds = squareBounds(bounds);
  if (block.frame.kind === "cloud") {
    bounds = expanded(bounds, Math.max(bounds.width, bounds.height) * 0.08);
    bounds.top -= bounds.height * 0.22;
    bounds.height = bounds.bottom - bounds.top;
  }
  if (block.frame.kind === "brush") {
    const padX = Math.max(block.fontSize * 0.55, bounds.width * 0.16);
    const padY = Math.max(block.fontSize * 0.28, bounds.height * 0.22);
    bounds = {
      left: bounds.left - padX,
      right: bounds.right + padX * 1.15,
      top: bounds.top - padY,
      bottom: bounds.bottom + padY,
      width: 0,
      height: 0,
    };
    bounds.width = bounds.right - bounds.left;
    bounds.height = bounds.bottom - bounds.top;
  }
  if (block.frame.kind === "highlighter") {
    const padX = Math.max(block.fontSize * 0.28, 16);
    const padY = Math.max(block.fontSize * 0.14, 8);
    bounds = {
      left: textBounds.left - padX,
      right: textBounds.right + padX,
      top: textBounds.top - padY,
      bottom: textBounds.bottom + padY,
      width: 0,
      height: 0,
    };
    bounds.width = bounds.right - bounds.left;
    bounds.height = bounds.bottom - bounds.top;
  }
  if (block.frame.kind === "watercolor") {
    const padX = Math.max(block.fontSize * 0.52, bounds.width * 0.18);
    const padY = Math.max(block.fontSize * 0.42, bounds.height * 0.24);
    bounds = {
      left: bounds.left - padX,
      right: bounds.right + padX,
      top: bounds.top - padY,
      bottom: bounds.bottom + padY,
      width: 0,
      height: 0,
    };
    bounds.width = bounds.right - bounds.left;
    bounds.height = bounds.bottom - bounds.top;
  }
  if (block.frame.kind === "tape") {
    const padX = Math.max(block.fontSize * 0.58, 36);
    const padY = Math.max(block.fontSize * 0.24, 18);
    bounds = {
      left: textBounds.left - padX,
      right: textBounds.right + padX,
      top: textBounds.top - padY,
      bottom: textBounds.bottom + padY,
      width: 0,
      height: 0,
    };
    bounds.width = bounds.right - bounds.left;
    bounds.height = bounds.bottom - bounds.top;
  }
  if (block.frame.kind === "image") bounds = expanded(bounds, Math.max(bounds.width, bounds.height) * 0.06);
  return bounds;
}

export function artworkLocalBounds(block: TextBlock, textBounds: Bounds): Bounds {
  const outline = block.outline?.width ?? 0;
  const parts: Bounds[] = [expanded(textBounds, outline)];
  const shadow = block.shadow;
  if (shadow && shadow.preset !== "none") {
    const blurPad = shadow.blur * 1.4 + outline;
    parts.push({
      left: textBounds.left + Math.min(0, shadow.offsetX) - blurPad,
      top: textBounds.top + Math.min(0, shadow.offsetY) - blurPad,
      right: textBounds.right + Math.max(0, shadow.offsetX) + blurPad,
      bottom: textBounds.bottom + Math.max(0, shadow.offsetY) + blurPad,
      width: 0,
      height: 0,
    });
  }
  const plate = plateBounds(block, textBounds);
  const frame = frameOuterBounds(block, textBounds);
  if (plate) parts.push(plate);
  if (frame) parts.push(frame);
  return unionBounds(parts);
}

export function strokesBounds(
  strokes: readonly BrushStroke[] | undefined,
  canvasWidth: number,
  canvasHeight: number,
): Bounds | null {
  if (!strokes || strokes.length === 0) return null;
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let found = false;
  for (const stroke of strokes) {
    if (!stroke.points.length) continue;
    const pad = stroke.tool === "watercolor" ? stroke.size * 1.35 : stroke.size * 0.85;
    for (const point of stroke.points) {
      const px = point.x * canvasWidth;
      const py = point.y * canvasHeight;
      left = Math.min(left, px - pad);
      top = Math.min(top, py - pad);
      right = Math.max(right, px + pad);
      bottom = Math.max(bottom, py + pad);
      found = true;
    }
  }
  if (!found) return null;
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

export function rotatedArtworkBox(
  block: TextBlock,
  textBounds: Bounds,
  centerX: number,
  centerY: number,
  canvasWidth?: number,
  canvasHeight?: number,
): Bounds {
  const local = artworkLocalBounds(block, textBounds);
  const corners = [
    rotatePoint(local.left, local.top, centerX, centerY, block.rotation || 0),
    rotatePoint(local.right, local.top, centerX, centerY, block.rotation || 0),
    rotatePoint(local.right, local.bottom, centerX, centerY, block.rotation || 0),
    rotatePoint(local.left, local.bottom, centerX, centerY, block.rotation || 0),
  ];
  const left = Math.min(...corners.map((corner) => corner.x));
  const top = Math.min(...corners.map((corner) => corner.y));
  const right = Math.max(...corners.map((corner) => corner.x));
  const bottom = Math.max(...corners.map((corner) => corner.y));
  const box: Bounds = { left, top, right, bottom, width: right - left, height: bottom - top };
  if (canvasWidth && canvasHeight) {
    const brushBox = strokesBounds(block.strokes, canvasWidth, canvasHeight);
    if (brushBox) return unionBounds([box, brushBox]);
  }
  return box;
}

function insideFrame(block: TextBlock, frame: BlockFrame, x: number, y: number, pad: number): boolean {
  const local = canvasToLocal(x, y, frame.centerX, frame.centerY, frame.rotation);
  const art = artworkLocalBounds(block, frame.bounds);
  return local.x >= art.left - pad && local.x <= art.right + pad && local.y >= art.top - pad && local.y <= art.bottom + pad;
}

export function hitTest(
  blocks: TextBlock[],
  pointX: number,
  pointY: number,
  measureFor: (block: TextBlock) => (text: string) => number,
  canvasWidth: number,
  canvasHeight: number,
  pad: number,
): string | null {
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const block = blocks[index];
    const frame = blockFrame(measureFor(block), block, canvasWidth, canvasHeight);
    if (insideFrame(block, frame, pointX, pointY, pad)) return block.id;
  }
  return null;
}

export function handlePoints(
  frame: BlockFrame,
  displayScale: number,
): Record<HandleKind, { x: number; y: number }> {
  const pad = 12 / displayScale;
  const left = frame.bounds.left - pad;
  const right = frame.bounds.right + pad;
  const top = frame.bounds.top - pad;
  const bottom = frame.bounds.bottom + pad;
  const midX = (left + right) / 2;
  const locals: Record<HandleKind, { x: number; y: number }> = {
    nw: { x: left, y: top },
    ne: { x: right, y: top },
    sw: { x: left, y: bottom },
    se: { x: right, y: bottom },
    rotate: { x: midX, y: top - 46 / displayScale },
  };
  return {
    nw: rotatePoint(locals.nw.x, locals.nw.y, frame.centerX, frame.centerY, frame.rotation),
    ne: rotatePoint(locals.ne.x, locals.ne.y, frame.centerX, frame.centerY, frame.rotation),
    sw: rotatePoint(locals.sw.x, locals.sw.y, frame.centerX, frame.centerY, frame.rotation),
    se: rotatePoint(locals.se.x, locals.se.y, frame.centerX, frame.centerY, frame.rotation),
    rotate: rotatePoint(locals.rotate.x, locals.rotate.y, frame.centerX, frame.centerY, frame.rotation),
  };
}

export function hitHandle(
  pointX: number,
  pointY: number,
  block: TextBlock,
  measure: (text: string) => number,
  canvasWidth: number,
  canvasHeight: number,
  displayScale: number,
): HandleKind | null {
  const frame = blockFrame(measure, block, canvasWidth, canvasHeight);
  const points = handlePoints(frame, displayScale);
  const radius = 22 / displayScale;
  const order: HandleKind[] = ["rotate", "nw", "ne", "sw", "se"];
  let closest: HandleKind | null = null;
  let closestDistance = radius;
  for (const kind of order) {
    const point = points[kind];
    const distance = Math.hypot(point.x - pointX, point.y - pointY);
    if (distance <= closestDistance) {
      closest = kind;
      closestDistance = distance;
    }
  }
  return closest;
}

export function scaleBlockAroundCenter(
  block: TextBlock,
  ratio: number,
  measureFor: (block: TextBlock) => (text: string) => number,
  canvasWidth: number,
  canvasHeight: number,
): TextBlock {
  const safeRatio = clamp(ratio, 0.15, 8);
  const start = blockFrame(measureFor(block), block, canvasWidth, canvasHeight);
  const next: TextBlock = {
    ...block,
    fontSize: clamp(block.fontSize * safeRatio, 8, 2400),
    width: clamp(block.width * safeRatio, 0.05, 4),
    letterSpacing: block.letterSpacing * safeRatio,
    plate: {
      ...block.plate,
      padding: block.plate.padding * safeRatio,
      radius: (block.plate.radius ?? 16) * safeRatio,
    },
    frame: { ...block.frame, strokeWidth: block.frame.strokeWidth * safeRatio },
    outline: { ...block.outline, width: block.outline.width * safeRatio },
  };
  const laid = blockFrame(measureFor(next), next, canvasWidth, canvasHeight);
  return {
    ...next,
    x: next.x + (start.centerX - laid.centerX) / canvasWidth,
    y: next.y + (start.centerY - laid.centerY) / canvasHeight,
  };
}

export function realign(
  block: TextBlock,
  align: Align,
  measure: (text: string) => number,
  canvasWidth: number,
  canvasHeight: number,
): TextBlock {
  const { bounds } = layoutBlock(measure, block, canvasWidth, canvasHeight);
  const anchor =
    align === "center" ? bounds.left + bounds.width / 2 : align === "right" ? bounds.right : bounds.left;
  return { ...block, align, x: anchor / canvasWidth };
}

export function centerHorizontally(
  block: TextBlock,
  measure: (text: string) => number,
  canvasWidth: number,
  canvasHeight: number,
): TextBlock {
  const { bounds } = layoutBlock(measure, block, canvasWidth, canvasHeight);
  const visualCenter = bounds.left + bounds.width / 2;
  return { ...block, x: block.x + (canvasWidth / 2 - visualCenter) / canvasWidth };
}

export function centerVertically(
  block: TextBlock,
  measure: (text: string) => number,
  canvasWidth: number,
  canvasHeight: number,
): TextBlock {
  const { bounds } = layoutBlock(measure, block, canvasWidth, canvasHeight);
  const visualCenter = bounds.top + bounds.height / 2;
  return { ...block, y: block.y + (canvasHeight / 2 - visualCenter) / canvasHeight };
}

export function nudgeBlock(
  block: TextBlock,
  dx: number,
  dy: number,
  canvasWidth: number,
  canvasHeight: number,
): TextBlock {
  return {
    ...block,
    x: clamp(block.x + dx / canvasWidth, -0.3, 1.3),
    y: clamp(block.y + dy / canvasHeight, -0.3, 1.3),
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
