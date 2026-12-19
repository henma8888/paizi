import { useState } from "react";
import { COLOR_PALETTES } from "../presets";
import type { BrushTool, FrameKind, ShadowPreset, TextBlock } from "../types";

type FrameControlsMode = "brush" | "outline";

type FrameControlsProps = {
  mode: FrameControlsMode;
  block: TextBlock;
  drawMode: boolean;
  brushTool: BrushTool;
  brushColor: string;
  brushSize: number;
  brushOpacity: number;
  onChange: (patch: Partial<TextBlock>) => void;
  onDrawModeChange: (enabled: boolean) => void;
  onBrushToolChange: (tool: BrushTool) => void;
  onBrushColorChange: (color: string) => void;
  onBrushSizeChange: (size: number) => void;
  onBrushOpacityChange: (opacity: number) => void;
  onUndoStroke: () => void;
  onClearStrokes: () => void;
};

type DecorChoice = {
  id: string;
  label: string;
  plateMode: "none" | "solid" | "lines";
  frameKind: FrameKind;
};

const DECOR_CHOICES: DecorChoice[] = [
  { id: "none", label: "無底", plateMode: "none", frameKind: "none" },
  { id: "lines", label: "每行貼合", plateMode: "lines", frameKind: "none" },
  { id: "solid", label: "圓角底塊", plateMode: "solid", frameKind: "none" },
  { id: "highlighter", label: "螢光筆", plateMode: "none", frameKind: "highlighter" },
  { id: "brush", label: "毛筆掃", plateMode: "none", frameKind: "brush" },
  { id: "watercolor", label: "水彩暈", plateMode: "none", frameKind: "watercolor" },
  { id: "tape", label: "紙膠帶", plateMode: "none", frameKind: "tape" },
  { id: "round", label: "圓角框", plateMode: "none", frameKind: "round" },
  { id: "rect", label: "方框", plateMode: "none", frameKind: "rect" },
  { id: "cloud", label: "雲朵", plateMode: "none", frameKind: "cloud" },
];

const GEOMETRIC = new Set<FrameKind>(["rect", "square", "round", "ellipse", "circle"]);

const BRUSH_TOOLS: Array<[BrushTool, string]> = [
  ["highlighter", "螢光筆"],
  ["calligraphy", "毛筆"],
  ["watercolor", "水彩"],
];

const SHADOW_PRESETS: Array<{ id: ShadowPreset; label: string; blur: number; offsetX: number; offsetY: number; opacity: number }> = [
  { id: "none", label: "無陰影", blur: 0, offsetX: 0, offsetY: 0, opacity: 0 },
  { id: "soft", label: "柔和", blur: 18, offsetX: 0, offsetY: 6, opacity: 0.45 },
  { id: "hard", label: "立體", blur: 0, offsetX: 6, offsetY: 8, opacity: 0.85 },
  { id: "glow", label: "發光", blur: 28, offsetX: 0, offsetY: 0, opacity: 0.78 },
];

function toColorInput(color: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#1c1915";
}

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  if (value.length < 6) return 0;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  if ([red, green, blue].some(Number.isNaN)) return 0;
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
}

function backingFor(textColor: string, candidate: string): string {
  if (Math.abs(luminance(textColor) - luminance(candidate)) > 0.28) return candidate;
  return luminance(textColor) > 0.6 ? "#1c4d3e" : "#fff066";
}

function activeDecorId(block: TextBlock): string {
  if (block.plate.mode === "lines") return "lines";
  if (block.plate.mode === "solid") return "solid";
  if (block.frame.kind !== "none") return block.frame.kind;
  return "none";
}

export function PaletteSwatches({
  value,
  ariaPrefix,
  onSelect,
}: {
  value: string;
  ariaPrefix: string;
  onSelect: (color: string) => void;
}) {
  const [paletteId, setPaletteId] = useState(COLOR_PALETTES[0].id);
  const palette = COLOR_PALETTES.find((item) => item.id === paletteId) ?? COLOR_PALETTES[0];

  return (
    <div className="palette-picker">
      <div className="palette-tabs" role="tablist" aria-label={`${ariaPrefix}色票風格`}>
        {COLOR_PALETTES.map((group) => (
          <button
            key={group.id}
            type="button"
            role="tab"
            aria-selected={palette.id === group.id}
            onClick={() => setPaletteId(group.id)}
          >
            {group.label}
          </button>
        ))}
      </div>
      <div className="swatches">
        {palette.colors.map((color) => (
          <button
            key={color}
            type="button"
            className="swatch"
            style={{ background: color }}
            aria-label={`${ariaPrefix} ${color}`}
            aria-pressed={value.toLowerCase() === color.toLowerCase()}
            onClick={() => onSelect(color)}
          />
        ))}
        <label className="color-input" title="自訂顏色">
          <span className="sr">自訂{ariaPrefix}</span>
          <input type="color" value={toColorInput(value)} onChange={(event) => onSelect(event.target.value)} />
        </label>
      </div>
    </div>
  );
}

export function FrameControls({
  mode,
  block,
  drawMode,
  brushTool,
  brushColor,
  brushSize,
  brushOpacity,
  onChange,
  onDrawModeChange,
  onBrushToolChange,
  onBrushColorChange,
  onBrushSizeChange,
  onBrushOpacityChange,
  onUndoStroke,
  onClearStrokes,
}: FrameControlsProps) {
  if (mode === "outline") {
    const shadow = block.shadow ?? { preset: "none" as ShadowPreset, color: "#1c1915", blur: 16, offsetX: 0, offsetY: 6, opacity: 0.45 };
    return (
      <div className="tool-section">
        <div className="control-card">
          <div className="slider-label">
            <span>文字描邊（外框）</span>
            <span>{Math.round(block.outline.width)} px</span>
          </div>
          <input
            aria-label="描邊粗幼"
            type="range"
            min={0}
            max={40}
            value={Math.min(40, Math.round(block.outline.width))}
            onChange={(event) =>
              onChange({
                outline: {
                  ...block.outline,
                  width: Number(event.target.value),
                  color: block.outline.width === 0 ? (luminance(block.color) > 0.6 ? "#1c1915" : "#ffffff") : block.outline.color,
                },
              })
            }
          />
          {block.outline.width > 0 ? (
            <PaletteSwatches
              value={block.outline.color}
              ariaPrefix="描邊色"
              onSelect={(color) => onChange({ outline: { ...block.outline, color } })}
            />
          ) : (
            <p className="size-note">拉開滑桿即可幫文字加上圓潤貼紙白邊／黑邊。</p>
          )}
        </div>

        <div className="control-card">
          <h3>文字陰影</h3>
          <div className="chip-grid" role="group" aria-label="陰影風格">
            {SHADOW_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={shadow.preset === preset.id}
                onClick={() =>
                  onChange({
                    shadow: {
                      preset: preset.id,
                      color: preset.id === "glow" ? "#fff066" : shadow.color || "#1c1915",
                      blur: preset.blur,
                      offsetX: preset.offsetX,
                      offsetY: preset.offsetY,
                      opacity: preset.opacity,
                    },
                  })
                }
              >
                {preset.label}
              </button>
            ))}
          </div>

          {shadow.preset !== "none" ? (
            <>
              <div className="slider-label">
                <span>模糊度</span>
                <span>{Math.round(shadow.blur)}</span>
              </div>
              <input
                aria-label="陰影模糊度"
                type="range"
                min={0}
                max={60}
                value={Math.min(60, Math.round(shadow.blur))}
                onChange={(event) => onChange({ shadow: { ...shadow, blur: Number(event.target.value) } })}
              />
              <div className="slider-label">
                <span>偏移距離</span>
                <span>{Math.round(shadow.offsetY)}</span>
              </div>
              <input
                aria-label="陰影距離"
                type="range"
                min={-30}
                max={30}
                value={Math.min(30, Math.max(-30, Math.round(shadow.offsetY)))}
                onChange={(event) => {
                  const val = Number(event.target.value);
                  onChange({
                    shadow: {
                      ...shadow,
                      offsetY: val,
                      offsetX: shadow.preset === "hard" ? Math.round(val * 0.75) : shadow.offsetX,
                    },
                  });
                }}
              />
              <div className="slider-label">
                <span>陰影濃度</span>
                <span>{Math.round(shadow.opacity * 100)}%</span>
              </div>
              <input
                aria-label="陰影濃度"
                type="range"
                min={10}
                max={100}
                value={Math.round(shadow.opacity * 100)}
                onChange={(event) => onChange({ shadow: { ...shadow, opacity: Number(event.target.value) / 100 } })}
              />
              <div className="field-label">陰影顏色</div>
              <PaletteSwatches
                value={shadow.color}
                ariaPrefix="陰影色"
                onSelect={(color) => onChange({ shadow: { ...shadow, color } })}
              />
            </>
          ) : null}
        </div>
      </div>
    );
  }

  const currentDecor = activeDecorId(block);
  const usingPlate = block.plate.mode !== "none";
  const usingFrame = block.frame.kind !== "none";
  const geometric = GEOMETRIC.has(block.frame.kind);
  const strokeCount = block.strokes?.length ?? 0;

  function pickDecor(choice: DecorChoice) {
    if (choice.plateMode !== "none") {
      onChange({
        plate: {
          ...block.plate,
          mode: choice.plateMode,
          color: backingFor(block.color, block.plate.color),
        },
        frame: { ...block.frame, kind: "none" },
      });
      return;
    }
    if (choice.frameKind !== "none") {
      onChange({
        plate: { ...block.plate, mode: "none" },
        frame: {
          ...block.frame,
          kind: choice.frameKind,
          fill:
            choice.frameKind === "highlighter"
              ? "#fff066"
              : choice.frameKind === "tape"
                ? "#e8dfd5"
                : backingFor(block.color, block.frame.fill),
          opacity: choice.frameKind === "watercolor" ? 0.65 : choice.frameKind === "highlighter" ? 0.85 : 0.9,
        },
      });
      return;
    }
    onChange({
      plate: { ...block.plate, mode: "none" },
      frame: { ...block.frame, kind: "none" },
    });
  }

  return (
    <div className="tool-section">
      <div className="control-card">
        <h3>自動筆刷與底色</h3>
        <div className="chip-grid" role="group" aria-label="筆刷與底色樣式">
          {DECOR_CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              aria-pressed={currentDecor === choice.id}
              onClick={() => pickDecor(choice)}
            >
              {choice.label}
            </button>
          ))}
        </div>

        {usingPlate ? (
          <>
            <div className="field-label">底色</div>
            <PaletteSwatches
              value={block.plate.color}
              ariaPrefix="底色"
              onSelect={(color) => onChange({ plate: { ...block.plate, color } })}
            />
            <div className="slider-label">
              <span>留白</span>
              <span>{Math.round(block.plate.padding)}</span>
            </div>
            <input
              aria-label="底色留白"
              type="range"
              min={4}
              max={80}
              value={Math.min(80, Math.round(block.plate.padding))}
              onChange={(event) => onChange({ plate: { ...block.plate, padding: Number(event.target.value) } })}
            />
            <div className="slider-label">
              <span>圓角</span>
              <span>{Math.round(block.plate.radius ?? 18)}</span>
            </div>
            <input
              aria-label="底色圓角"
              type="range"
              min={0}
              max={64}
              value={Math.min(64, Math.round(block.plate.radius ?? 18))}
              onChange={(event) => onChange({ plate: { ...block.plate, radius: Number(event.target.value) } })}
            />
            <div className="slider-label">
              <span>透明度</span>
              <span>{Math.round((block.plate.opacity ?? 0.92) * 100)}%</span>
            </div>
            <input
              aria-label="底色透明度"
              type="range"
              min={15}
              max={100}
              value={Math.round((block.plate.opacity ?? 0.92) * 100)}
              onChange={(event) => onChange({ plate: { ...block.plate, opacity: Number(event.target.value) / 100 } })}
            />
          </>
        ) : null}

        {usingFrame ? (
          <>
            <div className="field-label">筆刷／外框色</div>
            <PaletteSwatches
              value={block.frame.fill}
              ariaPrefix="筆刷色"
              onSelect={(color) => onChange({ frame: { ...block.frame, fill: color } })}
            />
            <div className="slider-label">
              <span>透明度</span>
              <span>{Math.round((block.frame.opacity ?? 0.85) * 100)}%</span>
            </div>
            <input
              aria-label="筆刷透明度"
              type="range"
              min={15}
              max={100}
              value={Math.round((block.frame.opacity ?? 0.85) * 100)}
              onChange={(event) => onChange({ frame: { ...block.frame, opacity: Number(event.target.value) / 100 } })}
            />
            {geometric ? (
              <>
                <div className="slider-label">
                  <span>外框線粗</span>
                  <span>{Math.round(block.frame.strokeWidth)}</span>
                </div>
                <input
                  aria-label="外框線粗"
                  type="range"
                  min={0}
                  max={32}
                  value={Math.min(32, Math.round(block.frame.strokeWidth))}
                  onChange={(event) => onChange({ frame: { ...block.frame, strokeWidth: Number(event.target.value) } })}
                />
                {block.frame.strokeWidth > 0 ? (
                  <>
                    <div className="field-label">外框線色</div>
                    <PaletteSwatches
                      value={block.frame.stroke}
                      ariaPrefix="框線色"
                      onSelect={(color) => onChange({ frame: { ...block.frame, stroke: color } })}
                    />
                  </>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </div>

      <div className="control-card">
        <div className="section-head">
          <h3>手繪筆刷（畫喺文字後面）</h3>
          <button
            type="button"
            className={drawMode ? "pill-toggle on" : "pill-toggle"}
            aria-pressed={drawMode}
            onClick={() => onDrawModeChange(!drawMode)}
          >
            {drawMode ? "結束畫筆" : "開啟畫筆"}
          </button>
        </div>
        <p className="size-note">
          {drawMode ? "已開啟畫筆：直接喺最上面圖版用手指掃幾筆。" : "開啟後可以直接喺上面圖版自由畫螢光筆、毛筆或水彩底。"}
        </p>

        {drawMode || strokeCount > 0 ? (
          <>
            <div className="seg" role="group" aria-label="手繪筆頭">
              {BRUSH_TOOLS.map(([tool, label]) => (
                <button
                  key={tool}
                  type="button"
                  aria-pressed={brushTool === tool}
                  onClick={() => onBrushToolChange(tool)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="slider-label">
              <span>筆刷粗幼</span>
              <span>{Math.round(brushSize)}</span>
            </div>
            <input
              aria-label="手繪筆刷粗幼"
              type="range"
              min={16}
              max={160}
              value={Math.round(brushSize)}
              onChange={(event) => onBrushSizeChange(Number(event.target.value))}
            />
            <div className="slider-label">
              <span>透明度</span>
              <span>{Math.round(brushOpacity * 100)}%</span>
            </div>
            <input
              aria-label="手繪筆刷透明度"
              type="range"
              min={15}
              max={100}
              value={Math.round(brushOpacity * 100)}
              onChange={(event) => onBrushOpacityChange(Number(event.target.value) / 100)}
            />
            <PaletteSwatches value={brushColor} ariaPrefix="手繪筆色" onSelect={onBrushColorChange} />
            <div className="actions" style={{ marginTop: 10 }}>
              <button type="button" onClick={onUndoStroke} disabled={strokeCount === 0}>
                復原上一筆 ({strokeCount})
              </button>
              <button type="button" className="danger" onClick={onClearStrokes} disabled={strokeCount === 0}>
                清除筆跡
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
