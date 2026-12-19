import { openPaiziDb } from "./idb";
import type { CustomFont, FontChoice, Project, TextBlock } from "./types";

export const BUILTIN_FONTS: FontChoice[] = [
  { id: "lxgw-wenkai", family: "LXGW WenKai TC", label: "霞鶩文楷", tag: "手寫", kind: "builtin" },
  { id: "noto-serif", family: "Noto Serif HK", label: "思源明體", tag: "文青", kind: "builtin" },
  { id: "zen-maru", family: "Zen Maru Gothic", label: "丸圓體", tag: "可愛", kind: "builtin" },
  { id: "chiron-hei", family: "Chiron Hei HK", label: "昭源黑體", tag: "港式", kind: "builtin" },
  { id: "klee-one", family: "Klee One", label: "手札楷體", tag: "清秀", kind: "builtin" },
  { id: "shippori-mincho", family: "Shippori Mincho", label: "日系明朝", tag: "雜誌", kind: "builtin" },
  { id: "noto-sans", family: "Noto Sans HK", label: "思源黑體", tag: "現代", kind: "builtin" },
];

const STORE = "fonts";
const WEIGHTS = ["300", "400", "500", "700"];
const MAX_FONT_BYTES = 30 * 1024 * 1024;

type StoredFont = {
  id: string;
  family: string;
  label: string;
  data: ArrayBuffer;
};

const registered = new Map<string, FontFace[]>();

export function isBuiltinFont(id: string): boolean {
  return BUILTIN_FONTS.some((font) => font.id === id);
}

export function fontById(id: string, customFonts: CustomFont[]): FontChoice {
  return customFonts.find((font) => font.id === id) ?? BUILTIN_FONTS.find((font) => font.id === id) ?? BUILTIN_FONTS[0];
}

export function fontStack(id: string, customFonts: CustomFont[]): string {
  const font = fontById(id, customFonts);
  if (font.kind === "custom") return `"${font.family}", "Noto Sans HK", sans-serif`;
  return `"${font.family}", "Noto Sans HK", "Noto Sans CJK HK", sans-serif`;
}

export function labelFromFilename(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return base.slice(0, 32) || "自訂字型";
}

async function readStore(): Promise<StoredFont[]> {
  const db = await openPaiziDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as StoredFont[]);
    request.onerror = () => reject(request.error);
  });
}

async function writeStore(record: StoredFont): Promise<void> {
  const db = await openPaiziDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(record);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function deleteStore(id: string): Promise<void> {
  const db = await openPaiziDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function registerFontData(id: string, family: string, data: ArrayBuffer): Promise<void> {
  if (registered.has(id)) return;
  const faces: FontFace[] = [];
  for (const weight of WEIGHTS) {
    const face = new FontFace(family, data.slice(0), { weight, style: "normal" });
    await face.load();
    document.fonts.add(face);
    faces.push(face);
  }
  registered.set(id, faces);
}

export function unregisterFont(id: string): void {
  for (const face of registered.get(id) ?? []) document.fonts.delete(face);
  registered.delete(id);
}

export async function loadCustomFonts(): Promise<CustomFont[]> {
  const records = await readStore();
  const fonts: CustomFont[] = [];
  for (const record of records) {
    try {
      await registerFontData(record.id, record.family, record.data);
      fonts.push({ id: record.id, family: record.family, label: record.label, kind: "custom" });
    } catch {
      await deleteStore(record.id).catch(() => undefined);
    }
  }
  return fonts;
}

export async function installFontFile(file: File): Promise<CustomFont> {
  if (file.size > MAX_FONT_BYTES) throw new Error("檔案太大，請用 30MB 以內嘅字型。");
  const id = `custom-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const family = `PaiziCustom${id.slice(7)}`;
  const data = await file.arrayBuffer();
  try {
    await registerFontData(id, family, data);
  } catch {
    unregisterFont(id);
    throw new Error("呢個檔案讀唔到。試下 ttf、otf、woff 或 woff2。");
  }
  const font: CustomFont = { id, family, label: labelFromFilename(file.name), kind: "custom" };
  try {
    await writeStore({ id, family, label: font.label, data });
  } catch {
    unregisterFont(id);
    throw new Error("呢部瀏覽器記唔住個字型。");
  }
  return font;
}

export async function removeCustomFont(id: string): Promise<void> {
  unregisterFont(id);
  await deleteStore(id);
}

export async function ensureFonts(project: Project, customFonts: CustomFont[]): Promise<boolean> {
  const loads = project.blocks.map((block) => {
    const stack = fontStack(block.fontId, customFonts);
    const sample = block.text.replace(/\s/g, "") || "字Ay";
    return document.fonts.load(`${block.fontWeight} ${Math.round(block.fontSize)}px ${stack}`, sample);
  });
  try {
    await Promise.race([
      Promise.all([...loads, document.fonts.ready]),
      new Promise((_, reject) => {
        window.setTimeout(() => reject(new Error("timeout")), 8000);
      }),
    ]);
    return true;
  } catch {
    return false;
  }
}

export function applyFont(ctx: CanvasRenderingContext2D, block: TextBlock, customFonts: CustomFont[]): void {
  ctx.font = `${block.fontWeight} ${block.fontSize}px ${fontStack(block.fontId, customFonts)}`;
  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  try {
    spaced.letterSpacing = `${block.letterSpacing}px`;
  } catch {
    // Tracking is optional. The glyphs still draw without it.
  }
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = block.color;
}
