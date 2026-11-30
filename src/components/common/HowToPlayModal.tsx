import { X, Layers, RotateCw, Target, Trophy } from 'lucide-react';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-700/80 bg-[#10131c] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">How to play tactica</h2>
            <p className="text-xs text-slate-400">
              Abstract geometric card-overlapping strategy · 2–6 players
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close rules"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-slate-300">
          <div className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <Layers className="mt-0.5 h-5 w-5 shrink-0 text-cyan-400" />
            <div>
              <p className="font-semibold text-white">1. Top &amp; Bottom Cards Only</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Your 18-card deck stays strictly stacked. On your turn, you may only inspect and play
                either the <span className="text-slate-200">Top</span> or{' '}
                <span className="text-slate-200">Bottom</span> card of your deck.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <RotateCw className="mt-0.5 h-5 w-5 shrink-0 text-purple-400" />
            <div>
              <p className="font-semibold text-white">2. Flip, Rotate &amp; Match Shapes</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Every card is double-sided (back is a mirror image of the front). Press{' '}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-200">F</kbd>{' '}
                to flip and{' '}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-200">R</kbd>{' '}
                to rotate/cycle snaps. Align one edge shape (Square, Rectangle, or 45° Triangle) cleanly
                over an uncovered matching shape on <span className="text-slate-200">exactly one</span>{' '}
                board card without overlapping any other cards.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <Target className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
            <div>
              <p className="font-semibold text-white">3. Cover Opponents, Protect Yours</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Hollow shapes and dotted shapes match interchangeably. Placing your card over an
                opponent&apos;s dotted shape hides their dots (reducing their score!) while adding your
                own dots to the mosaic. If a card has zero legal connections anywhere, you may place it
                isolated in open space without touching other cards.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-white">4. Highest Visible Dots Wins</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Lowest outermost card value starts the match. Once all players finish their decks, the
                player with the most <span className="text-slate-200">visible (uncovered) dots</span>{' '}
                of their color wins!
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-cyan-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
