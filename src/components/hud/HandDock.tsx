import { Bot, Check, FlipHorizontal2, Layers, RotateCw, X } from 'lucide-react';
import { getCardDef } from '@engine/cards.ts';
import { COLOR_PALETTE, type LegalPlacement } from '@engine/types.ts';
import type { LobbyPlayer, PrivateHand } from '@/lib/transport';
import { TactaCardSvg } from '../board/TactaCardSvg';

interface HandDockProps {
  myPlayer: LobbyPlayer | null;
  activeTurnPlayer: LobbyPlayer | null;
  myHand: PrivateHand | null;
  isMyTurn: boolean;
  busy: boolean;
  selectedChoice: 'top' | 'bottom';
  flipped: boolean;
  legalCount: number;
  oppositeSideLegalCount: number;
  isIsolatedMode: boolean;
  isolatedRotationDeg: number;
  lockedPlacement: LegalPlacement | null;
  lockedVariantCount: number;
  variantIdx: number;
  onSelectChoice: (choice: 'top' | 'bottom') => void;
  onToggleFlip: () => void;
  onCycleVariant: () => void;
  onConfirmLocked: () => void;
  onCancelLocked: () => void;
}

export function HandDock({
  myPlayer,
  activeTurnPlayer,
  myHand,
  isMyTurn,
  busy,
  selectedChoice,
  flipped,
  legalCount,
  oppositeSideLegalCount,
  isIsolatedMode,
  isolatedRotationDeg,
  lockedPlacement,
  lockedVariantCount,
  variantIdx,
  onSelectChoice,
  onToggleFlip,
  onCycleVariant,
  onConfirmLocked,
  onCancelLocked,
}: HandDockProps) {
  if (!myPlayer) return null;

  const palette = COLOR_PALETTE[myPlayer.color];
  const topCardId = myHand?.topCardId ?? null;
  const bottomCardId = myHand?.bottomCardId ?? null;
  const remaining = myHand?.cardsRemaining ?? myPlayer.cardsRemaining;
  const singleFinalCard = remaining === 1 && topCardId !== null;

  const activeCardId =
    selectedChoice === 'top' ? topCardId ?? bottomCardId : bottomCardId ?? topCardId;
  const activeCardDef = activeCardId ? getCardDef(activeCardId) : null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center p-3">
      {/* Turn / Action Prompt Bar */}
      <div className="pointer-events-auto mb-2 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-800/90 bg-[#0d1018]/92 px-3.5 py-2 shadow-2xl backdrop-blur-md">
        {isMyTurn ? (
          <>
            <span
              className="h-2.5 w-2.5 animate-pulse rounded-full"
              style={{ backgroundColor: palette.hex }}
            />
            <span className="text-xs font-bold text-white">Your Turn</span>

            {lockedPlacement ? (
              <div className="flex items-center gap-1.5 border-l border-slate-700 pl-2">
                {lockedVariantCount > 1 && (
                  <button
                    type="button"
                    onClick={onCycleVariant}
                    disabled={busy}
                    className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    title="Cycle orientation (R)"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    Rotate ({(variantIdx % lockedVariantCount) + 1}/{lockedVariantCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={onConfirmLocked}
                  disabled={busy}
                  className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {busy ? 'Placing...' : 'Place Card'}
                </button>
                <button
                  type="button"
                  onClick={onCancelLocked}
                  disabled={busy}
                  className="rounded-lg bg-slate-800 p-1 text-slate-400 hover:bg-slate-700 hover:text-white"
                  title="Cancel (Esc)"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <span className="text-xs text-slate-400">
                {legalCount > 0 ? (
                  <>
                    {legalCount} snap{legalCount === 1 ? '' : 's'} available · Click any highlighted
                    shape
                  </>
                ) : oppositeSideLegalCount > 0 ? (
                  <span className="text-amber-300">
                    No snaps on {flipped ? 'Mirror' : 'Front'} — Flip (F) unlocks{' '}
                    {oppositeSideLegalCount}!
                  </span>
                ) : isIsolatedMode ? (
                  <span className="flex items-center gap-2 text-amber-300">
                    <span>No board match — click empty tabletop</span>
                    <button
                      type="button"
                      onClick={onCycleVariant}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      <RotateCw className="h-3 w-3" />
                      {isolatedRotationDeg}° (R)
                    </button>
                  </span>
                ) : (
                  <span className="text-amber-300">
                    No snaps available
                  </span>
                )}
              </span>
            )}
          </>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-300">
            {activeTurnPlayer?.isBot && <Bot className="h-3.5 w-3.5 text-cyan-400" />}
            <span>
              Waiting for{' '}
              <strong
                style={{
                  color: activeTurnPlayer ? COLOR_PALETTE[activeTurnPlayer.color].text : '#e2e8f0',
                }}
              >
                {activeTurnPlayer?.displayName ?? 'opponent'}
              </strong>
              ...
            </span>
          </div>
        )}
      </div>

      {/* Main Dock: Top Card | Hidden Stack | Bottom Card | Flip Button */}
      <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-slate-800/90 bg-[#0b0d14]/95 px-4 py-2.5 shadow-2xl backdrop-blur-md">
        {remaining === 0 ? (
          <div className="px-6 py-3 text-xs font-medium text-slate-400">
            All 18 cards played — waiting for opponents to finish.
          </div>
        ) : (
          <>
            {/* Top Outermost Card */}
            {topCardId && (
              <HandCardButton
                label={singleFinalCard ? 'FINAL CARD' : 'TOP'}
                cardDefId={topCardId}
                color={myPlayer.color}
                selected={selectedChoice === 'top' || singleFinalCard}
                flipped={flipped && (selectedChoice === 'top' || singleFinalCard)}
                onClick={() => onSelectChoice('top')}
              />
            )}

            {/* Stacked Hidden Middle Deck */}
            <div className="flex flex-col items-center justify-center px-1 text-center">
              <div className="flex h-11 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 shadow-inner">
                <Layers className="h-4 w-4 text-slate-400" />
              </div>
              <span className="mt-1 font-mono text-[11px] font-bold text-slate-300 tabular-nums">
                {remaining} left
              </span>
            </div>

            {/* Bottom Outermost Card */}
            {!singleFinalCard && bottomCardId && (
              <HandCardButton
                label="BOTTOM"
                cardDefId={bottomCardId}
                color={myPlayer.color}
                selected={selectedChoice === 'bottom'}
                flipped={flipped && selectedChoice === 'bottom'}
                onClick={() => onSelectChoice('bottom')}
              />
            )}

            {/* Flip & Info Controls */}
            <div className="flex flex-col gap-1.5 border-l border-slate-800 pl-3">
              <button
                type="button"
                onClick={onToggleFlip}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  flipped
                    ? 'border-purple-400/60 bg-purple-500/20 text-purple-200'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                }`}
                title="Mirror flip card (F)"
              >
                <FlipHorizontal2 className="h-4 w-4" />
                <span>{flipped ? 'Mirror' : 'Front'}</span>
                <kbd className="hidden rounded bg-black/40 px-1 text-[10px] text-slate-400 sm:inline">
                  F
                </kbd>
              </button>

              {activeCardDef && (
                <div className="text-center text-[10px] text-slate-400">
                  {activeCardDef.name} · {activeCardDef.value} pts
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface HandCardButtonProps {
  label: string;
  cardDefId: string;
  color: keyof typeof COLOR_PALETTE & string;
  selected: boolean;
  flipped: boolean;
  onClick: () => void;
}

function HandCardButton({
  label,
  cardDefId,
  color,
  selected,
  flipped,
  onClick,
}: HandCardButtonProps) {
  const palette = COLOR_PALETTE[color];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex flex-col items-center rounded-xl border p-1.5 transition ${
        selected
          ? 'scale-105 bg-slate-900/95 shadow-lg'
          : 'border-slate-800 bg-slate-950/60 opacity-75 hover:opacity-100'
      }`}
      style={{
        borderColor: selected ? palette.hex : undefined,
        boxShadow: selected ? `0 0 18px ${palette.glow}` : undefined,
      }}
    >
      <span
        className={`mb-1 text-[9px] font-extrabold tracking-wider ${
          selected ? 'text-white' : 'text-slate-400'
        }`}
      >
        {label}
      </span>
      <svg width={68} height={102} viewBox="-68 -98 136 196">
        <TactaCardSvg
          cardDefId={cardDefId}
          color={color as Exclude<keyof typeof COLOR_PALETTE, 'starter'>}
          flipped={flipped}
          showShadow={false}
        />
      </svg>
    </button>
  );
}
