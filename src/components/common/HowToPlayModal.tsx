import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

// Screenshots live in public/how-to and were captured from a real game.
const STEPS = [
  {
    image: '/how-to/1-hand.webp',
    alt: 'The hand dock with the top card selected, the cards-left counter and the bottom card',
    title: 'Your hand',
    body: 'Your deck stays stacked. Each turn you can only play its top card or its bottom card. Tap a card to choose it.',
  },
  {
    image: '/how-to/2-drag.webp',
    alt: 'A card being dragged onto the table, snapped onto a matching shape, with the score change shown above',
    title: 'Drag it onto a matching shape',
    body: 'Drag your card onto the table. When one of its shapes lines up with an uncovered shape of the same kind, it snaps in and shows how the scores would change. Let go to place it.',
  },
  {
    image: '/how-to/3-flip.png',
    alt: 'The hand dock with the Flip button switched on and the top card mirrored',
    title: 'Flip and turn',
    body: 'Every card has a mirrored back. Press F or tap Flip to use it, and press R to try another angle. If your card fits nowhere, you can put it down on any open space.',
  },
  {
    image: '/how-to/4-score.webp',
    alt: 'The table mid-game next to the open scoreboard showing both players and their scores',
    title: 'Cover their dots, keep yours',
    body: 'Your score is every dot of your colour still showing. Placing a card over someone’s dots takes those points away. Hover the scoreboard to see the full standings.',
  },
  {
    image: '/how-to/5-win.webp',
    alt: 'The results screen with the winner in a coloured circle and everyone’s final score',
    title: 'Most dots wins',
    body: 'The player with the lowest card value goes first. When everyone has played their whole deck, whoever has the most dots showing wins.',
  },
];

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  const [step, setStep] = useState(0);
  const touchX = useRef<number | null>(null);
  const last = STEPS.length - 1;
  const go = (n: number) => setStep(Math.max(0, Math.min(last, n)));

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setStep((s) => Math.min(last, s + 1));
      else if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, last, onClose]);

  if (!open) return null;
  const current = STEPS[step];

  const arrowClass =
    'absolute top-1/2 z-10 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full bg-sun text-black shadow-[4px_4px_0_#162c9a] transition disabled:pointer-events-none disabled:opacity-0';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#162c9a]/75 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-to-title"
        className="relative w-full max-w-3xl bg-white text-black shadow-[10px_10px_0_#162c9a]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Progress: one segment per step, each jumps to its step */}
        <div className="flex items-center gap-4 px-5 pt-5 sm:px-6">
          <div className="flex flex-1 gap-1.5" role="tablist" aria-label="Steps">
            {STEPS.map((s, i) => (
              <button
                key={s.title}
                type="button"
                role="tab"
                aria-selected={i === step}
                aria-label={`Step ${i + 1}: ${s.title}`}
                onClick={() => go(i)}
                className="h-2.5 flex-1 bg-[#edeff5] p-0"
              >
                <span
                  className={`block h-full transition-[width] duration-300 ${i === step ? 'bg-sun' : 'bg-black'}`}
                  style={{ width: i <= step ? '100%' : '0%' }}
                />
              </button>
            ))}
          </div>
          <span className="shrink-0 text-sm font-bold tabular-nums">
            {step + 1} of {STEPS.length}
          </span>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 p-1.5 hover:bg-[#edeff5]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative px-5 pt-4 sm:px-6">
          <button
            type="button"
            onClick={() => go(step - 1)}
            disabled={step === 0}
            aria-label="Previous step"
            className={`${arrowClass} left-0 sm:-left-7`}
          >
            <ChevronLeft className="h-7 w-7" />
          </button>

          <div
            key={step}
            className="how-to-step grid h-[clamp(200px,42vh,380px)] place-items-center overflow-hidden bg-cobalt"
            onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              if (Math.abs(dx) > 50) go(step + (dx < 0 ? 1 : -1));
              touchX.current = null;
            }}
          >
            <img src={current.image} alt={current.alt} className="h-full w-full object-contain" draggable={false} />
          </div>

          <button
            type="button"
            onClick={() => go(step + 1)}
            disabled={step === last}
            aria-label="Next step"
            className={`${arrowClass} right-0 sm:-right-7`}
          >
            <ChevronRight className="h-7 w-7" />
          </button>
        </div>

        <div key={`text-${step}`} className="how-to-step px-5 pb-6 pt-5 sm:px-6">
          <h2 id="how-to-title" className="text-2xl font-extrabold">
            {current.title}
          </h2>
          <p className="mt-2 max-w-[60ch] text-base font-medium leading-relaxed text-neutral-700">{current.body}</p>
          {step === last && (
            <button type="button" onClick={onClose} className="mt-5 bg-sun px-5 py-3 text-sm font-extrabold">
              Got it, let’s play
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
