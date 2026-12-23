import { useEffect, useState } from "react";
import { FrameControls, PaletteSwatches } from "./components/FrameControls";
import { HandwritingStudio } from "./components/HandwritingStudio";
import { PosterCanvas } from "./components/PosterCanvas";
import { measurerFor } from "./drawPoster";
import { copyLineImage, downloadSticker, renderLineBlob, saveBlob } from "./exportPng";
import {
  defaultHandwritingSettings,
  loadImageFromFile,
  renderHandwritingBlob,
  type HandwritingSettings,
} from "./handwriting";
import {
  BUILTIN_FONTS,
  fontStack,
  installFontFile,
  isBuiltinFont,
  loadCustomFonts,
  removeCustomFont,
} from "./fonts";
import {
  applyStyleSnapshot,
  blankProject,
  createId,
  extractStyleSnapshot,
  loadProject,
  loadSavedStyles,
  saveProject,
  saveSavedStyles,
} from "./project";
import { BUILTIN_STYLE_PRESETS, WEIGHTS } from "./presets";
import { centerHorizontally, centerVertically, realign } from "./textLayout";
import type { Align, BrushTool, CustomFont, PreviewBackdrop, Project, SavedStyle, TextBlock } from "./types";

type AppMode = "text" | "handwriting";
type ToolTab = "font" | "color" | "brush" | "outline" | "templates";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function BrandIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className="brand-svg">
      <rect width="64" height="64" rx="16" fill="#1C4D3E" />
      <rect x="4" y="4" width="56" height="56" rx="12" stroke="#F6F1E7" strokeOpacity="0.16" strokeWidth="1.5" />
      <path d="M11.5 47.2C20.5 41.8 35.5 39.8 52.5 43.4C47.5 49.8 32.5 53 14 51C11.6 50.7 10.2 48 11.5 47.2Z" fill="#D96846" />
      <g transform="rotate(45 36 28)">
        <rect x="30.5" y="9" width="11" height="27" rx="3" fill="#FFFDF8" />
        <path d="M30.5 12C30.5 10.3431 31.8431 9 33.5 9H38.5C40.1569 9 41.5 10.3431 41.5 12V16.5H30.5V12Z" fill="#E6D2AD" />
        <path d="M30.5 35H41.5L36 47.5L30.5 35Z" fill="#F2E6D0" />
        <path d="M34.2 43.4L37.8 43.4L36 47.5L34.2 43.4Z" fill="#1C1915" />
      </g>
    </svg>
  );
}

const TOOL_TABS: Array<[ToolTab, string]> = [
  ["font", "字體"],
  ["color", "顏色"],
  ["brush", "筆刷底色"],
  ["outline", "外框陰影"],
  ["templates", "範本"],
];

export function App() {
  const [project, setProject] = useState<Project>(() => loadProject());
  const [customFonts, setCustomFonts] = useState<CustomFont[]>([]);
  const [savedStyles, setSavedStyles] = useState<SavedStyle[]>(() => loadSavedStyles());
  const [appMode, setAppMode] = useState<AppMode>("text");
  const [tab, setTab] = useState<ToolTab>("font");
  const [backdrop, setBackdrop] = useState<PreviewBackdrop>("transparent");
  const [hwImage, setHwImage] = useState<HTMLImageElement | null>(null);
  const [hwSettings, setHwSettings] = useState<HandwritingSettings>(() => defaultHandwritingSettings());
  const [drawMode, setDrawMode] = useState(false);
  const [brushTool, setBrushTool] = useState<BrushTool>("highlighter");
  const [brushColor, setBrushColor] = useState("#fff066");
  const [brushSize, setBrushSize] = useState(64);
  const [brushOpacity, setBrushOpacity] = useState(0.85);
  const [message, setMessage] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [styleName, setStyleName] = useState("");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const activeBlock = project.blocks[0];
  const fonts = [...BUILTIN_FONTS, ...customFonts];
  const hasTextContent = Boolean(activeBlock && (activeBlock.text.length > 0 || (activeBlock.strokes?.length ?? 0) > 0));
  const hasContent = appMode === "handwriting" ? Boolean(hwImage) : hasTextContent;

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
    }
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setMessage("已安裝為應用程式！");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    const resetScroll = () => {
      if (window.scrollX !== 0 || window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
      if (document.documentElement.scrollTop !== 0) {
        document.documentElement.scrollTop = 0;
      }
      if (document.body.scrollTop !== 0) {
        document.body.scrollTop = 0;
      }
    };

    const isTyping = () => {
      const el = document.activeElement;
      return (
        el instanceof HTMLElement &&
        (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable)
      );
    };

    const timers: number[] = [];
    const scheduleReset = () => {
      resetScroll();
      timers.push(window.setTimeout(() => { if (!isTyping()) resetScroll(); }, 60));
      timers.push(window.setTimeout(() => { if (!isTyping()) resetScroll(); }, 220));
      timers.push(window.setTimeout(() => { if (!isTyping()) resetScroll(); }, 450));
    };

    const onScroll = () => {
      if (!isTyping()) resetScroll();
    };

    const vv = window.visualViewport;
    const onViewportChange = () => {
      if (!vv) return;
      const keyboardClosed = vv.height >= window.innerHeight - 100;
      if (keyboardClosed || !isTyping()) {
        resetScroll();
      }
    };

    window.addEventListener("focusout", scheduleReset);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("orientationchange", scheduleReset);
    vv?.addEventListener("resize", onViewportChange);
    vv?.addEventListener("scroll", onViewportChange);

    return () => {
      for (const id of timers) window.clearTimeout(id);
      window.removeEventListener("focusout", scheduleReset);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("orientationchange", scheduleReset);
      vv?.removeEventListener("resize", onViewportChange);
      vv?.removeEventListener("scroll", onViewportChange);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => saveProject(project), 180);
    return () => window.clearTimeout(timer);
  }, [project]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    let cancelled = false;
    void loadCustomFonts()
      .then((fontsLoaded) => {
        if (cancelled) return;
        setCustomFonts(fontsLoaded);
        setProject((current) => ({
          ...current,
          blocks: current.blocks.map((block) =>
            isBuiltinFont(block.fontId) || fontsLoaded.some((font) => font.id === block.fontId)
              ? block
              : { ...block, fontId: "lxgw-wenkai" },
          ),
        }));
      })
      .catch(() => {
        if (!cancelled) setMessage("讀唔到之前安裝嘅自訂字型。");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function updateBlock(patch: Partial<TextBlock>) {
    if (!activeBlock) return;
    setProject((current) => ({
      ...current,
      blocks: current.blocks.map((block, index) => (index === 0 ? { ...block, ...patch } : block)),
    }));
  }

  function commitBlock(id: string, nextBlock: TextBlock) {
    setProject((current) => ({
      ...current,
      blocks: current.blocks.map((block) => (block.id === id ? nextBlock : block)),
    }));
  }

  function transformBlock(apply: (block: TextBlock, current: Project) => TextBlock) {
    setProject((current) => {
      const first = current.blocks[0];
      if (!first) return current;
      return { ...current, blocks: [apply(first, current), ...current.blocks.slice(1)] };
    });
  }

  function setAlign(align: Align) {
    transformBlock((block, current) => realign(block, align, measurerFor(block, customFonts), current.width, current.height));
  }

  function recenter() {
    transformBlock((block, current) => {
      const m = measurerFor(block, customFonts);
      const h = centerHorizontally(block, m, current.width, current.height);
      return centerVertically({ ...h, rotation: 0 }, m, current.width, current.height);
    });
  }

  async function onUploadFont(files: FileList | null) {
    if (!files?.length) return;
    setMessage(null);
    const installed: string[] = [];
    for (const file of files) {
      try {
        const font = await installFontFile(file);
        setCustomFonts((current) => [...current.filter((item) => item.id !== font.id), font]);
        updateBlock({ fontId: font.id });
        installed.push(font.label);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "字型安裝失敗。");
      }
    }
    if (installed.length > 0) {
      setMessage(`已安裝 ${installed.join("、")}，留喺呢部機下次開都有。`);
    }
  }

  async function onDeleteFont(id: string) {
    await removeCustomFont(id);
    setCustomFonts((current) => current.filter((font) => font.id !== id));
    if (activeBlock?.fontId === id) updateBlock({ fontId: "lxgw-wenkai" });
  }

  async function onInstallApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setInstallPrompt(null);
  }

  async function onPickHandwritingFile(file: File) {
    setMessage(null);
    try {
      const loaded = await loadImageFromFile(file);
      setHwImage(loaded);
      setHwSettings(defaultHandwritingSettings());
      setMessage("已載入手寫相片！可以用下面滑桿微調深淺。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "讀唔到呢張相片。");
    }
  }

  function updateHwSettings(patch: Partial<HandwritingSettings>) {
    setHwSettings((current) => ({ ...current, ...patch }));
  }

  async function onCopySticker() {
    if (!hasContent) return;
    setCopying(true);
    setMessage(null);
    try {
      const blobPromise =
        appMode === "handwriting"
          ? hwImage
            ? renderHandwritingBlob(hwImage, hwSettings)
            : Promise.reject(new Error("請先影相或揀手寫相片。"))
          : activeBlock
            ? renderLineBlob(activeBlock, project, customFonts)
            : Promise.reject(new Error("請先輸入文字。"));
      const result = await copyLineImage(blobPromise);
      setMessage(
        result === "copied"
          ? "已複製去背貼紙！直接切換去 IG Story 貼上。"
          : result === "shared"
            ? "請喺分享選單揀「複製」或儲存相片。"
            : "此瀏覽器未支援圖片剪貼簿，已直接下載透明 PNG。",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "複製失敗，可試用旁邊「下載」。");
    } finally {
      setCopying(false);
    }
  }

  async function onDownloadPng() {
    if (!hasContent) return;
    setDownloading(true);
    setMessage(null);
    try {
      if (appMode === "handwriting") {
        if (!hwImage) return;
        const blob = await renderHandwritingBlob(hwImage, hwSettings);
        const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
        saveBlob(blob, `手寫去背-${stamp}.png`);
      } else {
        if (!activeBlock) return;
        await downloadSticker(activeBlock, project, customFonts);
      }
      setMessage("已下載去背透明 PNG。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "下載失敗，請再試一次。");
    } finally {
      setDownloading(false);
    }
  }

  function onReset() {
    const fresh = blankProject();
    setProject(fresh);
    setDrawMode(false);
    setMessage("已重設貼紙。");
  }

  function onApplyTemplate(preset: SavedStyle) {
    if (!activeBlock) return;
    const next = applyStyleSnapshot(activeBlock, preset.style);
    const m = measurerFor(next, customFonts);
    const centered = centerVertically(centerHorizontally(next, m, project.width, project.height), m, project.width, project.height);
    commitBlock(activeBlock.id, centered);
    setMessage(`已套用「${preset.label}」`);
  }

  function onSaveCurrentStyle() {
    if (!activeBlock) return;
    const label = styleName.trim() || `我的風格 ${savedStyles.length + 1}`;
    const entry: SavedStyle = {
      id: createId(),
      label: label.slice(0, 16),
      style: extractStyleSnapshot(activeBlock),
    };
    const next = [entry, ...savedStyles];
    setSavedStyles(next);
    saveSavedStyles(next);
    setStyleName("");
    setMessage(`已儲存風格「${entry.label}」`);
  }

  function onDeleteSavedStyle(id: string) {
    const next = savedStyles.filter((item) => item.id !== id);
    setSavedStyles(next);
    saveSavedStyles(next);
  }

  if (!activeBlock) return null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <BrandIcon />
          <div>
            <h1>下筆排字</h1>
            <p>去背文字貼紙 · 一鍵貼 IG Story</p>
          </div>
        </div>
        <div className="top-actions">
          {installPrompt ? (
            <button className="install-btn" type="button" onClick={() => void onInstallApp()}>
              安裝
            </button>
          ) : null}
          <button
            className="secondary-btn"
            type="button"
            onClick={() => void onDownloadPng()}
            disabled={downloading || !hasContent}
            aria-label="下載透明 PNG"
          >
            {downloading ? "匯出…" : "下載"}
          </button>
          <button
            className="primary"
            type="button"
            onClick={() => void onCopySticker()}
            disabled={copying || !hasContent}
          >
            {copying ? "複製緊…" : "複製貼圖"}
          </button>
        </div>
      </header>

      <div className="mode-bar" role="tablist" aria-label="功能模式">
        <button
          type="button"
          role="tab"
          aria-selected={appMode === "text"}
          className={appMode === "text" ? "on" : ""}
          onClick={() => {
            window.scrollTo(0, 0);
            setAppMode("text");
          }}
        >
          排字貼紙
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={appMode === "handwriting"}
          className={appMode === "handwriting" ? "on" : ""}
          onClick={() => {
            const focused = document.activeElement;
            if (focused instanceof HTMLElement && (focused.tagName === "TEXTAREA" || focused.tagName === "INPUT")) {
              focused.blur();
            }
            window.scrollTo(0, 0);
            setDrawMode(false);
            setAppMode("handwriting");
          }}
        >
          手寫去背
        </button>
      </div>

      {message ? (
        <button className="toast" type="button" role="status" onClick={() => setMessage(null)}>
          {message}
        </button>
      ) : null}

      {appMode === "handwriting" ? (
        <HandwritingStudio
          image={hwImage}
          settings={hwSettings}
          backdrop={backdrop}
          onBackdropChange={setBackdrop}
          onSettingsChange={updateHwSettings}
          onResetSettings={() => setHwSettings(defaultHandwritingSettings())}
          onPickFile={(file) => void onPickHandwritingFile(file)}
          onClearImage={() => {
            setHwImage(null);
            setHwSettings(defaultHandwritingSettings());
          }}
        />
      ) : (
      <div className="workspace">
        {/* 1. 上面：圖版預覽與手繪區 */}
        <PosterCanvas
          project={project}
          customFonts={customFonts}
          selectedId={activeBlock.id}
          backdrop={backdrop}
          onBackdropChange={setBackdrop}
          drawMode={drawMode}
          brushTool={brushTool}
          brushColor={brushColor}
          brushSize={brushSize}
          brushOpacity={brushOpacity}
          onSelect={() => undefined}
          onCommit={commitBlock}
        />

        {/* 2. 中間：文字輸入框 + 3. 下面：字體 / 顏色 / 筆刷底色 / 外框陰影 / 範本 */}
        <aside className="studio-dock">
          <div className="composer">
            <div className="composer-bar">
              <div className="mini-seg" role="group" aria-label="排列方向">
                <button
                  type="button"
                  aria-pressed={(activeBlock.direction ?? "horizontal") === "horizontal"}
                  onClick={() => updateBlock({ direction: "horizontal" })}
                >
                  橫排
                </button>
                <button
                  type="button"
                  aria-pressed={activeBlock.direction === "vertical"}
                  onClick={() => updateBlock({ direction: "vertical" })}
                >
                  直排
                </button>
              </div>
              <div className="mini-seg" role="group" aria-label="對齊">
                {(
                  [
                    ["left", "左"],
                    ["center", "中"],
                    ["right", "右"],
                  ] as const
                ).map(([align, label]) => (
                  <button key={align} type="button" aria-pressed={activeBlock.align === align} onClick={() => setAlign(align)}>
                    {label}
                  </button>
                ))}
              </div>
              <button type="button" className="mini-btn" onClick={recenter}>
                置中
              </button>
              <button type="button" className="mini-btn muted" onClick={onReset}>
                重設
              </button>
            </div>
            <textarea
              aria-label="輸入限動文字"
              placeholder="喺呢度輸入文字，空格同換行都會完整保留…"
              value={activeBlock.text}
              rows={2}
              maxLength={800}
              onChange={(event) => updateBlock({ text: event.target.value })}
            />
          </div>

          <nav className="tool-tabs" role="tablist" aria-label="編輯工具">
            {TOOL_TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? "on" : ""}
                onClick={() => {
                  const focused = document.activeElement;
                  if (focused instanceof HTMLElement && (focused.tagName === "TEXTAREA" || focused.tagName === "INPUT")) {
                    focused.blur();
                  }
                  window.scrollTo(0, 0);
                  setTab(id);
                  if (id !== "brush" && drawMode) setDrawMode(false);
                }}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="tool-body">
            {tab === "font" ? (
              <div className="tool-section">
                <div className="control-card">
                  <div className="section-head">
                    <h3>選擇字體</h3>
                    <label className="upload-chip">
                      + 匯入字型
                      <input
                        type="file"
                        accept=".ttf,.otf,.woff,.woff2,.ttc,.otc,font/ttf,font/otf,font/woff,font/woff2"
                        multiple
                        aria-label="匯入自訂字型"
                        onChange={(event) => {
                          void onUploadFont(event.target.files);
                          event.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>
                  <div className="font-grid" role="listbox" aria-label="字體清單">
                    {fonts.map((font) => (
                      <button
                        key={font.id}
                        type="button"
                        role="option"
                        aria-selected={activeBlock.fontId === font.id}
                        style={{ fontFamily: fontStack(font.id, customFonts) }}
                        onClick={() => updateBlock({ fontId: font.id })}
                      >
                        <span className="font-sample">{font.label}</span>
                        <small>{font.kind === "custom" ? "自訂" : font.tag ?? "內置"}</small>
                      </button>
                    ))}
                  </div>
                  {customFonts.length > 0 ? (
                    <div className="custom-font-pills">
                      {customFonts.map((font) => (
                        <span key={font.id} className="font-pill">
                          {font.label}
                          <button type="button" aria-label={`移除 ${font.label}`} onClick={() => void onDeleteFont(font.id)}>
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="size-note">支援 .ttf / .otf / .woff2，匯入後會記喺呢部機嘅瀏覽器。</p>
                  )}
                </div>

                <div className="control-card">
                  <div className="seg" role="group" aria-label="字重">
                    {WEIGHTS.map((weight) => (
                      <button
                        key={weight.value}
                        type="button"
                        aria-pressed={activeBlock.fontWeight === weight.value}
                        onClick={() => updateBlock({ fontWeight: weight.value })}
                      >
                        {weight.label}
                      </button>
                    ))}
                  </div>
                  <div className="slider-label">
                    <span>字級大小</span>
                    <span>{Math.round(activeBlock.fontSize)}</span>
                  </div>
                  <input
                    aria-label="字級大小"
                    type="range"
                    min={36}
                    max={260}
                    value={Math.min(260, Math.max(36, Math.round(activeBlock.fontSize)))}
                    onChange={(event) => updateBlock({ fontSize: Number(event.target.value) })}
                  />
                  <div className="slider-label">
                    <span>字距</span>
                    <span>{Math.round(activeBlock.letterSpacing)}</span>
                  </div>
                  <input
                    aria-label="字距"
                    type="range"
                    min={-4}
                    max={48}
                    value={Math.min(48, Math.max(-4, Math.round(activeBlock.letterSpacing)))}
                    onChange={(event) => updateBlock({ letterSpacing: Number(event.target.value) })}
                  />
                  <div className="slider-label">
                    <span>行距</span>
                    <span>{activeBlock.lineHeight.toFixed(2)}</span>
                  </div>
                  <input
                    aria-label="行距"
                    type="range"
                    min={0.95}
                    max={2.1}
                    step={0.05}
                    value={activeBlock.lineHeight}
                    onChange={(event) => updateBlock({ lineHeight: Number(event.target.value) })}
                  />
                </div>
              </div>
            ) : null}

            {tab === "color" ? (
              <div className="tool-section">
                <div className="control-card">
                  <h3>文字顏色</h3>
                  <PaletteSwatches
                    value={activeBlock.color}
                    ariaPrefix="文字顏色"
                    onSelect={(color) => updateBlock({ color })}
                  />
                  <div className="slider-label">
                    <span>文字不透明度</span>
                    <span>{Math.round((activeBlock.opacity ?? 1) * 100)}%</span>
                  </div>
                  <input
                    aria-label="文字不透明度"
                    type="range"
                    min={15}
                    max={100}
                    value={Math.round((activeBlock.opacity ?? 1) * 100)}
                    onChange={(event) => updateBlock({ opacity: Number(event.target.value) / 100 })}
                  />
                </div>
              </div>
            ) : null}

            {tab === "brush" ? (
              <FrameControls
                mode="brush"
                block={activeBlock}
                drawMode={drawMode}
                brushTool={brushTool}
                brushColor={brushColor}
                brushSize={brushSize}
                brushOpacity={brushOpacity}
                onChange={updateBlock}
                onDrawModeChange={setDrawMode}
                onBrushToolChange={setBrushTool}
                onBrushColorChange={setBrushColor}
                onBrushSizeChange={setBrushSize}
                onBrushOpacityChange={setBrushOpacity}
                onUndoStroke={() => updateBlock({ strokes: (activeBlock.strokes ?? []).slice(0, -1) })}
                onClearStrokes={() => updateBlock({ strokes: [] })}
              />
            ) : null}

            {tab === "outline" ? (
              <FrameControls
                mode="outline"
                block={activeBlock}
                drawMode={drawMode}
                brushTool={brushTool}
                brushColor={brushColor}
                brushSize={brushSize}
                brushOpacity={brushOpacity}
                onChange={updateBlock}
                onDrawModeChange={setDrawMode}
                onBrushToolChange={setBrushTool}
                onBrushColorChange={setBrushColor}
                onBrushSizeChange={setBrushSize}
                onBrushOpacityChange={setBrushOpacity}
                onUndoStroke={() => updateBlock({ strokes: (activeBlock.strokes ?? []).slice(0, -1) })}
                onClearStrokes={() => updateBlock({ strokes: [] })}
              />
            ) : null}

            {tab === "templates" ? (
              <div className="tool-section">
                <div className="control-card">
                  <h3>質感風格範本（一撳套用，保留文字）</h3>
                  <div className="template-grid">
                    {BUILTIN_STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className="template-card"
                        style={{ fontFamily: fontStack(preset.style.fontId, customFonts) }}
                        onClick={() => onApplyTemplate(preset)}
                      >
                        <span
                          className="template-dot"
                          style={{
                            background:
                              preset.style.frame.kind !== "none"
                                ? preset.style.frame.fill
                                : preset.style.plate.mode !== "none"
                                  ? preset.style.plate.color
                                  : preset.style.color,
                          }}
                        />
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="control-card">
                  <h3>儲存目前風格</h3>
                  <div className="save-style-row">
                    <input
                      type="text"
                      aria-label="風格名稱"
                      placeholder="例如：日常白字、旅行標題"
                      maxLength={16}
                      value={styleName}
                      onChange={(event) => setStyleName(event.target.value)}
                    />
                    <button type="button" className="pill-toggle on" onClick={onSaveCurrentStyle}>
                      儲存
                    </button>
                  </div>
                  {savedStyles.length > 0 ? (
                    <div className="installed-list">
                      {savedStyles.map((item) => (
                        <div key={item.id} className="installed-row">
                          <button
                            type="button"
                            style={{ fontFamily: fontStack(item.style.fontId, customFonts) }}
                            onClick={() => onApplyTemplate(item)}
                          >
                            套用「{item.label}」
                          </button>
                          <button
                            type="button"
                            className="danger"
                            aria-label={`刪除風格 ${item.label}`}
                            onClick={() => onDeleteSavedStyle(item.id)}
                          >
                            移除
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="size-note">調好自己鍾意嘅字體、筆刷同陰影之後，可以存成個人範本下次即用。</p>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
      )}
    </div>
  );
}
