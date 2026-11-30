import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { getBoardBounds } from '@engine/geometry.ts';
import type { BoardCard, Vec2 } from '@engine/types.ts';

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

const MIN_ZOOM = 0.22;
const MAX_ZOOM = 2.4;

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

export function useBoardCamera() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [camera, setCamera] = useState<CameraState>({ x: 0, y: 0, zoom: 0.95 });

  // Active pointers for drag-pan and touch pinch-zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const draggedDistanceRef = useRef(0);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): Vec2 => {
      const el = containerRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: camera.x + (clientX - rect.left - rect.width / 2) / camera.zoom,
        y: camera.y + (clientY - rect.top - rect.height / 2) / camera.zoom,
      };
    },
    [camera],
  );

  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    // Allow left mouse or primary touch
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      draggedDistanceRef.current = 0;
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist, zoom: camera.zoom };
    }
  }, [camera.zoom]);

  const handlePointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      draggedDistanceRef.current += Math.hypot(dx, dy);
      setCamera((c) => ({
        ...c,
        x: c.x - dx / c.zoom,
        y: c.y - dy / c.zoom,
      }));
    } else if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const scale = curDist / Math.max(10, pinchStartRef.current.dist);
      const nextZoom = clampZoom(pinchStartRef.current.zoom * scale);
      setCamera((c) => ({ ...c, zoom: nextZoom }));
    }
  }, []);

  const handlePointerUpOrCancel = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
  }, []);

  const handleWheel = useCallback((e: ReactWheelEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mouseRelX = e.clientX - rect.left - rect.width / 2;
    const mouseRelY = e.clientY - rect.top - rect.height / 2;

    const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setCamera((c) => {
      const nextZoom = clampZoom(c.zoom * zoomFactor);
      const worldX = c.x + mouseRelX / c.zoom;
      const worldY = c.y + mouseRelY / c.zoom;
      return {
        x: worldX - mouseRelX / nextZoom,
        y: worldY - mouseRelY / nextZoom,
        zoom: nextZoom,
      };
    });
  }, []);

  const zoomIn = useCallback(() => {
    setCamera((c) => ({ ...c, zoom: clampZoom(c.zoom * 1.25) }));
  }, []);

  const zoomOut = useCallback(() => {
    setCamera((c) => ({ ...c, zoom: clampZoom(c.zoom / 1.25) }));
  }, []);

  const fitBoard = useCallback((cards: BoardCard[]) => {
    const el = containerRef.current;
    const bounds = getBoardBounds(cards);
    const contentW = Math.max(240, bounds.maxX - bounds.minX + 180);
    const contentH = Math.max(240, bounds.maxY - bounds.minY + 260);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;

    if (!el) {
      setCamera({ x: cx, y: cy, zoom: 0.9 });
      return;
    }
    const rect = el.getBoundingClientRect();
    const zx = (rect.width * 0.88) / contentW;
    const zy = (rect.height * 0.72) / contentH;
    const zoom = clampZoom(Math.min(zx, zy, 1.15));
    setCamera({ x: cx, y: cy, zoom });
  }, []);

  const focusPoint = useCallback((x: number, y: number) => {
    setCamera((c) => ({ ...c, x, y }));
  }, []);

  const wasDragGesture = useCallback(() => draggedDistanceRef.current > 6, []);

  return {
    containerRef,
    camera,
    screenToWorld,
    handlePointerDown,
    handlePointerMove,
    handlePointerUpOrCancel,
    handleWheel,
    zoomIn,
    zoomOut,
    fitBoard,
    focusPoint,
    wasDragGesture,
  };
}
