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
