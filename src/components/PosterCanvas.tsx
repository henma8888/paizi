import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { measurerFor, paintCanvas, type FrameImage } from "../drawPoster";
import { ensureFonts } from "../fonts";
import { createId } from "../project";
import {
  blockFrame,
  clamp,
  hitHandle,
  scaleBlockAroundCenter,
  type HandleKind,
} from "../textLayout";
import type { BrushStroke, BrushTool, CustomFont, PreviewBackdrop, Project, TextBlock } from "../types";

type PosterCanvasProps = {
  project: Project;
  customFonts: CustomFont[];
  frameImages?: FrameImage[];
  selectedId: string | null;
  backdrop: PreviewBackdrop;
  onBackdropChange: (next: PreviewBackdrop) => void;
  drawMode: boolean;
  brushTool: BrushTool;
  brushColor: string;
  brushSize: number;
  brushOpacity: number;
  onSelect: (id: string | null) => void;
  onCommit: (id: string, block: TextBlock) => void;
};

type Fit = { width: number; height: number; scale: number };
type FontStatus = "loading" | "ready" | "slow";
type Point = { x: number; y: number };

type Gesture =
  | { kind: "move"; id: string; offsetX: number; offsetY: number }
  | { kind: "draw"; id: string; strokeId: string }
  | {
      kind: "scale";
      id: string;
      block: TextBlock;
      centerX: number;
      centerY: number;
      startDistance: number;
    }
  | { kind: "rotate"; id: string; block: TextBlock; centerX: number; centerY: number; startAngle: number }
  | {
      kind: "pinch";
      id: string;
      block: TextBlock;
      centerX: number;
      centerY: number;
      startDistance: number;
      startAngle: number;
    };

const BACKDROPS: Array<[PreviewBackdrop, string]> = [
  ["transparent", "透底"],
  ["light", "淺紙"],
  ["dark", "深色"],
  ["story", "實景"],
];

export function PosterCanvas({
  project,
  customFonts,
  frameImages = [],
  selectedId,
  backdrop,
  onBackdropChange,
  drawMode,
  brushTool,
  brushColor,
  brushSize,
  brushOpacity,
  onSelect,
  onCommit,
}: PosterCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const pointersRef = useRef(new Map<number, Point>());
  const fitRef = useRef<Fit>({ width: 320, height: 240, scale: 320 / 1080 });
  const [fit, setFit] = useState<Fit>(fitRef.current);
  const [fontStatus, setFontStatus] = useState<FontStatus>("loading");
  const [dragging, setDragging] = useState(false);
  fitRef.current = fit;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const styles = getComputedStyle(stage);
      const padX = Number.parseFloat(styles.paddingLeft) + Number.parseFloat(styles.paddingRight);
      const padY = Number.parseFloat(styles.paddingTop) + Number.parseFloat(styles.paddingBottom);
      const availableWidth = Math.max(80, stage.clientWidth - padX);
      const availableHeight = Math.max(80, stage.clientHeight - padY - 26);
      // Display a friendly sticker canvas aspect (4:3 on mobile, portrait-ish on desktop) while keeping full project precision.
      const scale = Math.min(availableWidth / project.width, availableHeight / project.height);
      setFit({
        width: Math.max(1, Math.floor(project.width * scale)),
        height: Math.max(1, Math.floor(project.height * scale)),
        scale,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [project.width, project.height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const resolution = Math.min(1.5, (fit.scale || 1) * dpr);
    paintCanvas(
      canvas,
      project,
      customFonts,
      { guides: !drawMode, selectedId, displayScale: fit.scale || 1 },
      resolution,
      frameImages,
    );
  }, [project, customFonts, frameImages, selectedId, fit.scale, drawMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void ensureFonts(project, customFonts).then((ready) => {
        if (cancelled || !canvasRef.current) return;
        const dpr = window.devicePixelRatio || 1;
        const resolution = Math.min(1.5, (fit.scale || 1) * dpr);
        paintCanvas(
          canvasRef.current,
          project,
          customFonts,
          { guides: !drawMode, selectedId, displayScale: fit.scale || 1 },
          resolution,
          frameImages,
        );
        setFontStatus(ready ? "ready" : "slow");
      });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [project, customFonts, frameImages, selectedId, fit.scale, drawMode]);

  function projectPoint(event: ReactPointerEvent<HTMLCanvasElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * project.width,
      y: ((event.clientY - rect.top) / rect.height) * project.height,
    };
  }

  function activeBlock(): TextBlock | undefined {
    return project.blocks.find((block) => block.id === selectedId) ?? project.blocks[0];
  }

  function applyScale(gesture: Extract<Gesture, { kind: "scale" | "pinch" }>, ratio: number, rotation?: number) {
    const scaled = scaleBlockAroundCenter(
      gesture.block,
      ratio,
      (block) => measurerFor(block, customFonts),
      project.width,
      project.height,
    );
    onCommit(gesture.id, rotation === undefined ? scaled : { ...scaled, rotation });
  }

  function onPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    event.preventDefault();
    const point = projectPoint(event);
    pointersRef.current.set(event.pointerId, point);
    event.currentTarget.setPointerCapture(event.pointerId);
    const displayScale = fitRef.current.scale || 1;
    const current = activeBlock();
    if (!current) return;

    if (drawMode) {
      const strokeId = createId();
      const normalized = { x: point.x / project.width, y: point.y / project.height };
      const stroke: BrushStroke = {
        id: strokeId,
        tool: brushTool,
        color: brushColor,
        size: brushSize,
        opacity: brushOpacity,
        points: [normalized],
      };
      gestureRef.current = { kind: "draw", id: current.id, strokeId };
      onCommit(current.id, { ...current, strokes: [...(current.strokes ?? []), stroke] });
      setDragging(true);
      return;
    }

    onSelect(current.id);

    if (pointersRef.current.size >= 2) {
      const points = [...pointersRef.current.values()];
      if (points.length >= 2) {
        const frame = blockFrame(measurerFor(current, customFonts), current, project.width, project.height);
        gestureRef.current = {
          kind: "pinch",
          id: current.id,
          block: current,
          centerX: frame.centerX,
          centerY: frame.centerY,
          startDistance: Math.max(1, Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)),
          startAngle: Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x),
        };
        setDragging(true);
      }
      return;
    }

    const handle: HandleKind | null = hitHandle(
      point.x,
      point.y,
      current,
      measurerFor(current, customFonts),
      project.width,
      project.height,
      displayScale,
    );
    if (handle) {
      const frame = blockFrame(measurerFor(current, customFonts), current, project.width, project.height);
      gestureRef.current =
        handle === "rotate"
          ? {
              kind: "rotate",
              id: current.id,
              block: current,
              centerX: frame.centerX,
              centerY: frame.centerY,
              startAngle: Math.atan2(point.y - frame.centerY, point.x - frame.centerX),
            }
          : {
              kind: "scale",
              id: current.id,
              block: current,
              centerX: frame.centerX,
              centerY: frame.centerY,
              startDistance: Math.max(1, Math.hypot(point.x - frame.centerX, point.y - frame.centerY)),
            };
      setDragging(true);
      return;
    }

    gestureRef.current = {
      kind: "move",
      id: current.id,
      offsetX: point.x - current.x * project.width,
      offsetY: point.y - current.y * project.height,
    };
    setDragging(true);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!pointersRef.current.has(event.pointerId)) return;
    const point = projectPoint(event);
    pointersRef.current.set(event.pointerId, point);
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.kind === "draw") {
      const block = project.blocks.find((item) => item.id === gesture.id);
      if (!block) return;
      const strokes = block.strokes ?? [];
      const target = strokes.find((item) => item.id === gesture.strokeId);
      if (!target) return;
      const nx = point.x / project.width;
      const ny = point.y / project.height;
      const prev = target.points[target.points.length - 1];
      if (prev && Math.hypot((nx - prev.x) * project.width, (ny - prev.y) * project.height) < 4) return;
      onCommit(gesture.id, {
        ...block,
        strokes: strokes.map((item) =>
          item.id === gesture.strokeId ? { ...item, points: [...item.points, { x: nx, y: ny }] } : item,
        ),
      });
      return;
    }

    if (gesture.kind === "pinch") {
      const points = [...pointersRef.current.values()];
      if (points.length < 2) return;
      const distance = Math.max(1, Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y));
      const angle = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
      applyScale(
        gesture,
        distance / gesture.startDistance,
        gesture.block.rotation + ((angle - gesture.startAngle) * 180) / Math.PI,
      );
      return;
    }

    if (gesture.kind === "move") {
      const block = project.blocks.find((item) => item.id === gesture.id);
      if (!block) return;
      onCommit(gesture.id, {
        ...block,
        x: clamp((point.x - gesture.offsetX) / project.width, -0.3, 1.3),
        y: clamp((point.y - gesture.offsetY) / project.height, -0.3, 1.3),
      });
      return;
    }

    if (gesture.kind === "scale") {
      const distance = Math.max(1, Math.hypot(point.x - gesture.centerX, point.y - gesture.centerY));
      applyScale(gesture, distance / gesture.startDistance);
      return;
    }

    const angle = Math.atan2(point.y - gesture.centerY, point.x - gesture.centerX);
    onCommit(gesture.id, {
      ...gesture.block,
      rotation: gesture.block.rotation + ((angle - gesture.startAngle) * 180) / Math.PI,
    });
  }

  function onPointerUp(event: ReactPointerEvent<HTMLCanvasElement>) {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size === 0) {
      gestureRef.current = null;
      setDragging(false);
      return;
    }
    if (gestureRef.current?.kind === "pinch") {
      gestureRef.current = null;
      setDragging(false);
    }
  }

  const fontNote = fontStatus === "loading" ? "字型載入中…" : fontStatus === "slow" ? "部分字型載入較慢" : "";

  return (
    <div className="stage" ref={stageRef}>
      <div className={`sheet backdrop-${backdrop}`} style={{ width: fit.width, height: fit.height }}>
        <canvas
          ref={canvasRef}
          aria-label={drawMode ? "手繪筆刷畫板。直接用手指或滑鼠喺文字後面畫筆觸" : "貼紙預覽。拖動搬位，拉角位大細，拉圓點旋轉"}
          className={drawMode ? "drawing" : dragging ? "dragging" : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>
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
        <span className="stage-note">
          {drawMode ? "畫筆模式：直接喺上面掃" : fontNote || "去背匯出 · 2× 高清"}
        </span>
      </div>
    </div>
  );
}
