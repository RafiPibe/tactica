import { Eye, RotateCcw, Home } from 'lucide-react';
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

// Syne is wide (especially in capitals), so step the size down as names get longer
function nameSize(name: string): string {
  if (name.length <= 4) return 'text-2xl';
  if (name.length <= 7) return 'text-xl';
  if (name.length <= 12) return 'text-lg';
  return 'text-base';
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

  const total = (p: LobbyPlayer) => p.bankedScore + p.visibleScore;
  const ranked = [...players].sort((a, b) => total(b) - total(a));
  const winnerSet = new Set(room.winnerIds);
  const winners = ranked.filter((p) => winnerSet.has(p.id));
  const topScore = Math.max(1, ranked[0] ? total(ranked[0]) : 0);
  // Team Play: every winner shares one colour, so it's a team win rather than a tie
  const teamWin = winners.length > 1 && winners.every((w) => w.color === winners[0].color);
  const winnerColor =
    winners.length === 1 || teamWin ? COLOR_PALETTE[winners[0].color].hex : '#f7c41b';

  // Slim bar while the board shows which dots survived
  if (inspecting) {
    return (
      <div className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 bg-white px-4 py-3 text-black shadow-[8px_8px_0_#162c9a]">
        <span className="text-sm font-semibold">Ringed dots are the ones that scored.</span>
        <button type="button" onClick={onToggleInspect} className="bg-sun px-3 py-1.5 text-sm font-extrabold">
          Back to results
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex overflow-y-auto bg-[#162c9a]/70 p-4">
      <div className="relative m-auto w-full max-w-md pt-20">
        {/* Winner disc overlapping the panel, like the in-game turn badge */}
        <div
          className="absolute left-1/2 top-0 z-10 grid h-40 w-40 -translate-x-1/2 place-items-center rounded-full p-4 text-center text-black"
          style={{ backgroundColor: winnerColor }}
        >
          {/* w-full + anywhere-wrap keep long names inside the circle; longer names get smaller type */}
          <div
            className={`w-full font-extrabold leading-tight [overflow-wrap:anywhere] ${
              nameSize(winners[0]?.displayName ?? '')
            }`}
          >
            {teamWin ? (
              <>
                Team {COLOR_PALETTE[winners[0].color].label}
                <br />
                wins
              </>
            ) : winners.length > 1 ? (
              'Tie game'
            ) : (
              <>
                <span className="block">{winners[0]?.displayName ?? 'Match'}</span>
                wins
              </>
            )}
          </div>
        </div>

        <div className="bg-white px-6 pb-6 pt-24 text-black shadow-[10px_10px_0_#162c9a]">
          <p className="mb-4 text-center text-sm font-medium text-neutral-600">
            {room.settings.mode === 'limited'
              ? 'Final score is the dots showing at the end of all 3 rounds, added up.'
              : 'Final score is every dot still showing on the table.'}
          </p>

          <ol className="space-y-3">
            {ranked.map((p, index) => {
              const palette = COLOR_PALETTE[p.color];
              return (
                <li key={p.id} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-x-3">
                  <span className="text-sm font-extrabold">{index + 1}</span>
                  <span className="flex min-w-0 items-center gap-2 text-base font-bold">
                    <span className="h-3.5 w-3.5 shrink-0" style={{ backgroundColor: palette.hex }} />
                    <span className="truncate">{p.displayName}</span>
                    {p.isBot && <span className="text-xs font-semibold text-neutral-500">bot</span>}
                  </span>
                  <span className="text-2xl font-extrabold tabular-nums">{total(p)}</span>
                  <div className="col-start-2 col-end-4 mt-1 h-2.5 bg-[#edeff5]">
                    <div
                      className="h-full"
                      style={{ width: `${(total(p) / topScore) * 100}%`, backgroundColor: palette.hex }}
                    />
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-6 flex flex-col gap-2.5">
            <div className="flex gap-2.5">
              {isHost ? (
                <button
                  type="button"
                  onClick={onRematch}
                  disabled={busy}
                  className="flex flex-1 items-center justify-center gap-2 bg-sun px-4 py-3 text-sm font-extrabold disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  {busy ? 'Setting up…' : 'Play again'}
                </button>
              ) : (
                <p className="flex flex-1 items-center justify-center bg-[#edeff5] px-3 py-3 text-sm font-semibold">
                  Waiting for the host to start a rematch
                </p>
              )}
              <button
                type="button"
                onClick={onLeave}
                className="flex items-center justify-center gap-1.5 bg-black px-4 py-3 text-sm font-extrabold text-white"
              >
                <Home className="h-4 w-4" />
                Home
              </button>
            </div>
            <button
              type="button"
              onClick={onToggleInspect}
              className="flex items-center justify-center gap-2 border-2 border-black px-4 py-2.5 text-sm font-bold"
            >
              <Eye className="h-4 w-4" />
              See which dots scored
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
