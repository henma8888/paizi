export type Align = "left" | "center" | "right";

export type TextDirection = "horizontal" | "vertical";

export type BackgroundMode = "solid" | "transparent";

export type PreviewBackdrop = "transparent" | "light" | "dark" | "story";

export type TextPlateMode = "none" | "solid" | "lines";

export type TextPlate = {
  mode: TextPlateMode;
  color: string;
  /** Padding around the glyphs, in canvas pixels. */
  padding: number;
  /** Corner radius in canvas pixels. */
  radius?: number;
  /** Opacity from 0.1 to 1. */
  opacity?: number;
};

export type FrameKind =
  | "none"
  | "highlighter"
  | "brush"
  | "watercolor"
  | "tape"
  | "round"
  | "rect"
  | "square"
  | "ellipse"
  | "circle"
  | "cloud"
  | "image";

export type TextFrame = {
  kind: FrameKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  imageId: string;
  /** Opacity from 0.1 to 1 for painted/brush frames. */
  opacity?: number;
};

export type TextOutline = {
  width: number;
  color: string;
};

export type ShadowPreset = "none" | "soft" | "hard" | "glow";

export type TextShadow = {
  preset: ShadowPreset;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
  opacity: number;
};

export type BrushTool = "highlighter" | "calligraphy" | "watercolor";

export type BrushStroke = {
  id: string;
  tool: BrushTool;
  color: string;
  size: number;
  opacity: number;
  /** Normalized canvas coordinates (0..1). */
  points: Array<{ x: number; y: number }>;
};

export type TextBlock = {
  id: string;
  text: string;
  /** Alignment anchor, as a fraction of the canvas width. */
  x: number;
  /** Top of the block, as a fraction of the canvas height. */
  y: number;
  /** Maximum line width (or column height in vertical mode), as a fraction of canvas width/height. */
  width: number;
  fontId: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  opacity?: number;
  align: Align;
  direction?: TextDirection;
  lineHeight: number;
  letterSpacing: number;
  /** Clockwise degrees. */
  rotation: number;
  /** Plate directly behind the glyphs. Independent of the decorative frame. */
  plate: TextPlate;
  /** Decorative frame or brush behind the text. Independent of the plate. */
  frame: TextFrame;
  /** Optional glyph stroke. */
  outline: TextOutline;
  /** Optional drop shadow or glow. */
  shadow?: TextShadow;
  /** Freehand brush strokes drawn behind the text. */
  strokes?: BrushStroke[];
};

export type Project = {
  version: 1;
  presetId: string;
  width: number;
  height: number;
  background: {
    mode: BackgroundMode;
    color: string;
  };
  blocks: TextBlock[];
};

export type BuiltinFont = {
  id: string;
  family: string;
  label: string;
  tag?: string;
  kind: "builtin";
};

export type CustomFont = {
  id: string;
  family: string;
  label: string;
  kind: "custom";
};

export type FontChoice = BuiltinFont | CustomFont;

export type StickerStyleSnapshot = {
  fontId: string;
  fontWeight: number;
  color: string;
  opacity: number;
  align: Align;
  direction: TextDirection;
  lineHeight: number;
  letterSpacing: number;
  plate: TextPlate;
  frame: TextFrame;
  outline: TextOutline;
  shadow: TextShadow;
};

export type SavedStyle = {
  id: string;
  label: string;
  builtin?: boolean;
  style: StickerStyleSnapshot;
};
