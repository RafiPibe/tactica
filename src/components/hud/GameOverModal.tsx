import { Crown, Eye, RotateCcw, Home, Sparkles } from 'lucide-react';
import { COLOR_PALETTE } from '@engine/types.ts';
import type { LobbyPlayer, RoomInfo } from '@/lib/transport';

interface GameOverModalProps {
  room: RoomInfo;
  players: LobbyPlayer[];
  isHost: boolean;
  busy: boolean;
  inspecting: boolean;
  onToggleInspect: () => void;
  onRematch: () => void;
  onLeave: () => void;
}

export function GameOverModal({
  room,
  players,
  isHost,
  busy,
  inspecting,
  onToggleInspect,
  onRematch,
  onLeave,
}: GameOverModalProps) {
  if (room.status !== 'finished') return null;

  const ranked = [...players].sort((a, b) => b.visibleScore - a.visibleScore);
  const winnerSet = new Set(room.winnerIds);
  const winners = ranked.filter((p) => winnerSet.has(p.id));

  // Collapsed floating bar while inspecting final dots on the board
  if (inspecting) {
    return (
      <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-cyan-500/40 bg-[#0d1018]/95 px-4 py-2.5 shadow-2xl backdrop-blur-md">
        <Sparkles className="h-4 w-4 text-cyan-400" />
        <span className="text-xs font-medium text-slate-200">
          Highlighting all surviving visible dots on the mosaic
        </span>
        <button
          type="button"
          onClick={onToggleInspect}
          className="rounded-lg bg-cyan-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-cyan-400"
        >
          Back to Results
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0f131d] p-6 shadow-2xl">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-400/40">
            <Crown className="h-6 w-6" />
          </div>
          <h2 className="text-2xl font-black tracking-tight text-white">
            {winners.length > 1 ? 'Tie Game!' : `${winners[0]?.displayName ?? 'Match'} Wins!`}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Final visible dots remaining uncovered across the board
          </p>
        </div>

        <div className="mb-5 space-y-2">
          {ranked.map((p, index) => {
            const palette = COLOR_PALETTE[p.color];
            const isWinner = winnerSet.has(p.id);
            return (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border px-3.5 py-2.5"
                style={{
                  borderColor: isWinner ? palette.hex : 'rgba(51, 65, 85, 0.7)',
                  backgroundColor: isWinner ? palette.softBg : 'rgba(15, 23, 42, 0.6)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-5 font-mono text-xs font-bold text-slate-400">
                    #{index + 1}
                  </span>
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: palette.hex }}
                  />
                  <span className="text-sm font-semibold text-white">{p.displayName}</span>
                  {p.isBot && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                      BOT
                    </span>
                  )}
                </div>
                <span
                  className="font-mono text-lg font-black tabular-nums"
                  style={{ color: palette.text }}
                >
                  {p.visibleScore} <span className="text-xs font-normal text-slate-400">pts</span>
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onToggleInspect}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-cyan-500/50 hover:text-white"
          >
            <Eye className="h-4 w-4 text-cyan-400" />
            Inspect Board &amp; Highlight Visible Dots
          </button>

          <div className="flex gap-2">
            {isHost ? (
              <button
                type="button"
                onClick={onRematch}
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                {busy ? 'Resetting...' : 'Play Again'}
              </button>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2.5 text-xs text-slate-400">
                Waiting for host to start rematch...
              </div>
            )}

            <button
              type="button"
              onClick={onLeave}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <Home className="h-4 w-4" />
              Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
