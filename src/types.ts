export type Align = "left" | "center" | "right";

export type BackgroundMode = "solid" | "transparent";

export type TextBlock = {
  id: string;
  text: string;
  /** Alignment anchor, as a fraction of the canvas width. */
  x: number;
  /** Top of the block, as a fraction of the canvas height. */
  y: number;
  /** Maximum line width, as a fraction of the canvas width. */
  width: number;
  fontId: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  align: Align;
  lineHeight: number;
  letterSpacing: number;
  /** Clockwise degrees. */
  rotation: number;
  /** Plate directly behind the glyphs. Independent of the decorative frame. */
  plate: TextPlate;
  /** Decorative frame around the text. Independent of the plate. */
  frame: TextFrame;
  /** Optional glyph stroke. */
  outline: TextOutline;
};

export type TextPlate = {
  mode: "none" | "solid";
  color: string;
  /** Padding around the glyphs, in poster pixels. */
  padding: number;
};

export type FrameKind = "none" | "rect" | "square" | "round" | "ellipse" | "circle" | "cloud" | "brush" | "image";

export type TextFrame = {
  kind: FrameKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  imageId: string;
};

export type TextOutline = {
  width: number;
  color: string;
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
  kind: "builtin";
};

export type CustomFont = {
  id: string;
  family: string;
  label: string;
  kind: "custom";
};

export type FontChoice = BuiltinFont | CustomFont;
