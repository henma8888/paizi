import { useEffect, useMemo, useRef, useState } from "react";
import { PaletteSwatches } from "./FrameControls";
import {
  defaultHandwritingSettings,
  prepareHandwritingSource,
  renderHandwritingCanvas,
  type HandwritingSettings,
} from "../handwriting";
import type { PreviewBackdrop } from "../types";

type HandwritingTab = "cutout" | "color" | "crop";

const BACKDROPS: Array<[PreviewBackdrop, string]> = [
  ["transparent", "透底"],
  ["light", "淺紙"],
  ["dark", "深色"],
  ["story", "實景"],
];

const HW_TABS: Array<[HandwritingTab, string]> = [
  ["cutout", "去底深淺"],
  ["color", "字色陰影"],
  ["crop", "裁切邊緣"],
];

type HandwritingStudioProps = {
  image: HTMLImageElement | null;
  settings: HandwritingSettings;
  backdrop: PreviewBackdrop;
  onBackdropChange: (next: PreviewBackdrop) => void;
  onSettingsChange: (patch: Partial<HandwritingSettings>) => void;
  onResetSettings: () => void;
  onPickFile: (file: File) => void;
  onClearImage: () => void;
};

export function HandwritingStudio({
  image,
  settings,
  backdrop,
  onBackdropChange,
  onSettingsChange,
  onResetSettings,
  onPickFile,
  onClearImage,
}: HandwritingStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [hwTab, setHwTab] = useState<HandwritingTab>("cutout");
  const [hasInk, setHasInk] = useState(true);

  const previewSource = useMemo(() => {
    if (!image) return null;
    return prepareHandwritingSource(image, 900, settings.rotation, settings.crop);
  }, [image, settings.rotation, settings.crop.top, settings.crop.bottom, settings.crop.left, settings.crop.right]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !previewSource) return;
    const raf = window.requestAnimationFrame(() => {
      const ok = renderHandwritingCanvas(previewSource, canvas, settings, { tightCrop: false });
      setHasInk(ok);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    previewSource,
    settings.threshold,
    settings.boldness,
    settings.removeShadow,
    settings.colorMode,
    settings.tintColor,
    settings.shadow,
  ]);

  function onFileInput(files: FileList | null) {
    const file = files?.[0];
    if (file) onPickFile(file);
  }

  function rotate90() {
    const next = ((settings.rotation + 90) % 360) as 0 | 90 | 180 | 270;
    onSettingsChange({ rotation: next });
  }

  function updateCrop(edge: keyof HandwritingSettings["crop"], value: number) {
    onSettingsChange({
      crop: {
        ...settings.crop,
        [edge]: value,
      },
    });
  }

  const hasCrop =
    settings.crop.top > 0 || settings.crop.bottom > 0 || settings.crop.left > 0 || settings.crop.right > 0;

  return (
    <div className="workspace">
      <input
        ref={cameraRef}
        className="sr"
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="影相上載手寫字"
        onChange={(event) => {
          onFileInput(event.target.files);
          event.currentTarget.value = "";
        }}
      />
      <input
        ref={galleryRef}
        className="sr"
        type="file"
        accept="image/*"
        aria-label="從相簿揀手寫字相片"
        onChange={(event) => {
          onFileInput(event.target.files);
          event.currentTarget.value = "";
        }}
      />

      {/* Top preview stage */}
      <div className="stage hw-stage">
        {image ? (
          <div className={`sheet hw-sheet backdrop-${backdrop}`}>
            <canvas ref={canvasRef} className="hw-canvas" aria-label="手寫字去背預覽" />
            {!hasInk ? <p className="stage-empty hw-warn">去底太重，將「去底深淺」拉左少少</p> : null}
          </div>
        ) : (
          <div className={`sheet hw-empty-card backdrop-${backdrop}`}>
            <p className="hw-empty-title">將手寫字變成透明貼紙</p>
            <p className="hw-empty-sub">白紙黑字、光線平均效果最好，之後可直接複製貼上 IG 限動</p>
            <div className="hw-empty-actions">
              <button type="button" className="primary" onClick={() => cameraRef.current?.click()}>
                影手寫字
              </button>
              <button type="button" className="secondary-btn" onClick={() => galleryRef.current?.click()}>
                揀相簿相片
              </button>
            </div>
          </div>
        )}

        <div className="stage-bar">
          <div className="backdrop-pills" role="group" aria-label="預覽背景（唔影響去背匯出）">
            {BACKDROPS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={backdrop === key}
                onClick={() => onBackdropChange(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="stage-note">{image ? "複製／下載時自動裁走多餘透明邊" : "支援拍照或相簿上載"}</span>
        </div>
      </div>

      {/* Bottom dock */}
      <aside className="studio-dock">
        <div className="composer hw-actionbar">
          <div className="composer-bar" style={{ marginBottom: 0 }}>
            <button type="button" className="mini-btn hw-pick-btn" onClick={() => cameraRef.current?.click()}>
              影相
            </button>
            <button type="button" className="mini-btn hw-pick-btn" onClick={() => galleryRef.current?.click()}>
              揀相
            </button>
            <button type="button" className="mini-btn" disabled={!image} onClick={rotate90}>
              轉 90°
            </button>
            <button type="button" className="mini-btn" disabled={!image} onClick={onResetSettings}>
              還原調校
            </button>
            {image ? (
              <button type="button" className="mini-btn muted danger" onClick={onClearImage}>
                清除相片
              </button>
            ) : null}
          </div>
        </div>

        <nav className="tool-tabs tool-tabs-3" role="tablist" aria-label="手寫去背工具">
          {HW_TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={hwTab === id}
              className={hwTab === id ? "on" : ""}
              onClick={() => setHwTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="tool-body">
          {hwTab === "cutout" ? (
            <div className="tool-section">
              <div className="control-card">
                <div className="slider-label">
                  <span>去底深淺（門檻）</span>
                  <span>{Math.round(settings.threshold)}</span>
                </div>
                <input
                  aria-label="去底深淺"
                  type="range"
                  min={0}
                  max={100}
                  disabled={!image}
                  value={Math.round(settings.threshold)}
                  onChange={(event) => onSettingsChange({ threshold: Number(event.target.value) })}
                />
                <p className="size-note">拉左保留較淡嘅鉛筆字；拉右執走殘留紙底色同雜點。</p>

                <div className="slider-label">
                  <span>筆畫實度（清晰度）</span>
                  <span>{Math.round(settings.boldness)}</span>
                </div>
                <input
                  aria-label="筆畫實度"
                  type="range"
                  min={0}
                  max={100}
                  disabled={!image}
                  value={Math.round(settings.boldness)}
                  onChange={(event) => onSettingsChange({ boldness: Number(event.target.value) })}
                />
              </div>

              <div className="control-card">
                <div className="section-head">
                  <h3>自動消除紙張陰影（均光）</h3>
                  <button
                    type="button"
                    className={settings.removeShadow ? "pill-toggle on" : "pill-toggle"}
                    aria-pressed={settings.removeShadow}
                    disabled={!image}
                    onClick={() => onSettingsChange({ removeShadow: !settings.removeShadow })}
                  >
                    {settings.removeShadow ? "已開啟" : "已關閉"}
                  </button>
                </div>
                <p className="size-note">影相時紙面一邊暗一邊光，開住呢個掣會乾淨好多。</p>
              </div>
            </div>
          ) : null}

          {hwTab === "color" ? (
            <div className="tool-section">
              <div className="control-card">
                <h3>手寫字顏色</h3>
                <div className="seg" role="group" aria-label="字色模式">
                  <button
                    type="button"
                    aria-pressed={settings.colorMode === "original"}
                    disabled={!image}
                    onClick={() => onSettingsChange({ colorMode: "original" })}
                  >
                    保留原色
                  </button>
                  <button
                    type="button"
                    aria-pressed={settings.colorMode === "tint"}
                    disabled={!image}
                    onClick={() => onSettingsChange({ colorMode: "tint" })}
                  >
                    統一轉色
                  </button>
                </div>

                {settings.colorMode === "tint" ? (
                  <>
                    <PaletteSwatches
                      value={settings.tintColor}
                      ariaPrefix="手寫字色"
                      onSelect={(color) => onSettingsChange({ tintColor: color, colorMode: "tint" })}
                    />
                    <p className="size-note">白紙黑字可以一撳轉做純白手寫字，再切上面「深色／實景」睇效果。</p>
                  </>
                ) : (
                  <p className="size-note">保留原本墨水顏色，同時自動去掉筆畫邊緣嘅白紙毛邊。</p>
                )}
              </div>

              <div className="control-card">
                <div className="section-head">
                  <h3>柔和陰影</h3>
                  <button
                    type="button"
                    className={settings.shadow ? "pill-toggle on" : "pill-toggle"}
                    aria-pressed={settings.shadow}
                    disabled={!image}
                    onClick={() => onSettingsChange({ shadow: !settings.shadow })}
                  >
                    {settings.shadow ? "已開啟" : "已關閉"}
                  </button>
                </div>
                <p className="size-note">貼落較淺色或花俏嘅 IG 限動相片時，加少少陰影會更易睇。</p>
              </div>
            </div>
          ) : null}

          {hwTab === "crop" ? (
            <div className="tool-section">
              <div className="control-card">
                <div className="section-head">
                  <h3>裁切唔要嘅邊位</h3>
                  <button
                    type="button"
                    className="mini-btn"
                    disabled={!image || !hasCrop}
                    onClick={() => onSettingsChange({ crop: defaultHandwritingSettings().crop })}
                  >
                    還原裁切
                  </button>
                </div>
                <p className="size-note">如果影到枱面、簿邊或隔離唔要嘅字，可以拉下面裁走。匯出時會再自動去多餘透明邊。</p>

                <div className="slider-label">
                  <span>裁走上邊</span>
                  <span>{settings.crop.top}%</span>
                </div>
                <input
                  aria-label="裁走上邊"
                  type="range"
                  min={0}
                  max={40}
                  disabled={!image}
                  value={settings.crop.top}
                  onChange={(event) => updateCrop("top", Number(event.target.value))}
                />

                <div className="slider-label">
                  <span>裁走下邊</span>
                  <span>{settings.crop.bottom}%</span>
                </div>
                <input
                  aria-label="裁走下邊"
                  type="range"
                  min={0}
                  max={40}
                  disabled={!image}
                  value={settings.crop.bottom}
                  onChange={(event) => updateCrop("bottom", Number(event.target.value))}
                />

                <div className="slider-label">
                  <span>裁走左邊</span>
                  <span>{settings.crop.left}%</span>
                </div>
                <input
                  aria-label="裁走左邊"
                  type="range"
                  min={0}
                  max={40}
                  disabled={!image}
                  value={settings.crop.left}
                  onChange={(event) => updateCrop("left", Number(event.target.value))}
                />

                <div className="slider-label">
                  <span>裁走右邊</span>
                  <span>{settings.crop.right}%</span>
                </div>
                <input
                  aria-label="裁走右邊"
                  type="range"
                  min={0}
                  max={40}
                  disabled={!image}
                  value={settings.crop.right}
                  onChange={(event) => updateCrop("right", Number(event.target.value))}
                />
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
