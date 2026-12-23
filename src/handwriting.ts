import { posterBlob } from "./drawPoster";

export type HandwritingColorMode = "original" | "tint";

export type HandwritingCrop = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

export type HandwritingSettings = {
  /** 0..100: higher removes more paper/shadow, lower keeps fainter pencil strokes. */
  threshold: number;
  /** 0..100: higher makes strokes crisper and fuller, lower keeps softer edges. */
  boldness: number;
  /** Normalize local paper brightness to remove uneven shadows across the page. */
  removeShadow: boolean;
  colorMode: HandwritingColorMode;
  tintColor: string;
  /** Add a subtle drop shadow so light handwriting stays readable on bright photos. */
  shadow: boolean;
  rotation: 0 | 90 | 180 | 270;
  crop: HandwritingCrop;
};

export type TightBounds = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export function defaultHandwritingSettings(): HandwritingSettings {
  return {
    threshold: 38,
    boldness: 55,
    removeShadow: true,
    colorMode: "original",
    tintColor: "#ffffff",
    shadow: false,
    rotation: 0,
    crop: { top: 0, bottom: 0, left: 0, right: 0 },
  };
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function parseHexRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length === 3) {
    const r = Number.parseInt(cleaned[0] + cleaned[0], 16);
    const g = Number.parseInt(cleaned[1] + cleaned[1], 16);
    const b = Number.parseInt(cleaned[2] + cleaned[2], 16);
    if (![r, g, b].some(Number.isNaN)) return [r, g, b];
  }
  if (cleaned.length >= 6) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    if (![r, g, b].some(Number.isNaN)) return [r, g, b];
  }
  return [28, 25, 21];
}

function percentileFromHist(hist: Uint32Array, total: number, quantile: number): number {
  if (total <= 0) return 245;
  const target = total * quantile;
  let acc = 0;
  for (let bin = 0; bin < 32; bin += 1) {
    acc += hist[bin];
    if (acc >= target) return Math.min(255, bin * 8 + 4);
  }
  return 255;
}

/**
 * Estimates local paper brightness on a coarse grid using 88th-percentile luminance per tile,
 * then smooths once so shadows across white paper are cleanly normalized.
 */
export function estimatePaperGrid(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): { grid: Float32Array; cols: number; rows: number } {
  const cols = Math.max(2, Math.min(18, Math.round(width / 56) || 2));
  const rows = Math.max(2, Math.min(18, Math.round(height / 56) || 2));
  const globalHist = new Uint32Array(32);
  let globalCount = 0;

  const cellHists = new Uint32Array(cols * rows * 32);
  const cellCounts = new Uint32Array(cols * rows);
  const step = width * height > 250_000 ? 2 : 1;

  for (let y = 0; y < height; y += step) {
    const gy = Math.min(rows - 1, Math.floor((y * rows) / height));
    const rowOffset = y * width;
    for (let x = 0; x < width; x += step) {
      const idx = (rowOffset + x) * 4;
      const a = data[idx + 3];
      if (a < 16) continue;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const bin = Math.min(31, lum >> 3);
      globalHist[bin] += 1;
      globalCount += 1;
      const gx = Math.min(cols - 1, Math.floor((x * cols) / width));
      const cell = gy * cols + gx;
      cellHists[cell * 32 + bin] += 1;
      cellCounts[cell] += 1;
    }
  }

  const globalPaper = Math.max(85, percentileFromHist(globalHist, globalCount, 0.9));
  const floorPaper = Math.max(70, globalPaper * 0.45);
  const raw = new Float32Array(cols * rows);

  for (let cell = 0; cell < cols * rows; cell += 1) {
    const count = cellCounts[cell];
    if (count === 0) {
      raw[cell] = globalPaper;
      continue;
    }
    const slice = cellHists.subarray(cell * 32, (cell + 1) * 32);
    const p88 = percentileFromHist(slice, count, 0.88);
    raw[cell] = Math.max(floorPaper, p88);
  }

  // Smooth 3x3 once to prevent tile seams across gradients.
  const grid = new Float32Array(cols * rows);
  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      let sum = 0;
      let weight = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = gy + dy;
        if (ny < 0 || ny >= rows) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = gx + dx;
          if (nx < 0 || nx >= cols) continue;
          const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
          sum += raw[ny * cols + nx] * w;
          weight += w;
        }
      }
      grid[gy * cols + gx] = sum / (weight || 1);
    }
  }

  return { grid, cols, rows };
}

function samplePaperGrid(
  grid: Float32Array,
  cols: number,
  rows: number,
  x: number,
  y: number,
  width: number,
  height: number,
): number {
  const fx = ((x + 0.5) / width) * cols - 0.5;
  const fy = ((y + 0.5) / height) * rows - 0.5;
  const x0 = Math.max(0, Math.min(cols - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(rows - 1, Math.floor(fy)));
  const x1 = Math.min(cols - 1, x0 + 1);
  const y1 = Math.min(rows - 1, y0 + 1);
  const tx = clamp01(fx - x0);
  const ty = clamp01(fy - y0);

  const top = grid[y0 * cols + x0] * (1 - tx) + grid[y0 * cols + x1] * tx;
  const bottom = grid[y1 * cols + x0] * (1 - tx) + grid[y1 * cols + x1] * tx;
  return top * (1 - ty) + bottom * ty;
}

/**
 * Pure RGBA pixel cutout: removes paper background, keeps anti-aliased ink strokes,
 * optionally de-fringes original ink color or recolors strokes uniformly.
 */
export function cutoutHandwritingPixels(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  settings: Pick<HandwritingSettings, "threshold" | "boldness" | "removeShadow" | "colorMode" | "tintColor">,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  if (width <= 0 || height <= 0) return out;

  const threshold = Math.min(100, Math.max(0, settings.threshold));
  const boldness = Math.min(100, Math.max(0, settings.boldness));
  const useLocal = settings.removeShadow;
  const paper = useLocal ? estimatePaperGrid(src, width, height) : null;

  const cutoff = useLocal ? 0.05 + (threshold / 100) * 0.55 : 0.08 + (threshold / 100) * 0.72;
  const ramp = Math.max(0.04, 0.28 - (boldness / 100) * 0.23);
  const [tintR, tintG, tintB] = parseHexRgb(settings.tintColor);
  const isTint = settings.colorMode === "tint";

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * width;
    for (let x = 0; x < width; x += 1) {
      const i = (rowStart + x) * 4;
      const srcA = src[i + 3];
      if (srcA === 0) continue;

      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const paperLum = paper ? samplePaperGrid(paper.grid, paper.cols, paper.rows, x, y, width, height) : 255;

      const darkness = clamp01(1 - lum / Math.max(1, paperLum));
      const rawAlpha = clamp01((darkness - cutoff) / ramp);
      // Slight smoothstep for cleaner stroke edges
      const smoothAlpha = rawAlpha * rawAlpha * (3 - 2 * rawAlpha);
      const outA = Math.round(smoothAlpha * (srcA / 255) * 255);

      if (outA < 10) {
        out[i + 3] = 0;
        continue;
      }

      if (isTint) {
        out[i] = tintR;
        out[i + 1] = tintG;
        out[i + 2] = tintB;
        out[i + 3] = outA;
      } else {
        // De-fringe pale paper halo along anti-aliased stroke edges while keeping original ink hue
        const aNorm = Math.max(0.35, outA / 255);
        const bgTerm = paperLum * (1 - aNorm);
        out[i] = Math.max(0, Math.min(255, Math.round((r - bgTerm) / aNorm)));
        out[i + 1] = Math.max(0, Math.min(255, Math.round((g - bgTerm) / aNorm)));
        out[i + 2] = Math.max(0, Math.min(255, Math.round((b - bgTerm) / aNorm)));
        out[i + 3] = outA;
      }
    }
  }

  return out;
}

/** Finds the tightest bounding box of visible ink pixels in an RGBA buffer. */
export function computeTightCropBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 16,
): TightBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * width;
    for (let x = 0; x < width; x += 1) {
      if (rgba[(rowStart + x) * 4 + 3] >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return {
    left: minX,
    top: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|heic|heif|gif)$/i.test(file.name)) {
    return Promise.reject(new Error("請揀一張相片檔（JPG / PNG / WebP）。"));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error("呢張相讀唔到，試下另一張。"));
        return;
      }
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("讀唔到呢張相片。如果係特殊格式，可以截圖再上載。"));
    };
    img.src = url;
  });
}

/**
 * Draws the user's photo with rotation and edge cropping onto an offscreen canvas
 * capped at `maxDimension` px for fast processing.
 */
export function prepareHandwritingSource(
  image: HTMLImageElement,
  maxDimension: number,
  rotation: 0 | 90 | 180 | 270,
  crop: HandwritingCrop,
): HTMLCanvasElement {
  const natW = image.naturalWidth || image.width || 1;
  const natH = image.naturalHeight || image.height || 1;
  const swapped = rotation === 90 || rotation === 270;
  const rotW = swapped ? natH : natW;
  const rotH = swapped ? natW : natH;

  // Step 1: Rotate at scaled resolution
  const fullScale = Math.min(1, maxDimension / Math.max(rotW, rotH));
  const scaledW = Math.max(1, Math.round(rotW * fullScale));
  const scaledH = Math.max(1, Math.round(rotH * fullScale));

  const rotated = document.createElement("canvas");
  rotated.width = scaledW;
  rotated.height = scaledH;
  const rctx = rotated.getContext("2d");
  if (rctx) {
    rctx.translate(scaledW / 2, scaledH / 2);
    rctx.rotate((rotation * Math.PI) / 180);
    const drawW = swapped ? scaledH : scaledW;
    const drawH = swapped ? scaledW : scaledH;
    rctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
  }

  // Step 2: Apply user edge crop (clamped so at least 10% remains)
  const leftPct = Math.min(45, Math.max(0, crop.left)) / 100;
  const rightPct = Math.min(45, Math.max(0, crop.right)) / 100;
  const topPct = Math.min(45, Math.max(0, crop.top)) / 100;
  const bottomPct = Math.min(45, Math.max(0, crop.bottom)) / 100;

  const sx = Math.floor(scaledW * leftPct);
  const sy = Math.floor(scaledH * topPct);
  const sw = Math.max(1, Math.floor(scaledW * Math.max(0.1, 1 - leftPct - rightPct)));
  const sh = Math.max(1, Math.floor(scaledH * Math.max(0.1, 1 - topPct - bottomPct)));

  if (sx === 0 && sy === 0 && sw === scaledW && sh === scaledH) {
    return rotated;
  }

  const cropped = document.createElement("canvas");
  cropped.width = sw;
  cropped.height = sh;
  const cctx = cropped.getContext("2d");
  if (cctx) {
    cctx.drawImage(rotated, sx, sy, sw, sh, 0, 0, sw, sh);
  }
  return cropped;
}

/**
 * Renders the cutout onto `target` canvas.
 * When `tightCrop` is true (for export/copy), trims transparent margins tightly around the handwriting.
 */
export function renderHandwritingCanvas(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  settings: HandwritingSettings,
  options?: { tightCrop?: boolean },
): boolean {
  const sctx = source.getContext("2d", { willReadFrequently: true });
  if (!sctx) return false;
  const { width, height } = source;
  const srcData = sctx.getImageData(0, 0, width, height);
  const cutout = cutoutHandwritingPixels(srcData.data, width, height, settings);
  const tight = computeTightCropBounds(cutout, width, height, 14);

  const stageCanvas = document.createElement("canvas");
  stageCanvas.width = width;
  stageCanvas.height = height;
  const stageCtx = stageCanvas.getContext("2d");
  if (!stageCtx) return false;
  const outImage = stageCtx.createImageData(width, height);
outImage.data.set(cutout);
stageCtx.putImageData(outImage, 0, 0);

  if (!options?.tightCrop) {
    target.width = width;
    target.height = height;
    const tctx = target.getContext("2d", { alpha: true });
    if (!tctx) return false;
    tctx.clearRect(0, 0, width, height);
    if (settings.shadow) {
      tctx.save();
      tctx.shadowColor = "rgba(20, 18, 15, 0.42)";
      tctx.shadowBlur = Math.max(6, Math.round(Math.max(width, height) * 0.015));
      tctx.shadowOffsetX = 0;
      tctx.shadowOffsetY = Math.max(2, Math.round(Math.max(width, height) * 0.005));
      tctx.drawImage(stageCanvas, 0, 0);
      tctx.restore();
    } else {
      tctx.drawImage(stageCanvas, 0, 0);
    }
    return Boolean(tight);
  }

  if (!tight) {
    return false;
  }

  const shadowPad = settings.shadow ? Math.max(18, Math.round(Math.max(tight.width, tight.height) * 0.035)) : 0;
  const pad = 16 + shadowPad;
  target.width = tight.width + pad * 2;
  target.height = tight.height + pad * 2;
  const tctx = target.getContext("2d", { alpha: true });
  if (!tctx) return false;
  tctx.clearRect(0, 0, target.width, target.height);
  if (settings.shadow) {
    tctx.save();
    tctx.shadowColor = "rgba(20, 18, 15, 0.42)";
    tctx.shadowBlur = Math.max(8, Math.round(Math.max(tight.width, tight.height) * 0.02));
    tctx.shadowOffsetX = 0;
    tctx.shadowOffsetY = Math.max(3, Math.round(Math.max(tight.width, tight.height) * 0.006));
    tctx.drawImage(stageCanvas, tight.left, tight.top, tight.width, tight.height, pad, pad, tight.width, tight.height);
    tctx.restore();
  } else {
    tctx.drawImage(stageCanvas, tight.left, tight.top, tight.width, tight.height, pad, pad, tight.width, tight.height);
  }
  return true;
}

export async function renderHandwritingBlob(
  image: HTMLImageElement,
  settings: HandwritingSettings,
): Promise<Blob> {
  const source = prepareHandwritingSource(image, 1600, settings.rotation, settings.crop);
  const outCanvas = document.createElement("canvas");
  const hasInk = renderHandwritingCanvas(source, outCanvas, settings, { tightCrop: true });
  if (!hasInk) {
    throw new Error("去底太重，見唔到字！試下將「去底深淺」向左拉低少少。");
  }
  return posterBlob(outCanvas);
}
