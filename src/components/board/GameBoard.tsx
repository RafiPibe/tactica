import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Eye, EyeOff, LocateFixed, Maximize2, Minus, Plus, Volume2, VolumeX } from 'lucide-react';
import { isMuted, setMuted } from '@/lib/sound';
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
import { cardColorOf } from '@engine/modes.ts';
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
  /** True while a hand card is being dragged over the table. */
  dragging: boolean;
  /** Snap target ("boardCardId:shapeId") under the dragged card, or null when it's floating free. */
  onDragTarget: (targetKey: string | null) => void;
  /** Pointer released: the move to play, or null to send the card back to the hand. */
  onDrop: (intent: MoveIntent | null) => void;
}

// How close (world units) the dragged card's centre must get to a legal spot to snap into it.
const SNAP_RADIUS = 80;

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
  dragging,
  onDragTarget,
  onDrop,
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

  const [dragWorld, setDragWorld] = useState<Vec2 | null>(null);
  const [muted, setMutedState] = useState(isMuted);

  // Isolated mode preview
  const isolatedPreviewPos = isIsolatedMode
    ? dragging
      ? dragWorld
      : lockedIsolatedPos ?? cursorWorld
    : null;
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

  // Latest values for the window drag listeners without re-subscribing every frame
  const dropRef = useRef<{ intent: MoveIntent | null }>({ intent: null });
  dropRef.current.intent = isIsolatedMode
    ? isIsolatedValid && dragWorld
      ? {
          type: 'isolated',
          cardChoice: selectedChoice,
          flipped,
          x: dragWorld.x,
          y: dragWorld.y,
          rotationDeg: isolatedRotationDeg,
        }
      : null
    : activePreview?.intent ?? null;

  useEffect(() => {
    if (!dragging) {
      setDragWorld(null);
      return;
    }
    let lastKey: string | null = null;
    const move = (e: PointerEvent) => {
      // On touch, hold the card above the fingertip so you can see where it's going
      const lift = e.pointerType === 'touch' ? 70 : 0;
      const pt = screenToWorld(e.clientX, e.clientY - lift);
      setDragWorld(pt);
      if (isIsolatedMode) return;
      let best: LegalPlacement | null = null;
      let bestDist = SNAP_RADIUS;
      for (const p of legalPlacements) {
        const d = Math.hypot(p.x - pt.x, p.y - pt.y);
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      }
      const key = best ? `${best.targetBoardCardId}:${best.targetShapeId}` : null;
      if (key !== lastKey) {
        lastKey = key;
        onDragTarget(key);
      }
    };
    const up = () => onDrop(dropRef.current.intent);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [dragging, screenToWorld, isIsolatedMode, legalPlacements, onDragTarget, onDrop]);

  // Live score delta badge for active preview
  const scoreDeltaTags = useMemo(() => {
    if (!activePreview || !myPlayer) return [];
    const before = computeScores(boardCards).byColor;
    const simulated: BoardCard[] = [
      ...boardCards,
      {
        id: '__preview__',
        zIndex: maxZIndex + 1,
        ownerId: myPlayer.id,
        color: cardColorOf(activePreview.cardDefId, myPlayer.color),
        cardDefId: activePreview.cardDefId,
        x: activePreview.x,
        y: activePreview.y,
        rotationDeg: activePreview.rotationDeg,
        flipped: activePreview.flipped,
      },
    ];
    const after = computeScores(simulated).byColor;
    const tags: Array<{ label: string; delta: number; hex: string }> = [];

    tags.push({
      label: 'You',
      delta: after[myPlayer.color] - before[myPlayer.color],
      hex: COLOR_PALETTE[myPlayer.color].hex,
    });

    // One tag per colour (teammates share theirs)
    const seen = new Set<string>([myPlayer.color]);
    for (const p of players) {
      if (seen.has(p.color)) continue;
      seen.add(p.color);
      const d = after[p.color] - before[p.color];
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
      className={`tacta-grid-bg relative h-full w-full select-none overflow-hidden touch-none ${dragging ? 'cursor-grabbing' : ''}`}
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
              fill="rgba(22, 44, 154, 0.35)"
              stroke="rgba(255, 255, 255, 0.5)"
              strokeWidth={2.5}
              strokeDasharray="10 6"
            />
            <text
              x={-TABLE_BOUNDS_HALF_W + 14}
              y={-TABLE_BOUNDS_HALF_H + 22}
              fill="rgba(255, 255, 255, 0.7)"
              fontSize={13}
              fontWeight={700}
            >
              Table edge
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
              color={cardColorOf(activePreview.cardDefId, myPlayer.color)}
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
              color={cardColorOf(selectedCardId ?? '', myPlayer.color)}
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

        {/* Dragged card floating under the pointer when it isn't snapped anywhere */}
        {dragging && dragWorld && !isIsolatedMode && !activePreview && selectedCardId && myPlayer && (
          <g pointerEvents="none" opacity={0.85}>
            <TactaCardSvg
              cardDefId={selectedCardId}
              color={cardColorOf(selectedCardId ?? '', myPlayer.color)}
              x={dragWorld.x}
              y={dragWorld.y}
              flipped={flipped}
            />
          </g>
        )}
      </svg>

      {/* Floating Score Delta Preview Banner */}
      {activePreview && scoreDeltaTags.length > 0 && (
        <div className="pointer-events-none absolute left-1/2 top-6 z-20 flex -translate-x-1/2 flex-wrap items-center gap-3 bg-white px-4 py-2 text-sm text-black shadow-[6px_6px_0_#162c9a] compact:top-auto compact:bottom-[156px] compact:w-max compact:max-w-[calc(100vw-24px)] compact:gap-2 compact:px-2.5 compact:py-1 compact:text-xs">
          {scoreDeltaTags.map((t, idx) => (
            <span key={idx} className="flex items-center gap-1.5 font-semibold">
              <span
                className="h-3 w-3"
                style={{ backgroundColor: t.hex }}
              />
              <span>{t.label}</span>
              <span className="font-extrabold tabular-nums">
                {t.delta >= 0 ? `+${t.delta}` : t.delta}
              </span>
            </span>
          ))}
          {lockedTargetKey && (
            <span className="border-l-2 border-black pl-3 text-xs font-semibold">
              {dragging ? 'Let go to place' : 'Press Enter to place'}
            </span>
          )}
        </div>
      )}


      {/* Floating Camera & Hints Controls */}
      <div
        className="absolute bottom-6 right-4 z-20 flex flex-col bg-white text-black shadow-[6px_6px_0_#162c9a] max-lg:bottom-auto max-lg:top-1/2 max-lg:-translate-y-1/2 compact:right-2.5 compact:shadow-[4px_4px_0_#162c9a]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={zoomIn}
          title="Zoom In"
          className="p-2.5 hover:bg-[#edeff5] compact:hidden"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={zoomOut}
          title="Zoom Out"
          className="p-2.5 hover:bg-[#edeff5] compact:hidden"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => fitBoard(boardCards)}
          title="Fit Board"
          className="p-2.5 hover:bg-[#edeff5]"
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
            className="p-2.5 hover:bg-[#edeff5] compact:hidden"
          >
            <LocateFixed className="h-4 w-4" />
          </button>
        )}
        <div className="h-0.5 bg-black" />
        <button
          type="button"
          onClick={() => {
            setMuted(!muted);
            setMutedState(!muted);
          }}
          title={muted ? 'Turn sound on' : 'Mute sound'}
          aria-pressed={muted}
          className="p-2.5 hover:bg-[#edeff5]"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleHints}
          title={showHints ? 'Hide Snap Hints' : 'Show Snap Hints'}
          className={`p-2.5 ${showHints ? 'bg-sun' : 'hover:bg-[#edeff5]'}`}
        >
          {showHints ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        </button>
      </div>

      {/* Confirm isolated button when isolated spot is locked */}
      {isIsolatedMode && isMyTurn && !dragging && lockedIsolatedPos && isIsolatedValid && (
        <div
          className="absolute bottom-52 left-1/2 z-30 compact:bottom-[128px] flex -translate-x-1/2 items-center gap-2 bg-white p-2 text-black shadow-[6px_6px_0_#162c9a]"
          onClick={(e) => e.stopPropagation()}
        >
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
            className="bg-sun px-3 py-1.5 text-sm font-bold"
          >
            Place card here
          </button>
          <button
            type="button"
            onClick={() => setLockedIsolatedPos(null)}
            className="px-3 py-1.5 text-sm font-semibold"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
