import { BACKGROUND_COLORS, TEXT_COLORS } from "../presets";
import type { FrameKind, TextBlock } from "../types";
import type { UserFrame } from "../frameImages";

const SHAPES: Array<[FrameKind, string]> = [
  ["none", "無"],
  ["rect", "四方"],
  ["square", "正方"],
  ["round", "圓角"],
  ["ellipse", "橢圓"],
  ["circle", "圓形"],
  ["cloud", "雲"],
  ["brush", "毛筆刷"],
];

const GEOMETRIC = new Set<FrameKind>(["rect", "square", "round", "ellipse", "circle"]);

function toColorInput(color: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#1c1915";
}

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  if (value.length < 6) return 0;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  if ([red, green, blue].some((channel) => Number.isNaN(channel))) return 0;
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
}

function backingFor(textColor: string, candidate: string): string {
  if (Math.abs(luminance(textColor) - luminance(candidate)) > 0.35) return candidate;
  return luminance(textColor) > 0.6 ? "#1c1915" : "#f6f1e7";
}

type FrameControlsProps = {
  block: TextBlock | null;
  frames: UserFrame[];
  onChange: (patch: Partial<TextBlock>) => void;
  onUpload: (file: File) => void;
  onDelete: (id: string) => void;
};

export function FrameControls({ block, frames, onChange, onUpload, onDelete }: FrameControlsProps) {
  const geometric = block ? GEOMETRIC.has(block.frame.kind) : false;
  const painted = block ? block.frame.kind === "cloud" || block.frame.kind === "brush" || geometric : false;

  return (
    <div className="frame-panel">
      {!block ? <p className="hint">先撳圖上面一段字，再改字底同外框。</p> : null}

      <section>
        <h2>字底</h2>
        <div className="seg" role="group" aria-label="字底">
          <button
            type="button"
            aria-pressed={block?.plate.mode !== "solid"}
            disabled={!block}
            onClick={() => block && onChange({ plate: { ...block.plate, mode: "none" } })}
          >
            透底
          </button>
          <button
            type="button"
            aria-pressed={block?.plate.mode === "solid"}
            disabled={!block}
            onClick={() =>
              block &&
              onChange({
                plate: { ...block.plate, mode: "solid", color: backingFor(block.color, block.plate.color) },
              })
            }
          >
            有色
          </button>
        </div>
        {block?.plate.mode === "solid" ? (
          <>
            <div className="swatches">
              {BACKGROUND_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="swatch"
                  style={{ background: color }}
                  aria-label={`字底 ${color}`}
                  aria-pressed={block.plate.color.toLowerCase() === color}
                  onClick={() => onChange({ plate: { ...block.plate, color, mode: "solid" } })}
                />
              ))}
              <label className="color-input">
                <span className="sr">自訂字底色</span>
                <input
                  type="color"
                  value={toColorInput(block.plate.color)}
                  onChange={(event) => onChange({ plate: { ...block.plate, color: event.target.value, mode: "solid" } })}
                />
              </label>
            </div>
            <div className="slider-label">
              <span>間距</span>
              <span>{Math.round(block.plate.padding)}</span>
            </div>
            <input
              aria-label="字底間距"
              type="range"
              min={0}
              max={160}
              value={Math.min(160, Math.round(block.plate.padding))}
              onChange={(event) => onChange({ plate: { ...block.plate, padding: Number(event.target.value), mode: "solid" } })}
            />
          </>
        ) : null}
      </section>

      <section>
        <h2>外框</h2>
        <p className="size-note">字底同外框可以一齊用。外框圖裝咗就留喺呢部手機。</p>
        <div className="frame-kinds" role="group" aria-label="外框">
          {SHAPES.map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              aria-pressed={block?.frame.kind === kind}
              disabled={!block}
              onClick={() =>
                block &&
                onChange({
                  frame: {
                    ...block.frame,
                    kind,
                    fill: kind === "none" ? block.frame.fill : backingFor(block.color, block.frame.fill),
                  },
                })
              }
            >
              {label}
            </button>
          ))}
          {frames.map((frame) => (
            <button
              key={frame.id}
              type="button"
              aria-pressed={block?.frame.kind === "image" && block.frame.imageId === frame.id}
              disabled={!block}
              onClick={() => block && onChange({ frame: { ...block.frame, kind: "image", imageId: frame.id } })}
            >
              {frame.label}
            </button>
          ))}
        </div>
        {painted && block ? (
          <>
            <div className="field-label">填色</div>
            <div className="swatches">
              {BACKGROUND_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="swatch"
                  style={{ background: color }}
                  aria-label={`外框填色 ${color}`}
                  aria-pressed={block.frame.fill.toLowerCase() === color}
                  onClick={() => onChange({ frame: { ...block.frame, fill: color } })}
                />
              ))}
              <label className="color-input">
                <span className="sr">自訂外框填色</span>
                <input
                  type="color"
                  value={toColorInput(block.frame.fill)}
                  onChange={(event) => onChange({ frame: { ...block.frame, fill: event.target.value } })}
                />
              </label>
            </div>
          </>
        ) : null}
        {geometric && block ? (
          <>
            <div className="field-label">線色</div>
            <div className="swatches">
              {TEXT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="swatch"
                  style={{ background: color }}
                  aria-label={`外框線色 ${color}`}
                  aria-pressed={block.frame.stroke.toLowerCase() === color}
                  onClick={() => onChange({ frame: { ...block.frame, stroke: color } })}
                />
              ))}
              <label className="color-input">
                <span className="sr">自訂外框線色</span>
                <input
                  type="color"
                  value={toColorInput(block.frame.stroke)}
                  onChange={(event) => onChange({ frame: { ...block.frame, stroke: event.target.value } })}
                />
              </label>
            </div>
            <div className="slider-label">
              <span>線粗</span>
              <span>{Math.round(block.frame.strokeWidth)}</span>
            </div>
            <input
              aria-label="外框線粗"
              type="range"
              min={0}
              max={48}
              value={Math.min(48, Math.round(block.frame.strokeWidth))}
              onChange={(event) => onChange({ frame: { ...block.frame, strokeWidth: Number(event.target.value) } })}
            />
          </>
        ) : null}
        <label className="install">
          上載外框
          <input
            type="file"
            accept="image/png,image/webp,image/svg+xml,.png,.webp,.svg"
            aria-label="上載外框"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.currentTarget.value = "";
              for (const file of files) onUpload(file);
            }}
          />
        </label>
        {frames.length > 0 ? (
          <div className="installed-list">
            {frames.map((frame) => (
              <div key={frame.id} className="installed-row">
                <span>{frame.label}</span>
                <button type="button" className="danger" aria-label={`移除 ${frame.label}`} onClick={() => onDelete(frame.id)}>
                  移除
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section>
        <h2>描邊</h2>
        <div className="slider-label">
          <span>粗幼</span>
          <span>{block ? Math.round(block.outline.width) : 0}</span>
        </div>
        <input
          aria-label="描邊粗幼"
          type="range"
          min={0}
          max={64}
          disabled={!block}
          value={block ? Math.min(64, Math.round(block.outline.width)) : 0}
          onChange={(event) => block && onChange({ outline: { ...block.outline, width: Number(event.target.value) } })}
        />
        {block && block.outline.width > 0 ? (
          <div className="swatches">
            {TEXT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className="swatch"
                style={{ background: color }}
                aria-label={`描邊 ${color}`}
                aria-pressed={block.outline.color.toLowerCase() === color}
                onClick={() => onChange({ outline: { ...block.outline, color } })}
              />
            ))}
            <label className="color-input">
              <span className="sr">自訂描邊色</span>
              <input
                type="color"
                value={toColorInput(block.outline.color)}
                onChange={(event) => onChange({ outline: { ...block.outline, color: event.target.value } })}
              />
            </label>
          </div>
        ) : (
          <p className="size-note">預設冇描邊。拉高先會見到字邊。</p>
        )}
      </section>
    </div>
  );
}
