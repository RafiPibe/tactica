import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { Eye, EyeOff, LocateFixed, Maximize2, Minus, Plus, Sparkles } from 'lucide-react';
import {
  computeScores,
  isIsolatedRectValid,
  TABLE_BOUNDS_HALF_H,
  TABLE_BOUNDS_HALF_W,
} from '@engine/rules.ts';
import {
  COLOR_PALETTE,
  type BoardCard,
  type LegalPlacement,
  type MoveIntent,
  type RoomSettings,
  type Vec2,
} from '@engine/types.ts';
import type { LobbyPlayer } from '@/lib/transport';
import { useBoardCamera } from '@/hooks/useBoardCamera';
import { TactaCardSvg } from './TactaCardSvg';

interface GameBoardProps {
  boardCards: BoardCard[];
  players: LobbyPlayer[];
  myPlayer: LobbyPlayer | null;
  settings: RoomSettings;
  isMyTurn: boolean;
  selectedCardId: string | null;
  selectedChoice: 'top' | 'bottom';
  flipped: boolean;
  legalPlacements: LegalPlacement[];
  isIsolatedMode: boolean;
  lockedTargetKey: string | null;
  variantIdx: number;
  isolatedRotationDeg: number;
  highlightDotsMode: boolean;
  showHints: boolean;
  onToggleHints: () => void;
  onSelectTarget: (targetBoardCardId: string, targetShapeId: string) => void;
  onConfirmPlacement: (intent: MoveIntent) => void;
  onClearLocked: () => void;
}

export function GameBoard({
  boardCards,
  players,
  myPlayer,
  settings,
  isMyTurn,
  selectedCardId,
  selectedChoice,
  flipped,
  legalPlacements,
  isIsolatedMode,
  lockedTargetKey,
  variantIdx,
  isolatedRotationDeg,
  highlightDotsMode,
  showHints,
  onToggleHints,
  onSelectTarget,
  onConfirmPlacement,
  onClearLocked,
}: GameBoardProps) {
  const {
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
  } = useBoardCamera();

  const [hoveredTargetKey, setHoveredTargetKey] = useState<string | null>(null);
  const [cursorWorld, setCursorWorld] = useState<Vec2 | null>(null);
  const [lockedIsolatedPos, setLockedIsolatedPos] = useState<Vec2 | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 1000, height: 700 });

  // Track container dimensions cleanly for crisp SVG viewBox mapping
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  // Clear isolated draft when mode exits or card changes
  useEffect(() => {
    setLockedIsolatedPos(null);
    setHoveredTargetKey(null);
  }, [selectedCardId, isIsolatedMode, boardCards.length]);

  const sortedBoard = useMemo(
    () => [...boardCards].sort((a, b) => a.zIndex - b.zIndex),
    [boardCards],
  );
  const maxZIndex = sortedBoard.length > 0 ? sortedBoard[sortedBoard.length - 1].zIndex : 0;

  // Group legal placements by "boardCardId:shapeId"
  const placementsByTargetKey = useMemo(() => {
    const map = new Map<string, LegalPlacement[]>();
    for (const p of legalPlacements) {
      const key = `${p.targetBoardCardId}:${p.targetShapeId}`;
      const list = map.get(key);
      if (list) {
        list.push(p);
      } else {
        map.set(key, [p]);
      }
    }
    return map;
  }, [legalPlacements]);

  // Legal target shape IDs per boardCardId
  const legalShapeIdsByCard = useMemo(() => {
    const map = new Map<string, Set<string>>();
    if (!isMyTurn || isIsolatedMode) return map;
    for (const p of legalPlacements) {
      let set = map.get(p.targetBoardCardId);
      if (!set) {
        set = new Set<string>();
        map.set(p.targetBoardCardId, set);
      }
      set.add(p.targetShapeId);
    }
    return map;
  }, [isMyTurn, isIsolatedMode, legalPlacements]);

  // Active preview placement (locked takes precedence over hovered)
  const activePreview: LegalPlacement | null = useMemo(() => {
    if (!isMyTurn || isIsolatedMode) return null;
    if (lockedTargetKey) {
      const list = placementsByTargetKey.get(lockedTargetKey);
      if (list && list.length > 0) {
        return list[variantIdx % list.length];
      }
    }
    if (hoveredTargetKey) {
      const list = placementsByTargetKey.get(hoveredTargetKey);
      if (list && list.length > 0) {
        return list[0];
      }
    }
    return null;
  }, [isMyTurn, isIsolatedMode, lockedTargetKey, hoveredTargetKey, placementsByTargetKey, variantIdx]);

  // Isolated mode preview
  const isolatedPreviewPos = isIsolatedMode ? lockedIsolatedPos ?? cursorWorld : null;
  const isIsolatedValid = useMemo(() => {
    if (!isolatedPreviewPos || !isIsolatedMode) return false;
    return isIsolatedRectValid(
      boardCards,
      isolatedPreviewPos.x,
      isolatedPreviewPos.y,
      isolatedRotationDeg,
      settings,
    );
  }, [isolatedPreviewPos, isIsolatedMode, boardCards, isolatedRotationDeg, settings]);

  // Live score delta badge for active preview
  const scoreDeltaTags = useMemo(() => {
    if (!activePreview || !myPlayer) return [];
    const before = computeScores(boardCards).byPlayer;
    const simulated: BoardCard[] = [
      ...boardCards,
      {
        id: '__preview__',
        zIndex: maxZIndex + 1,
        ownerId: myPlayer.id,
        color: myPlayer.color,
        cardDefId: activePreview.cardDefId,
        x: activePreview.x,
        y: activePreview.y,
        rotationDeg: activePreview.rotationDeg,
        flipped: activePreview.flipped,
      },
    ];
    const after = computeScores(simulated).byPlayer;
    const tags: Array<{ label: string; delta: number; hex: string }> = [];

    const myDelta = (after[myPlayer.id] ?? 0) - (before[myPlayer.id] ?? 0);
    tags.push({
      label: 'You',
      delta: myDelta,
      hex: COLOR_PALETTE[myPlayer.color].hex,
    });

    for (const p of players) {
      if (p.id === myPlayer.id) continue;
      const d = (after[p.id] ?? 0) - (before[p.id] ?? 0);
      if (d !== 0) {
        tags.push({
          label: p.displayName,
          delta: d,
          hex: COLOR_PALETTE[p.color].hex,
        });
      }
    }
    return tags;
  }, [activePreview, myPlayer, boardCards, maxZIndex, players]);

  // Visible dots set for end-game inspection
  const visibleDotKeySet = useMemo(() => {
    if (!highlightDotsMode) return undefined;
    const summary = computeScores(boardCards);
    const set = new Set<string>();
    for (const dot of summary.dots) {
      if (dot.visible) {
        set.add(`${dot.boardCardId}:${dot.shapeId}:${dot.dotIndex}`);
      }
    }
    return set;
  }, [highlightDotsMode, boardCards]);

  const viewBoxW = viewportSize.width / camera.zoom;
  const viewBoxH = viewportSize.height / camera.zoom;
  const viewBox = `${camera.x - viewBoxW / 2} ${camera.y - viewBoxH / 2} ${viewBoxW} ${viewBoxH}`;

  const handleCanvasClick = (e: MouseEvent<HTMLDivElement>) => {
    if (wasDragGesture()) return;
    if (isIsolatedMode && isMyTurn && selectedCardId) {
      const pt = screenToWorld(e.clientX, e.clientY);
      if (
        isIsolatedRectValid(boardCards, pt.x, pt.y, isolatedRotationDeg, settings)
      ) {
        if (
          lockedIsolatedPos &&
          Math.hypot(lockedIsolatedPos.x - pt.x, lockedIsolatedPos.y - pt.y) < 35
        ) {
          onConfirmPlacement({
            type: 'isolated',
            cardChoice: selectedChoice,
            flipped,
            x: lockedIsolatedPos.x,
            y: lockedIsolatedPos.y,
            rotationDeg: isolatedRotationDeg,
          });
        } else {
          setLockedIsolatedPos(pt);
        }
      }
      return;
    }

    if (lockedTargetKey) {
      onClearLocked();
    }
  };

  return (
    <div
      ref={containerRef}
      className="tacta-grid-bg relative h-full w-full select-none overflow-hidden touch-none"
      onPointerDown={handlePointerDown}
      onPointerMove={(e) => {
        handlePointerMove(e);
        if (isIsolatedMode && isMyTurn) {
          setCursorWorld(screenToWorld(e.clientX, e.clientY));
        }
      }}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onWheel={handleWheel}
      onClick={handleCanvasClick}
    >
      <svg
        className="h-full w-full"
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Optional bounded tabletop surface boundary */}
        {settings.tableMode === 'bounded' && (
          <g pointerEvents="none">
            <rect
              x={-TABLE_BOUNDS_HALF_W}
              y={-TABLE_BOUNDS_HALF_H}
              width={TABLE_BOUNDS_HALF_W * 2}
              height={TABLE_BOUNDS_HALF_H * 2}
              rx={16}
              fill="rgba(15, 23, 42, 0.25)"
              stroke="rgba(56, 189, 248, 0.35)"
              strokeWidth={2.5}
              strokeDasharray="10 6"
            />
            <text
              x={-TABLE_BOUNDS_HALF_W + 14}
              y={-TABLE_BOUNDS_HALF_H + 22}
              fill="rgba(148, 163, 184, 0.55)"
              fontSize={12}
              fontWeight={600}
            >
              BOUNDED TABLE AREA
            </text>
          </g>
        )}

        {/* Placed board cards ordered strictly by zIndex */}
        {sortedBoard.map((card) => {
          const legalSet = legalShapeIdsByCard.get(card.id);
          const lockedParts = lockedTargetKey?.split(':');
          const lockedShapeHere =
            lockedParts && lockedParts[0] === card.id ? lockedParts[1] : null;
          const hoveredParts = hoveredTargetKey?.split(':');
          const hoveredShapeHere =
            hoveredParts && hoveredParts[0] === card.id ? hoveredParts[1] : null;

          return (
            <TactaCardSvg
              key={card.id}
              boardCardId={card.id}
              cardDefId={card.cardDefId}
              color={card.color}
              x={card.x}
              y={card.y}
              rotationDeg={card.rotationDeg}
              flipped={card.flipped}
              isLastPlayed={maxZIndex > 0 && card.zIndex === maxZIndex}
              legalTargetShapeIds={legalSet}
              hoveredTargetShapeId={hoveredShapeHere}
              lockedTargetShapeId={lockedShapeHere}
              showHints={showHints}
              highlightDotsMode={highlightDotsMode}
              visibleDotKeySet={visibleDotKeySet}
              onShapeHover={
                legalSet
                  ? (shapeId) => {
                      setHoveredTargetKey(shapeId ? `${card.id}:${shapeId}` : null);
                    }
                  : undefined
              }
              onShapeClick={
                legalSet
                  ? (shapeId, ev) => {
                      if (wasDragGesture()) return;
                      ev.stopPropagation();
                      onSelectTarget(card.id, shapeId);
                    }
                  : undefined
              }
            />
          );
        })}

        {/* Ghost preview for connected snap */}
        {activePreview && myPlayer && (
          <g
            className={lockedTargetKey ? 'cursor-pointer' : 'pointer-events-none'}
            onClick={(e) => {
              if (!lockedTargetKey || wasDragGesture()) return;
              e.stopPropagation();
              onConfirmPlacement(activePreview.intent);
            }}
          >
            <TactaCardSvg
              cardDefId={activePreview.cardDefId}
              color={myPlayer.color}
              x={activePreview.x}
              y={activePreview.y}
              rotationDeg={activePreview.rotationDeg}
              flipped={activePreview.flipped}
              isGhost
              showShadow={false}
            />
          </g>
        )}

        {/* Ghost preview for isolated placement fallback */}
        {isIsolatedMode && isMyTurn && selectedCardId && myPlayer && isolatedPreviewPos && (
          <g
            className={lockedIsolatedPos && isIsolatedValid ? 'cursor-pointer' : 'pointer-events-none'}
            onClick={(e) => {
              if (!lockedIsolatedPos || !isIsolatedValid || wasDragGesture()) return;
              e.stopPropagation();
              onConfirmPlacement({
                type: 'isolated',
                cardChoice: selectedChoice,
                flipped,
                x: lockedIsolatedPos.x,
                y: lockedIsolatedPos.y,
                rotationDeg: isolatedRotationDeg,
              });
            }}
          >
            <TactaCardSvg
              cardDefId={selectedCardId}
              color={myPlayer.color}
              x={isolatedPreviewPos.x}
              y={isolatedPreviewPos.y}
              rotationDeg={isolatedRotationDeg}
              flipped={flipped}
              isGhost
              isInvalidGhost={!isIsolatedValid}
              showShadow={false}
            />
          </g>
        )}
      </svg>

      {/* Floating Score Delta Preview Banner */}
      {activePreview && scoreDeltaTags.length > 0 && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-20 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-full border border-slate-700/80 bg-[#0d1018]/90 px-3.5 py-1.5 text-xs shadow-xl backdrop-blur-md">
          {scoreDeltaTags.map((t, idx) => (
            <span key={idx} className="flex items-center gap-1.5 font-semibold">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: t.hex }}
              />
              <span className="text-slate-300">{t.label}:</span>
              <span className={t.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {t.delta >= 0 ? `+${t.delta}` : t.delta}
              </span>
            </span>
          ))}
          {lockedTargetKey && (
            <span className="ml-1 border-l border-slate-700 pl-2 text-[11px] text-cyan-300">
              Click ghost or press Enter to place
            </span>
          )}
        </div>
      )}

      {/* Isolated Fallback Banner */}
      {isIsolatedMode && isMyTurn && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-full border border-amber-500/40 bg-amber-950/85 px-4 py-1.5 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md">
          No legal shape connections exist for this card — click open space to place isolated (R to rotate)
        </div>
      )}

      {/* Floating Camera & Hints Controls */}
      <div
        className="absolute right-3 top-20 z-20 flex flex-col gap-1.5 rounded-xl border border-slate-800 bg-[#0d1018]/85 p-1.5 shadow-xl backdrop-blur-md"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={zoomIn}
          title="Zoom In"
          className="rounded-lg p-2 text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={zoomOut}
          title="Zoom Out"
          className="rounded-lg p-2 text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => fitBoard(boardCards)}
          title="Fit Board"
          className="rounded-lg p-2 text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        {sortedBoard.length > 1 && (
          <button
            type="button"
            onClick={() => {
              const last = sortedBoard[sortedBoard.length - 1];
              focusPoint(last.x, last.y);
            }}
            title="Center Last Move"
            className="rounded-lg p-2 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <LocateFixed className="h-4 w-4" />
          </button>
        )}
        <div className="my-0.5 h-px bg-slate-800" />
        <button
          type="button"
          onClick={onToggleHints}
          title={showHints ? 'Hide Snap Hints' : 'Show Snap Hints'}
          className={`rounded-lg p-2 transition ${
            showHints
              ? 'bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30'
              : 'text-slate-400 hover:bg-slate-800 hover:text-white'
          }`}
        >
          {showHints ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        </button>
      </div>

      {/* Confirm isolated button when isolated spot is locked */}
      {isIsolatedMode && isMyTurn && lockedIsolatedPos && isIsolatedValid && (
        <div
          className="absolute bottom-44 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-slate-700 bg-[#0f1320]/95 px-3 py-2 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <Sparkles className="h-4 w-4 text-amber-400" />
          <button
            type="button"
            onClick={() =>
              onConfirmPlacement({
                type: 'isolated',
                cardChoice: selectedChoice,
                flipped,
                x: lockedIsolatedPos.x,
                y: lockedIsolatedPos.y,
                rotationDeg: isolatedRotationDeg,
              })
            }
            className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            Place Isolated Card
          </button>
          <button
            type="button"
            onClick={() => setLockedIsolatedPos(null)}
            className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
