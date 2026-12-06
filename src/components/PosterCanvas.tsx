import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { measurerFor, paintCanvas, type FrameImage } from "../drawPoster";
import { ensureFonts } from "../fonts";
import { presetById } from "../presets";
import {
  blockFrame,
  clamp,
  hitHandle,
  hitTest,
  scaleBlockAroundCenter,
  type HandleKind,
} from "../textLayout";
import type { CustomFont, Project, TextBlock } from "../types";

type PosterCanvasProps = {
  project: Project;
  customFonts: CustomFont[];
  frameImages: FrameImage[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onCommit: (id: string, block: TextBlock) => void;
};

type Fit = { width: number; height: number; scale: number };
type FontStatus = "loading" | "ready" | "slow";
type Point = { x: number; y: number };

type Gesture =
  | { kind: "move"; id: string; offsetX: number; offsetY: number }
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

export function PosterCanvas({ project, customFonts, frameImages, selectedId, onSelect, onCommit }: PosterCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const pointersRef = useRef(new Map<number, Point>());
  const fitRef = useRef<Fit>({ width: 280, height: 498, scale: 280 / 1080 });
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
      const availableWidth = Math.max(40, stage.clientWidth - padX);
      const availableHeight = Math.max(40, stage.clientHeight - padY - 18);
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
    const resolution = Math.min(1, (fit.scale || 1) * (window.devicePixelRatio || 1));
    paintCanvas(canvas, project, customFonts, { guides: true, selectedId, displayScale: fit.scale || 1 }, resolution, frameImages);
  }, [project, customFonts, frameImages, selectedId, fit.scale]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void ensureFonts(project, customFonts).then((ready) => {
        if (cancelled || !canvasRef.current) return;
        const resolution = Math.min(1, (fit.scale || 1) * (window.devicePixelRatio || 1));
        paintCanvas(
          canvasRef.current,
          project,
          customFonts,
          { guides: true, selectedId, displayScale: fit.scale || 1 },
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
  }, [project, customFonts, frameImages, selectedId, fit.scale]);

  function projectPoint(event: ReactPointerEvent<HTMLCanvasElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * project.width,
      y: ((event.clientY - rect.top) / rect.height) * project.height,
    };
  }

  function selectedBlock(): TextBlock | undefined {
    return project.blocks.find((block) => block.id === selectedId);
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

    if (pointersRef.current.size >= 2 && selectedId) {
      const block = selectedBlock();
      const points = [...pointersRef.current.values()];
      if (block && points.length >= 2) {
        const frame = blockFrame(measurerFor(block, customFonts), block, project.width, project.height);
        gestureRef.current = {
          kind: "pinch",
          id: block.id,
          block,
          centerX: frame.centerX,
          centerY: frame.centerY,
          startDistance: Math.max(1, Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)),
          startAngle: Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x),
        };
        setDragging(true);
      }
      return;
    }

    const current = selectedBlock();
    const handle: HandleKind | null = current
      ? hitHandle(point.x, point.y, current, measurerFor(current, customFonts), project.width, project.height, displayScale)
      : null;
    if (current && handle) {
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

    const id = hitTest(
      project.blocks,
      point.x,
      point.y,
      (block) => measurerFor(block, customFonts),
      project.width,
      project.height,
      16 / displayScale,
    );
    onSelect(id);
    if (!id) {
      gestureRef.current = null;
      return;
    }
    const block = project.blocks.find((item) => item.id === id);
    if (!block) return;
    gestureRef.current = {
      kind: "move",
      id,
      offsetX: point.x - block.x * project.width,
      offsetY: point.y - block.y * project.height,
    };
    setDragging(true);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!pointersRef.current.has(event.pointerId)) return;
    const point = projectPoint(event);
    pointersRef.current.set(event.pointerId, point);
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.kind === "pinch") {
      const points = [...pointersRef.current.values()];
      if (points.length < 2) return;
      const distance = Math.max(1, Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y));
      const angle = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
      applyScale(gesture, distance / gesture.startDistance, gesture.block.rotation + ((angle - gesture.startAngle) * 180) / Math.PI);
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

  const preset = presetById(project.presetId);
  const transparent = project.background.mode === "transparent";
  const fontNote = fontStatus === "loading" ? " · 字型載入緊" : fontStatus === "slow" ? " · 字型未齊" : "";
  const sizeLabel = preset ? `${preset.label} · ${project.width}×${project.height} px` : `自訂 · ${project.width}×${project.height} px`;
  const paper = preset?.millimetres ? ` · ${preset.millimetres.width}×${preset.millimetres.height} mm` : "";

  return (
    <div className="stage" ref={stageRef}>
      <div className={transparent ? "sheet transparent" : "sheet"} style={{ width: fit.width, height: fit.height }}>
        <canvas
          ref={canvasRef}
          aria-label="海報預覽。拖動搬位，角位拉大拉細，圓點自由旋轉"
          className={dragging ? "dragging" : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>
      <p className="stage-meta">
        {sizeLabel}
        {paper}
        {transparent ? " · 透明背景" : ""}
        {fontNote}
      </p>
    </div>
  );
}
