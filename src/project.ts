import { PRESETS, clampCanvasPx, presetForSize } from "./presets";
import type {
  BrushStroke,
  Project,
  SavedStyle,
  ShadowPreset,
  StickerStyleSnapshot,
  TextBlock,
  TextFrame,
  TextOutline,
  TextPlate,
  TextShadow,
} from "./types";

export function defaultPlate(): TextPlate {
  return { mode: "none", color: "#f6f1e7", padding: 24, radius: 18, opacity: 0.92 };
}

export function defaultFrame(): TextFrame {
  return { kind: "none", fill: "#fff066", stroke: "#1c1915", strokeWidth: 6, imageId: "", opacity: 0.85 };
}

export function defaultOutline(): TextOutline {
  return { width: 0, color: "#1c1915" };
}

export function defaultShadow(): TextShadow {
  return { preset: "none", color: "#1c1915", blur: 16, offsetX: 0, offsetY: 6, opacity: 0.45 };
}

const STORAGE_KEY = "paizi-sticker-v2";
const STYLES_KEY = "paizi-saved-styles-v1";

export function createId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
}

export function isDarkColor(hex: string): boolean {
  const value = hex.replace("#", "");
  if (value.length < 6) return false;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  if ([red, green, blue].some((channel) => Number.isNaN(channel))) return false;
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255 < 0.58;
}

export function createBlock(partial: Partial<TextBlock> = {}): TextBlock {
  return {
    id: partial.id ?? createId(),
    text: partial.text ?? "輸入文字",
    x: partial.x ?? 0.5,
    y: partial.y ?? 0.34,
    width: partial.width ?? 0.86,
    fontId: partial.fontId ?? "lxgw-wenkai",
    fontSize: partial.fontSize ?? 92,
    fontWeight: partial.fontWeight ?? 700,
    color: partial.color ?? "#1c1915",
    opacity: partial.opacity ?? 1,
    align: partial.align ?? "center",
    direction: partial.direction ?? "horizontal",
    lineHeight: partial.lineHeight ?? 1.35,
    letterSpacing: partial.letterSpacing ?? 4,
    rotation: partial.rotation ?? 0,
    plate: partial.plate ?? defaultPlate(),
    frame: partial.frame ?? defaultFrame(),
    outline: partial.outline ?? defaultOutline(),
    shadow: partial.shadow ?? defaultShadow(),
    strokes: partial.strokes ?? [],
  };
}

export function defaultProject(): Project {
  const square = PRESETS.find((item) => item.id === "square") ?? PRESETS[0];
  return {
    version: 1,
    presetId: square.id,
    width: square.width,
    height: square.height,
    background: { mode: "transparent", color: "#f6f1e7" },
    blocks: [
      createBlock({
        id: "sticker-main",
        text: "今日份快樂\n慢慢生活",
        x: 0.5,
        y: 0.34,
        width: 0.84,
        fontId: "lxgw-wenkai",
        fontSize: 112,
        fontWeight: 700,
        color: "#1c1915",
        align: "center",
        direction: "horizontal",
        lineHeight: 1.38,
        letterSpacing: 6,
        frame: { kind: "highlighter", fill: "#fff066", stroke: "#1c1915", strokeWidth: 0, imageId: "", opacity: 0.85 },
      }),
    ],
  };
}

export function blankProject(): Project {
  const square = PRESETS.find((item) => item.id === "square") ?? PRESETS[0];
  return {
    version: 1,
    presetId: square.id,
    width: square.width,
    height: square.height,
    background: { mode: "transparent", color: "#f6f1e7" },
    blocks: [
      createBlock({
        id: "sticker-main",
        text: "輸入限動文字",
        x: 0.5,
        y: 0.42,
        fontId: "lxgw-wenkai",
        fontSize: 108,
        fontWeight: 700,
        color: "#1c1915",
      }),
    ],
  };
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function sanitizePlate(value: Partial<TextPlate> | undefined): TextPlate {
  const fallback = defaultPlate();
  if (!value) return fallback;
  const mode = value.mode === "solid" || value.mode === "lines" ? value.mode : "none";
  return {
    mode,
    color: typeof value.color === "string" ? value.color : fallback.color,
    padding: Math.min(400, Math.max(0, numberOr(value.padding, fallback.padding))),
    radius: Math.min(200, Math.max(0, numberOr(value.radius, fallback.radius ?? 18))),
    opacity: Math.min(1, Math.max(0.1, numberOr(value.opacity, fallback.opacity ?? 0.92))),
  };
}

function sanitizeFrame(value: Partial<TextFrame> | undefined): TextFrame {
  const fallback = defaultFrame();
  const kinds = new Set([
    "none",
    "highlighter",
    "brush",
    "watercolor",
    "tape",
    "rect",
    "square",
    "round",
    "ellipse",
    "circle",
    "cloud",
    "image",
  ]);
  if (!value) return fallback;
  return {
    kind: typeof value.kind === "string" && kinds.has(value.kind) ? (value.kind as TextFrame["kind"]) : "none",
    fill: typeof value.fill === "string" ? value.fill : fallback.fill,
    stroke: typeof value.stroke === "string" ? value.stroke : fallback.stroke,
    strokeWidth: Math.min(200, Math.max(0, numberOr(value.strokeWidth, fallback.strokeWidth))),
    imageId: typeof value.imageId === "string" ? value.imageId : "",
    opacity: Math.min(1, Math.max(0.1, numberOr(value.opacity, fallback.opacity ?? 0.85))),
  };
}

function sanitizeOutline(value: Partial<TextOutline> | undefined): TextOutline {
  const fallback = defaultOutline();
  if (!value) return fallback;
  return {
    width: Math.min(200, Math.max(0, numberOr(value.width, 0))),
    color: typeof value.color === "string" ? value.color : fallback.color,
  };
}

function sanitizeShadow(value: Partial<TextShadow> | undefined): TextShadow {
  const fallback = defaultShadow();
  if (!value) return fallback;
  const presets = new Set<ShadowPreset>(["none", "soft", "hard", "glow"]);
  const preset = typeof value.preset === "string" && presets.has(value.preset as ShadowPreset)
    ? (value.preset as ShadowPreset)
    : "none";
  return {
    preset,
    color: typeof value.color === "string" ? value.color : fallback.color,
    blur: Math.min(120, Math.max(0, numberOr(value.blur, fallback.blur))),
    offsetX: Math.min(100, Math.max(-100, numberOr(value.offsetX, fallback.offsetX))),
    offsetY: Math.min(100, Math.max(-100, numberOr(value.offsetY, fallback.offsetY))),
    opacity: Math.min(1, Math.max(0, numberOr(value.opacity, fallback.opacity))),
  };
}

function sanitizeStrokes(value: unknown): BrushStroke[] {
  if (!Array.isArray(value)) return [];
  const tools = new Set(["highlighter", "calligraphy", "watercolor"]);
  const out: BrushStroke[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<BrushStroke>;
    if (typeof item.id !== "string" || !Array.isArray(item.points)) continue;
    const points = item.points
      .filter((pt): pt is { x: number; y: number } => Boolean(pt && typeof pt.x === "number" && typeof pt.y === "number"))
      .slice(0, 600);
    if (points.length === 0) continue;
    out.push({
      id: item.id,
      tool: typeof item.tool === "string" && tools.has(item.tool) ? (item.tool as BrushStroke["tool"]) : "highlighter",
      color: typeof item.color === "string" ? item.color : "#fff066",
      size: Math.min(240, Math.max(8, numberOr(item.size, 48))),
      opacity: Math.min(1, Math.max(0.1, numberOr(item.opacity, 0.85))),
      points,
    });
  }
  return out.slice(-40);
}

function sanitizeBlock(value: unknown): TextBlock | null {
  if (!value || typeof value !== "object") return null;
  const block = value as Partial<TextBlock>;
  if (typeof block.id !== "string" || typeof block.text !== "string") return null;
  const align = block.align === "left" || block.align === "right" || block.align === "center" ? block.align : "center";
  const direction = block.direction === "vertical" ? "vertical" : "horizontal";
  return {
    id: block.id,
    text: block.text.slice(0, 800),
    x: numberOr(block.x, 0.5),
    y: numberOr(block.y, 0.36),
    width: Math.min(4, Math.max(0.05, numberOr(block.width, 0.84))),
    fontId: typeof block.fontId === "string" ? block.fontId : "lxgw-wenkai",
    fontSize: Math.min(2400, Math.max(8, numberOr(block.fontSize, 96))),
    fontWeight: numberOr(block.fontWeight, 500),
    color: typeof block.color === "string" ? block.color : "#1c1915",
    opacity: Math.min(1, Math.max(0.1, numberOr(block.opacity, 1))),
    align,
    direction,
    lineHeight: Math.min(2.4, Math.max(0.8, numberOr(block.lineHeight, 1.35))),
    letterSpacing: Math.min(400, Math.max(-40, numberOr(block.letterSpacing, 0))),
    rotation: numberOr(block.rotation, 0),
    plate: sanitizePlate(block.plate),
    frame: sanitizeFrame(block.frame),
    outline: sanitizeOutline(block.outline),
    shadow: sanitizeShadow(block.shadow),
    strokes: sanitizeStrokes(block.strokes),
  };
}

export function sanitizeProject(value: unknown): Project | null {
  if (!value || typeof value !== "object") return null;
  const project = value as Partial<Project>;
  if (project.version !== 1 || !Array.isArray(project.blocks)) return null;
  const blocks = project.blocks.map(sanitizeBlock).filter((block): block is TextBlock => block !== null);
  const width = clampCanvasPx(numberOr(project.width, PRESETS[0].width));
  const height = clampCanvasPx(numberOr(project.height, PRESETS[0].height));
  const matched = presetForSize(width, height);
  const background = project.background;
  const mode = background?.mode === "transparent" ? "transparent" : "solid";
  const color = typeof background?.color === "string" ? background.color : "#f6f1e7";
  return {
    version: 1,
    presetId: matched?.id ?? "custom",
    width,
    height,
    background: { mode, color },
    blocks,
  };
}

export function resizeProject(project: Project, width: number, height: number): Project {
  const nextWidth = clampCanvasPx(width);
  const nextHeight = clampCanvasPx(height);
  const scale = Math.sqrt((nextWidth * nextHeight) / (project.width * project.height)) || 1;
  return {
    ...project,
    presetId: presetForSize(nextWidth, nextHeight)?.id ?? "custom",
    width: nextWidth,
    height: nextHeight,
    blocks: project.blocks.map((block) => ({
      ...block,
      fontSize: Math.min(2400, Math.max(8, block.fontSize * scale)),
      letterSpacing: block.letterSpacing * scale,
      plate: {
        ...block.plate,
        padding: block.plate.padding * scale,
        radius: (block.plate.radius ?? 18) * scale,
      },
      frame: { ...block.frame, strokeWidth: block.frame.strokeWidth * scale },
      outline: { ...block.outline, width: block.outline.width * scale },
    })),
  };
}

export function loadProject(): Project {
  if (typeof localStorage === "undefined") return defaultProject();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProject();
    const parsed = sanitizeProject(JSON.parse(raw));
    if (!parsed || parsed.blocks.length === 0) return defaultProject();
    return {
      ...parsed,
      background: { ...parsed.background, mode: "transparent" },
      blocks: [parsed.blocks[0]],
    };
  } catch {
    return defaultProject();
  }
}

export function saveProject(project: Project): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  } catch {
    // Ignore private-mode storage errors.
  }
}

export function extractStyleSnapshot(block: TextBlock): StickerStyleSnapshot {
  return {
    fontId: block.fontId,
    fontWeight: block.fontWeight,
    color: block.color,
    opacity: block.opacity ?? 1,
    align: block.align,
    direction: block.direction ?? "horizontal",
    lineHeight: block.lineHeight,
    letterSpacing: block.letterSpacing,
    plate: { ...block.plate },
    frame: { ...block.frame },
    outline: { ...block.outline },
    shadow: { ...(block.shadow ?? defaultShadow()) },
  };
}

export function applyStyleSnapshot(block: TextBlock, style: StickerStyleSnapshot): TextBlock {
  return {
    ...block,
    fontId: style.fontId,
    fontWeight: style.fontWeight,
    color: style.color,
    opacity: style.opacity,
    align: style.align,
    direction: style.direction,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing,
    plate: { ...style.plate },
    frame: { ...style.frame },
    outline: { ...style.outline },
    shadow: { ...style.shadow },
  };
}

export function loadSavedStyles(): SavedStyle[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STYLES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedStyle =>
        Boolean(item && typeof item === "object" && typeof item.id === "string" && typeof item.label === "string" && item.style),
    );
  } catch {
    return [];
  }
}

export function saveSavedStyles(styles: SavedStyle[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STYLES_KEY, JSON.stringify(styles.slice(0, 24)));
  } catch {
    // Ignore storage quota errors.
  }
}

export function textColorForBackground(mode: Project["background"]["mode"], color: string): string {
  if (mode === "transparent") return "#1c1915";
  return isDarkColor(color) ? "#f6f1e7" : "#1c1915";
}
