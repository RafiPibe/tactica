import { X, Layers, RotateCw, Target, Trophy } from 'lucide-react';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#162c9a]/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white p-6 text-black shadow-[10px_10px_0_#162c9a]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-extrabold">How to play tactica</h2>
            <p className="text-sm font-medium text-neutral-600">
              Abstract geometric card-overlapping strategy · 2–6 players
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-[#edeff5]"
            aria-label="Close rules"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <div className="flex gap-3 border-2 border-black p-3.5">
            <Layers className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-extrabold">1. Top &amp; Bottom Cards Only</p>
              <p className="mt-0.5 text-sm leading-relaxed text-neutral-700">
                Your 18-card deck stays strictly stacked. On your turn, you may only inspect and play
                either the <span className="font-bold text-black">Top</span> or{' '}
                <span className="font-bold text-black">Bottom</span> card of your deck.
              </p>
            </div>
          </div>

          <div className="flex gap-3 border-2 border-black p-3.5">
            <RotateCw className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-extrabold">2. Flip, Rotate &amp; Match Shapes</p>
              <p className="mt-0.5 text-sm leading-relaxed text-neutral-700">
                Every card is double-sided (back is a mirror image of the front). Press{' '}
                <kbd className="bg-black px-1.5 py-0.5 text-xs font-bold text-white">F</kbd>{' '}
                to flip and{' '}
                <kbd className="bg-black px-1.5 py-0.5 text-xs font-bold text-white">R</kbd>{' '}
                to rotate/cycle snaps. Align one edge shape (Square, Rectangle, or 45° Triangle) cleanly
                over an uncovered matching shape on <span className="font-bold text-black">exactly one</span>{' '}
                board card without overlapping any other cards.
              </p>
            </div>
          </div>

          <div className="flex gap-3 border-2 border-black p-3.5">
            <Target className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-extrabold">3. Cover Opponents, Protect Yours</p>
              <p className="mt-0.5 text-sm leading-relaxed text-neutral-700">
                Hollow shapes and dotted shapes match interchangeably. Placing your card over an
                opponent&apos;s dotted shape hides their dots (reducing their score!) while adding your
                own dots to the mosaic. If a card has zero legal connections anywhere, you may place it
                isolated in open space without touching other cards.
              </p>
            </div>
          </div>

          <div className="flex gap-3 border-2 border-black p-3.5">
            <Trophy className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-extrabold">4. Highest Visible Dots Wins</p>
              <p className="mt-0.5 text-sm leading-relaxed text-neutral-700">
                Lowest outermost card value starts the match. Once all players finish their decks, the
                player with the most <span className="font-bold text-black">visible (uncovered) dots</span>{' '}
                of their color wins!
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="bg-sun px-5 py-2.5 text-sm font-extrabold"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
