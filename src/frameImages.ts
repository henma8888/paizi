import { openPaiziDb } from "./idb";

const STORE = "frames";
const MAX_BYTES = 8 * 1024 * 1024;

export type UserFrame = {
  id: string;
  label: string;
  image: HTMLImageElement;
};

type StoredFrame = {
  id: string;
  label: string;
  mime: string;
  data: ArrayBuffer;
};

function labelFromFilename(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return base.slice(0, 24) || "自訂外框";
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image"));
    };
    image.src = url;
  });
}

async function readAll(): Promise<StoredFrame[]> {
  const db = await openPaiziDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as StoredFrame[]);
    request.onerror = () => reject(request.error);
  });
}

async function put(record: StoredFrame): Promise<void> {
  const db = await openPaiziDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(record);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function remove(id: string): Promise<void> {
  const db = await openPaiziDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function loadUserFrames(): Promise<UserFrame[]> {
  let records: StoredFrame[] = [];
  try {
    records = await readAll();
  } catch {
    return [];
  }
  const frames: UserFrame[] = [];
  for (const record of records) {
    try {
      const image = await loadImage(new Blob([record.data], { type: record.mime || "image/png" }));
      frames.push({ id: record.id, label: record.label, image });
    } catch {
      await remove(record.id).catch(() => undefined);
    }
  }
  return frames;
}

export async function installFrameFile(file: File): Promise<UserFrame> {
  const allowed = ["image/png", "image/webp", "image/svg+xml"];
  const name = file.name.toLowerCase();
  const extensionOk = name.endsWith(".png") || name.endsWith(".webp") || name.endsWith(".svg");
  if (!allowed.includes(file.type) && !extensionOk) {
    throw new Error("請用透明 png、webp 或 svg。");
  }
  if (file.size > MAX_BYTES) throw new Error("圖太大，請用 8MB 以內。");
  const id = `frame-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const data = await file.arrayBuffer();
  const mime = file.type || (name.endsWith(".svg") ? "image/svg+xml" : name.endsWith(".webp") ? "image/webp" : "image/png");
  let image: HTMLImageElement;
  try {
    image = await loadImage(new Blob([data], { type: mime }));
  } catch {
    throw new Error("呢張圖讀唔到。");
  }
  const frame: UserFrame = { id, label: labelFromFilename(file.name), image };
  await put({ id, label: frame.label, mime, data });
  return frame;
}

export async function removeUserFrame(id: string): Promise<void> {
  await remove(id);
}
