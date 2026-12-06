import { useEffect, useRef, useState } from "react";
import { FrameControls } from "./components/FrameControls";
import { PosterCanvas } from "./components/PosterCanvas";
import { measurerFor } from "./drawPoster";
import { copyLineImage, downloadPoster, renderLineBlob } from "./exportPng";
import { installFrameFile, loadUserFrames, removeUserFrame, type UserFrame } from "./frameImages";
import {
  BUILTIN_FONTS,
  fontStack,
  installFontFile,
  isBuiltinFont,
  loadCustomFonts,
  removeCustomFont,
} from "./fonts";
import { blankProject, createBlock, loadProject, resizeProject, saveProject, textColorForBackground } from "./project";
import { BACKGROUND_COLORS, MAX_CANVAS_PX, MIN_CANVAS_PX, PRESETS, TEXT_COLORS, WEIGHTS } from "./presets";
import { centerHorizontally, centerVertically, nudgeBlock, realign } from "./textLayout";
import type { Align, CustomFont, Project, TextBlock } from "./types";

function toColorInput(color: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#1c1915";
}

function clampNumber(value: string, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function initialSelection(project: Project): string | null {
  return project.blocks.find((block) => block.id === "demo-title")?.id ?? project.blocks[0]?.id ?? null;
}

export function App() {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const focusNext = useRef(false);
  const [project, setProject] = useState<Project>(() => loadProject());
  const [selectedId, setSelectedId] = useState<string | null>(() => initialSelection(loadProject()));
  const [customFonts, setCustomFonts] = useState<CustomFont[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [panel, setPanel] = useState<"layout" | "frame">("layout");
  const [userFrames, setUserFrames] = useState<UserFrame[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [draftWidth, setDraftWidth] = useState(() => String(project.width));
  const [draftHeight, setDraftHeight] = useState(() => String(project.height));

  const selected = project.blocks.find((block) => block.id === selectedId) ?? null;
  const selectedIndex = project.blocks.findIndex((block) => block.id === selectedId);
  const fonts = [...BUILTIN_FONTS, ...customFonts];

  useEffect(() => {
    const timer = window.setTimeout(() => saveProject(project), 180);
    return () => window.clearTimeout(timer);
  }, [project]);

  useEffect(() => {
    setDraftWidth(String(project.width));
    setDraftHeight(String(project.height));
  }, [project.width, project.height]);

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
              : { ...block, fontId: "chiron-hei" },
          ),
        }));
      })
      .catch(() => {
        if (!cancelled) setMessage("讀唔到之前上傳嘅字型。");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadUserFrames()
      .then((loaded) => {
        if (!cancelled) setUserFrames(loaded);
      })
      .catch(() => {
        if (!cancelled) setMessage("讀唔到之前上傳嘅外框。");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    textRef.current?.focus();
    textRef.current?.select();
  }, [selectedId]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT" || target.isContentEditable) return;
      }
      if (!selectedId) return;
      const step = event.shiftKey ? 24 : 8;
      const move: [number, number] | null =
        event.key === "ArrowLeft"
          ? [-step, 0]
          : event.key === "ArrowRight"
            ? [step, 0]
            : event.key === "ArrowUp"
              ? [0, -step]
              : event.key === "ArrowDown"
                ? [0, step]
                : null;
      if (move) {
        event.preventDefault();
        const [dx, dy] = move;
        setProject((current) => ({
          ...current,
          blocks: current.blocks.map((block) =>
            block.id === selectedId ? nudgeBlock(block, dx, dy, current.width, current.height) : block,
          ),
        }));
        return;
      }
      if (event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        setProject((current) => ({
          ...current,
          blocks: current.blocks.filter((block) => block.id !== selectedId),
        }));
        setSelectedId(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  function updateBlock(id: string, patch: Partial<TextBlock>) {
    setProject((current) => ({
      ...current,
      blocks: current.blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)),
    }));
  }

  function commitBlock(id: string, block: TextBlock) {
    setProject((current) => ({
      ...current,
      blocks: current.blocks.map((item) => (item.id === id ? block : item)),
    }));
  }

  function commitCanvasSize() {
    const width = clampNumber(draftWidth, MIN_CANVAS_PX, MAX_CANVAS_PX, project.width);
    const height = clampNumber(draftHeight, MIN_CANVAS_PX, MAX_CANVAS_PX, project.height);
    setDraftWidth(String(width));
    setDraftHeight(String(height));
    if (width === project.width && height === project.height) return;
    setProject((current) => resizeProject(current, width, height));
  }

  function transformSelected(apply: (block: TextBlock, current: Project) => TextBlock) {
    if (!selectedId) return;
    setProject((current) => ({
      ...current,
      blocks: current.blocks.map((block) => (block.id === selectedId ? apply(block, current) : block)),
    }));
  }

  function addText() {
    const block = createBlock({
      y: Math.min(0.72, 0.3 + (project.blocks.length % 6) * 0.08),
      fontSize: Math.round(Math.min(project.width, project.height) * 0.085),
      color: textColorForBackground(project.background.mode, project.background.color),
    });
    focusNext.current = true;
    setProject((current) => ({ ...current, blocks: [...current.blocks, block] }));
    setSelectedId(block.id);
  }

  function removeSelected() {
    if (!selectedId) return;
    const remaining = project.blocks.filter((block) => block.id !== selectedId);
    setProject((current) => ({ ...current, blocks: remaining }));
    setSelectedId(remaining.at(-1)?.id ?? null);
  }

  function moveLayer(direction: -1 | 1) {
    setProject((current) => {
      const index = current.blocks.findIndex((block) => block.id === selectedId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.blocks.length) return current;
      const blocks = [...current.blocks];
      const [item] = blocks.splice(index, 1);
      if (!item) return current;
      blocks.splice(nextIndex, 0, item);
      return { ...current, blocks };
    });
  }

  async function onUpload(files: FileList | null) {
    if (!files?.length) return;
    setMessage(null);
    const installed: string[] = [];
    for (const file of files) {
      try {
        const font = await installFontFile(file);
        setCustomFonts((current) => [...current.filter((item) => item.id !== font.id), font]);
        if (selectedId) updateBlock(selectedId, { fontId: font.id });
        installed.push(font.label);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "上傳失敗。");
      }
    }
    if (installed.length > 0) {
      setMessage(`已安裝${installed.join("、")}。留喺呢部手機，下次開都有。`);
    }
  }

  async function onDeleteFont(id: string) {
    await removeCustomFont(id);
    setCustomFonts((current) => current.filter((font) => font.id !== id));
    setProject((current) => ({
      ...current,
      blocks: current.blocks.map((block) => (block.fontId === id ? { ...block, fontId: "chiron-hei" } : block)),
    }));
  }

  async function onCopy() {
    if (!selected) return;
    setCopying(true);
    setMessage(null);
    try {
      const result = await copyLineImage(renderLineBlob(selected, project, customFonts, userFrames));
      setMessage(result === "copied" ? "已複製呢段字" : result === "shared" ? "請喺分享畫面儲存或複製" : "呢部機複製唔到圖，已下載細圖");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "複製唔到");
    } finally {
      setCopying(false);
    }
  }

  async function onUploadFrame(file: File) {
    setMessage(null);
    try {
      const installed = await installFrameFile(file);
      setUserFrames((current) => [...current.filter((item) => item.id !== installed.id), installed]);
      if (selected) updateBlock(selected.id, { frame: { ...selected.frame, kind: "image", imageId: installed.id } });
      setMessage(`已安裝外框${installed.label}。留喺呢部手機。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "外框上載唔到");
    }
  }

  async function onDeleteFrame(id: string) {
    await removeUserFrame(id);
    setUserFrames((current) => current.filter((item) => item.id !== id));
    setProject((current) => ({
      ...current,
      blocks: current.blocks.map((block) =>
        block.frame.imageId === id ? { ...block, frame: { ...block.frame, kind: "none", imageId: "" } } : block,
      ),
    }));
  }

  async function onDownload() {
    setExporting(true);
    setMessage(null);
    try {
      const ready = await downloadPoster(project, customFonts, userFrames);
      if (!ready) setMessage("有字型未載入完。如果個圖唔啱，再下載一次。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "匯出失敗，請再試一次。");
    } finally {
      setExporting(false);
    }
  }

  function resetPoster() {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 2800);
      return;
    }
    const next = blankProject();
    setConfirmReset(false);
    focusNext.current = true;
    setProject(next);
    setSelectedId(next.blocks[0]?.id ?? null);
  }

  function setAlign(align: Align) {
    transformSelected((block, current) => realign(block, align, measurerFor(block, customFonts), current.width, current.height));
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            排
          </div>
          <div>
            <h1>排字</h1>
            <p>整張字海報，下載 PNG 貼 Story</p>
          </div>
        </div>
        <button className="primary" type="button" onClick={() => void onDownload()} disabled={exporting}>
          {exporting ? "準備緊…" : "下載 PNG"}
        </button>
      </header>
      <div className="workspace">
        <PosterCanvas
          project={project}
          customFonts={customFonts}
          frameImages={userFrames}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onCommit={commitBlock}
        />
        <aside className="panel">
          {message ? (
            <button className="message" type="button" onClick={() => setMessage(null)}>
              {message}
            </button>
          ) : null}
          <div className="page-tabs" role="tablist" aria-label="設定">
            <button type="button" role="tab" aria-selected={panel === "layout"} className={panel === "layout" ? "on" : ""} onClick={() => setPanel("layout")}>
              排版
            </button>
            <button type="button" role="tab" aria-selected={panel === "frame"} className={panel === "frame" ? "on" : ""} onClick={() => setPanel("frame")}>
              框線
            </button>
          </div>
          {panel === "layout" ? (
          <>
          <section>
            <div className="section-head">
              <h2>文字</h2>
              <button type="button" className="textish" onClick={resetPoster}>
                {confirmReset ? "再撳一次確認" : "新海報"}
              </button>
            </div>
            <div className="actions">
              <button type="button" onClick={addText}>
                新增
              </button>
              <button type="button" className="copy" onClick={() => void onCopy()} disabled={!selected || copying}>
                {copying ? "複製緊…" : "複製"}
              </button>
            </div>
            <textarea
              ref={textRef}
              aria-label="文字內容"
              placeholder={selected ? "" : "撳圖上面嘅字，或者按新增"}
              value={selected?.text ?? ""}
              maxLength={800}
              disabled={!selected}
              onChange={(event) => {
                if (selected) updateBlock(selected.id, { text: event.target.value });
              }}
            />
          </section>

          <section className="install-font">
            <h2>上載／安裝字型</h2>
            <label className="install">
              上載／安裝字型
              <input
                type="file"
                accept=".ttf,.otf,.woff,.woff2,.ttc,.otc,font/ttf,font/otf,font/woff,font/woff2"
                multiple
                aria-label="上載／安裝字型"
                onChange={(event) => {
                  void onUpload(event.target.files);
                  event.currentTarget.value = "";
                }}
              />
            </label>
            <p className="size-note">
              裝咗就留喺呢部手機嘅瀏覽器，下次開都有。另一部電話、另一個瀏覽器，或者清咗網站資料，就要再裝一次。內置字型唔使裝。
            </p>
            {customFonts.length > 0 ? (
              <div className="installed-list">
                {customFonts.map((font) => (
                  <div key={font.id} className="installed-row">
                    <button
                      type="button"
                      style={{ fontFamily: fontStack(font.id, customFonts) }}
                      disabled={!selected}
                      onClick={() => {
                        if (selected) updateBlock(selected.id, { fontId: font.id });
                      }}
                    >
                      用 {font.label}
                    </button>
                    <button type="button" className="danger" aria-label={`移除 ${font.label}`} onClick={() => void onDeleteFont(font.id)}>
                      移除
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="size-note">未安裝自訂字型。</p>
            )}
          </section>

          <section>
            <h2>尺寸</h2>
            <div className="presets">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={project.presetId === preset.id}
                  onClick={() => setProject((current) => resizeProject(current, preset.width, preset.height))}
                >
                  {preset.label}
                  <small>{preset.detail}</small>
                </button>
              ))}
            </div>
            <div className="size-fields">
              <label>
                闊
                <input
                  aria-label="海報闊度"
                  inputMode="numeric"
                  type="number"
                  min={MIN_CANVAS_PX}
                  max={MAX_CANVAS_PX}
                  value={draftWidth}
                  onChange={(event) => setDraftWidth(event.target.value)}
                  onBlur={commitCanvasSize}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
                <span>px</span>
              </label>
              <label>
                高
                <input
                  aria-label="海報高度"
                  inputMode="numeric"
                  type="number"
                  min={MIN_CANVAS_PX}
                  max={MAX_CANVAS_PX}
                  value={draftHeight}
                  onChange={(event) => setDraftHeight(event.target.value)}
                  onBlur={commitCanvasSize}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
                <span>px</span>
              </label>
            </div>
            <p className="size-note">自訂闊同高，或者揀上面嘅尺寸。A3、A4、A5 用 300 dpi 輸出。</p>
          </section>

          <section>
            <h2>背景</h2>
            <div className="seg" role="group" aria-label="背景">
              <button
                type="button"
                aria-pressed={project.background.mode === "solid"}
                onClick={() =>
                  setProject((current) => ({ ...current, background: { ...current.background, mode: "solid" } }))
                }
              >
                純色
              </button>
              <button
                type="button"
                aria-pressed={project.background.mode === "transparent"}
                onClick={() =>
                  setProject((current) => ({
                    ...current,
                    background: { ...current.background, mode: "transparent" },
                  }))
                }
              >
                透明
              </button>
            </div>
            <div className="swatches">
              {BACKGROUND_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="swatch"
                  style={{ background: color }}
                  aria-label={`背景 ${color}`}
                  aria-pressed={project.background.mode === "solid" && project.background.color.toLowerCase() === color}
                  onClick={() => setProject((current) => ({ ...current, background: { mode: "solid", color } }))}
                />
              ))}
              <label className="color-input">
                <span className="sr">自訂背景色</span>
                <input
                  type="color"
                  value={toColorInput(project.background.color)}
                  onChange={(event) =>
                    setProject((current) => ({
                      ...current,
                      background: { mode: "solid", color: event.target.value },
                    }))
                  }
                />
              </label>
            </div>
          </section>

          {selected ? (
            <section className="inspector">
              <h2>樣式</h2>
              <div className="font-row" role="listbox" aria-label="字型">
                {fonts.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    role="option"
                    aria-selected={selected.fontId === font.id}
                    style={{ fontFamily: fontStack(font.id, customFonts) }}
                    onClick={() => updateBlock(selected.id, { fontId: font.id })}
                  >
                    {font.label}
                  </button>
                ))}
              </div>
              <div className="seg" role="group" aria-label="字重">
                {WEIGHTS.map((weight) => (
                  <button
                    key={weight.value}
                    type="button"
                    aria-pressed={selected.fontWeight === weight.value}
                    onClick={() => updateBlock(selected.id, { fontWeight: weight.value })}
                  >
                    {weight.label}
                  </button>
                ))}
              </div>
              <div className="slider-label">
                <span>大小</span>
                <input
                  aria-label="大小數值"
                  type="number"
                min={8}
                max={2400}
                value={Math.round(selected.fontSize)}
                  onChange={(event) =>
                    updateBlock(selected.id, { fontSize: clampNumber(event.target.value, 8, 2400, selected.fontSize) })
                  }
                />
              </div>
              <input
                aria-label="大小"
                type="range"
                min={8}
                max={800}
                value={Math.min(800, Math.round(selected.fontSize))}
                onChange={(event) => updateBlock(selected.id, { fontSize: Number(event.target.value) })}
              />
              <div className="field-label">顏色</div>
              <div className="swatches">
                {TEXT_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className="swatch"
                    style={{ background: color }}
                    aria-label={`文字顏色 ${color}`}
                    aria-pressed={selected.color.toLowerCase() === color}
                    onClick={() => updateBlock(selected.id, { color })}
                  />
                ))}
                <label className="color-input">
                  <span className="sr">自訂文字顏色</span>
                  <input
                    type="color"
                    value={toColorInput(selected.color)}
                    onChange={(event) => updateBlock(selected.id, { color: event.target.value })}
                  />
                </label>
              </div>
              <div className="seg" role="group" aria-label="對齊">
                {(
                  [
                    ["left", "左"],
                    ["center", "中"],
                    ["right", "右"],
                  ] as const
                ).map(([align, label]) => (
                  <button key={align} type="button" aria-pressed={selected.align === align} onClick={() => setAlign(align)}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="slider-label">
                <span>角度</span>
                <input
                  aria-label="旋轉角度"
                  type="number"
                  value={Math.round(selected.rotation)}
                  onChange={(event) =>
                    updateBlock(selected.id, { rotation: clampNumber(event.target.value, -3600, 3600, selected.rotation) })
                  }
                />
              </div>
              <div className="slider-label">
                <span>行距</span>
                <span>{selected.lineHeight.toFixed(2)}</span>
              </div>
              <input
                aria-label="行距"
                type="range"
                min={0.85}
                max={2}
                step={0.05}
                value={selected.lineHeight}
                onChange={(event) => updateBlock(selected.id, { lineHeight: Number(event.target.value) })}
              />
              <div className="slider-label">
                <span>字距</span>
                <span>{Math.round(selected.letterSpacing)}</span>
              </div>
              <input
                aria-label="字距"
                type="range"
                min={-4}
                max={48}
                step={1}
                value={selected.letterSpacing}
                onChange={(event) => updateBlock(selected.id, { letterSpacing: Number(event.target.value) })}
              />
              <div className="slider-label">
                <span>闊度</span>
                <span>{Math.round(selected.width * 100)}%</span>
              </div>
              <input
                aria-label="闊度"
                type="range"
                min={20}
                max={200}
                step={1}
                value={Math.min(200, Math.max(20, Math.round(selected.width * 100)))}
                onChange={(event) => updateBlock(selected.id, { width: Number(event.target.value) / 100 })}
              />
              <div className="nudge">
                <button type="button" onClick={() => transformSelected((block, current) => nudgeBlock(block, -12, 0, current.width, current.height))}>
                  左
                </button>
                <button type="button" onClick={() => transformSelected((block, current) => nudgeBlock(block, 12, 0, current.width, current.height))}>
                  右
                </button>
                <button type="button" onClick={() => transformSelected((block, current) => nudgeBlock(block, 0, -12, current.width, current.height))}>
                  上
                </button>
                <button type="button" onClick={() => transformSelected((block, current) => nudgeBlock(block, 0, 12, current.width, current.height))}>
                  下
                </button>
                <button
                  type="button"
                  onClick={() =>
                    transformSelected((block, current) =>
                      centerHorizontally(block, measurerFor(block, customFonts), current.width, current.height),
                    )
                  }
                >
                  水平置中
                </button>
                <button
                  type="button"
                  onClick={() =>
                    transformSelected((block, current) =>
                      centerVertically(block, measurerFor(block, customFonts), current.width, current.height),
                    )
                  }
                >
                  垂直置中
                </button>
              </div>
              <div className="nudge">
                <button type="button" onClick={() => moveLayer(-1)} disabled={selectedIndex <= 0}>
                  後一層
                </button>
                <button
                  type="button"
                  onClick={() => moveLayer(1)}
                  disabled={selectedIndex < 0 || selectedIndex >= project.blocks.length - 1}
                >
                  前一層
                </button>
                <button type="button" className="danger" onClick={removeSelected}>
                  刪除
                </button>
              </div>
            </section>
          ) : (
            <p className="hint">撳圖上面嘅字就可以改。要加字按新增。</p>
          )}
          <p className="footnote">拖動搬位。拉角位就大細。拉上面個圓點就旋轉。兩隻手指都可以拉大同轉。作品、字型同外框只留喺呢部瀏覽器。</p>
          </>
          ) : (
            <FrameControls
              block={selected}
              frames={userFrames}
              onChange={(patch) => {
                if (selected) updateBlock(selected.id, patch);
              }}
              onUpload={(file) => void onUploadFrame(file)}
              onDelete={(id) => void onDeleteFrame(id)}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
