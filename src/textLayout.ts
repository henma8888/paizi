import type { Align, TextBlock } from "./types";

const NO_LINE_START = new Set("，。、！？：；」』）】》〉,…,.!?;:)]}".split(""));

export type LaidLine = {
  text: string;
  x: number;
  y: number;
  width: number;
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

function lineX(align: Align, anchor: number, lineWidth: number): number {
  if (align === "center") return anchor - lineWidth / 2;
  if (align === "right") return anchor - lineWidth;
  return anchor;
}

export function layoutBlock(
  measure: (text: string) => number,
  block: Pick<TextBlock, "text" | "x" | "y" | "width" | "fontSize" | "lineHeight" | "align">,
  canvasWidth: number,
  canvasHeight: number,
): LaidBlock {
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
    const { bounds } = layoutBlock(measureFor(block), block, canvasWidth, canvasHeight);
    if (
      pointX >= bounds.left - pad &&
      pointX <= bounds.right + pad &&
      pointY >= bounds.top - pad &&
      pointY <= bounds.bottom + pad
    ) {
      return block.id;
    }
  }
  return null;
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
