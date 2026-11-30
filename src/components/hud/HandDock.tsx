import { useRef, type PointerEvent } from 'react';
import { Check, FlipHorizontal2, RotateCw, X } from 'lucide-react';
import type { LegalPlacement, PlayerColor } from '@engine/types.ts';
import type { LobbyPlayer, PrivateHand } from '@/lib/transport';
import { cardColorOf } from '@engine/modes.ts';
import { TactaCardSvg } from '../board/TactaCardSvg';

interface HandDockProps {
  myPlayer: LobbyPlayer | null;
  myHand: PrivateHand | null;
  isMyTurn: boolean;
  busy: boolean;
  selectedChoice: 'top' | 'bottom';
  flipped: boolean;
  lockedPlacement: LegalPlacement | null;
  lockedVariantCount: number;
  variantIdx: number;
  /** Which hand card is currently being dragged onto the table, if any. */
  draggingChoice: 'top' | 'bottom' | null;
  /** Bumped when a dropped card returns to the hand, to replay the return animation. */
  returnKey: number;
  onSelectChoice: (choice: 'top' | 'bottom') => void;
  onDragStart: (choice: 'top' | 'bottom') => void;
  onToggleFlip: () => void;
  onCycleVariant: () => void;
  onConfirmLocked: () => void;
  onCancelLocked: () => void;
}

export function HandDock({
  myPlayer,
  myHand,
  isMyTurn,
  busy,
  selectedChoice,
  flipped,
  lockedPlacement,
  lockedVariantCount,
  variantIdx,
  draggingChoice,
  returnKey,
  onSelectChoice,
  onDragStart,
  onToggleFlip,
  onCycleVariant,
  onConfirmLocked,
  onCancelLocked,
}: HandDockProps) {
  if (!myPlayer) return null;

  const topCardId = myHand?.topCardId ?? null;
  const bottomCardId = myHand?.bottomCardId ?? null;
  const remaining = myHand?.cardsRemaining ?? myPlayer.cardsRemaining;
  const singleFinalCard = remaining === 1 && topCardId !== null;

  const cardProps = {
    color: myPlayer.color,
    canDrag: isMyTurn && !busy,
    returnKey,
    onSelect: onSelectChoice,
    onDragStart,
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-3 compact:bottom-2">
      <div className="pointer-events-auto flex items-end gap-4 bg-white p-4 text-black shadow-[8px_8px_0_#162c9a] compact:gap-2.5 compact:p-2.5 compact:shadow-[5px_5px_0_#162c9a]">
        {remaining === 0 ? (
          <p className="px-4 py-3 text-sm font-semibold">
            You've played all your cards. Waiting for the others to finish.
          </p>
        ) : (
          <>
            {topCardId && (
              <HandCard
                {...cardProps}
                choice="top"
                label={singleFinalCard ? 'Last card' : 'Top'}
                cardDefId={topCardId}
                selected={selectedChoice === 'top' || singleFinalCard}
                flipped={flipped && (selectedChoice === 'top' || singleFinalCard)}
                hidden={draggingChoice === 'top'}
              />
            )}

            <div className="flex h-[120px] w-14 flex-col items-center justify-center bg-black text-white compact:h-[84px] compact:w-10">
              <span className="text-2xl font-extrabold tabular-nums compact:text-lg">{remaining}</span>
              <span className="text-[11px] font-semibold">left</span>
            </div>

            {!singleFinalCard && bottomCardId && (
              <HandCard
                {...cardProps}
                choice="bottom"
                label="Bottom"
                cardDefId={bottomCardId}
                selected={selectedChoice === 'bottom'}
                flipped={flipped && selectedChoice === 'bottom'}
                hidden={draggingChoice === 'bottom'}
              />
            )}

            <div className="flex flex-col gap-2 self-center compact:gap-1.5">
              {lockedPlacement ? (
                <>
                  <button
                    type="button"
                    onClick={onConfirmLocked}
                    disabled={busy}
                    className="flex items-center justify-center gap-1.5 bg-sun px-4 py-2 text-sm font-bold whitespace-nowrap compact:px-2.5 compact:py-1.5 compact:text-xs disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                    {busy ? 'Placing…' : 'Place card'}
                  </button>
                  {lockedVariantCount > 1 && (
                    <button
                      type="button"
                      onClick={onCycleVariant}
                      disabled={busy}
                      className="flex items-center justify-center gap-1.5 border-2 border-black px-3 py-1.5 text-sm font-semibold whitespace-nowrap compact:px-2 compact:py-1 compact:text-xs"
                    >
                      <RotateCw className="h-4 w-4" />
                      Rotate {(variantIdx % lockedVariantCount) + 1}/{lockedVariantCount}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onCancelLocked}
                    disabled={busy}
                    className="flex items-center justify-center gap-1.5 px-3 py-1 text-sm font-semibold text-neutral-600 compact:py-0.5 compact:text-xs hover:text-black"
                  >
                    <X className="h-4 w-4" />
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onToggleFlip}
                  aria-pressed={flipped}
                  className={`flex items-center justify-center gap-1.5 border-2 border-black px-4 py-2 text-sm font-bold whitespace-nowrap compact:px-2.5 compact:py-1.5 compact:text-xs ${
                    flipped ? 'bg-black text-white' : 'bg-white text-black'
                  }`}
                  title="Flip card (F)"
                >
                  <FlipHorizontal2 className="h-4 w-4" />
                  {flipped ? 'Flipped' : 'Flip'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface HandCardProps {
  choice: 'top' | 'bottom';
  label: string;
  cardDefId: string;
  color: PlayerColor;
  selected: boolean;
  flipped: boolean;
  hidden: boolean;
  canDrag: boolean;
  returnKey: number;
  onSelect: (choice: 'top' | 'bottom') => void;
  onDragStart: (choice: 'top' | 'bottom') => void;
}

const DRAG_THRESHOLD_PX = 6;

function HandCard({
  choice,
  label,
  cardDefId,
  color,
  selected,
  flipped,
  hidden,
  canDrag,
  returnKey,
  onSelect,
  onDragStart,
}: HandCardProps) {
  const start = useRef<{ x: number; y: number } | null>(null);

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (!canDrag) return;
    start.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!start.current) return;
    if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > DRAG_THRESHOLD_PX) {
      start.current = null;
      onDragStart(choice);
    }
  };

  return (
    <button
      type="button"
      onClick={() => onSelect(choice)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={() => (start.current = null)}
      aria-pressed={selected}
      aria-label={`${label} card`}
      className={`flex touch-none flex-col items-center gap-1.5 compact:gap-1 ${canDrag ? 'cursor-grab' : ''} ${
        selected ? '' : 'opacity-60 hover:opacity-100'
      }`}
    >
      <div
        key={hidden ? 'hidden' : returnKey}
        className={`${hidden ? 'invisible' : returnKey > 0 ? 'hand-return' : ''} ${
          selected ? 'outline-4 outline-offset-2 outline-sun' : ''
        }`}
      >
        <svg width={80} height={120} viewBox="-64 -96 128 192" className="block bg-[#f1f2f6] compact:h-[84px] compact:w-14">
          <TactaCardSvg cardDefId={cardDefId} color={cardColorOf(cardDefId, color)} flipped={flipped} showShadow={false} />
        </svg>
      </div>
      <span className="text-xs font-bold compact:text-[11px]">{label}</span>
    </button>
  );
}
