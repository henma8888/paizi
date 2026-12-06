import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { measurerFor, paintCanvas } from "../drawPoster";
import { ensureFonts } from "../fonts";
import { presetById } from "../presets";
import { clamp, hitTest } from "../textLayout";
import type { CustomFont, Project } from "../types";

type PosterCanvasProps = {
  project: Project;
  customFonts: CustomFont[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
};

type Fit = { width: number; height: number; scale: number };
type FontStatus = "loading" | "ready" | "slow";

export function PosterCanvas({ project, customFonts, selectedId, onSelect, onMove }: PosterCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const [fit, setFit] = useState<Fit>({ width: 280, height: 498, scale: 280 / 1080 });
  const [fontStatus, setFontStatus] = useState<FontStatus>("loading");
  const [dragging, setDragging] = useState(false);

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
    paintCanvas(canvas, project, customFonts, { guides: true, selectedId, displayScale: fit.scale || 1 }, resolution);
  }, [project, customFonts, selectedId, fit.scale]);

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
        );
        setFontStatus(ready ? "ready" : "slow");
      });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [project, customFonts, selectedId, fit.scale]);

  function projectPoint(event: ReactPointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * project.width,
      y: ((event.clientY - rect.top) / rect.height) * project.height,
    };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    event.preventDefault();
    const point = projectPoint(event);
    const id = hitTest(
      project.blocks,
      point.x,
      point.y,
      (block) => measurerFor(block, customFonts),
      project.width,
      project.height,
      22 / (fit.scale || 1),
    );
    onSelect(id);
    if (!id) return;
    const block = project.blocks.find((item) => item.id === id);
    if (!block) return;
    dragRef.current = {
      id,
      offsetX: point.x - block.x * project.width,
      offsetY: point.y - block.y * project.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const point = projectPoint(event);
    onMove(
      drag.id,
      clamp((point.x - drag.offsetX) / project.width, -0.3, 1.3),
      clamp((point.y - drag.offsetY) / project.height, -0.3, 1.3),
    );
  }

  function endDrag() {
    dragRef.current = null;
    setDragging(false);
  }

  const preset = presetById(project.presetId);
  const transparent = project.background.mode === "transparent";
  const fontNote = fontStatus === "loading" ? " · 字型載入緊" : fontStatus === "slow" ? " · 字型未齊" : "";

  return (
    <div className="stage" ref={stageRef}>
      <div className={transparent ? "sheet transparent" : "sheet"} style={{ width: fit.width, height: fit.height }}>
        <canvas
          ref={canvasRef}
          aria-label="海報預覽，可以拖動文字"
          className={dragging ? "dragging" : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      </div>
      <p className="stage-meta">
        {preset.label} · {project.width}×{project.height}
        {transparent ? " · 透明背景" : ""}
        {fontNote}
      </p>
    </div>
  );
}
