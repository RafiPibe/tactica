import { Bot, Check, Copy, HelpCircle, LogOut } from 'lucide-react';
import { useState } from 'react';
import { COLOR_PALETTE } from '@engine/types.ts';
import { LIMITED_SPACE_ROUNDS } from '@engine/modes.ts';
import type { LobbyPlayer, RecentMove, RoomInfo } from '@/lib/transport';

interface ScoreboardProps {
  room: RoomInfo;
  players: LobbyPlayer[];
  myPlayerId: string | null;
  onlineUserIds: Set<string>;
  recentMoves: RecentMove[];
  onOpenHelp: () => void;
  onLeave: () => void;
}

/**
 * Collapsed: black strip with each player's colour, name and score (in their colour).
 * Expanded on hover, keyboard focus or tap: the full white panel with score bars and room details.
 */
export function Scoreboard({
  room,
  players,
  myPlayerId,
  onlineUserIds,
  recentMoves,
  onOpenHelp,
  onLeave,
}: ScoreboardProps) {
  const [copied, setCopied] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hovered || pinned;

  const orderedPlayers =
    room.turnOrder.length > 0
      ? room.turnOrder
          .map((pid) => players.find((p) => p.id === pid))
          .filter((p): p is LobbyPlayer => Boolean(p))
      : players;
  const activePlayerId = room.turnOrder[room.currentTurnIndex] ?? null;
  // Limited Space adds up rounds; elsewhere bankedScore stays 0
  const total = (p: LobbyPlayer) => p.bankedScore + p.visibleScore;
  const topScore = Math.max(1, ...orderedPlayers.map(total));

  const lastMove = recentMoves[0];
  const lastMovePlayer = lastMove ? players.find((p) => p.id === lastMove.playerId) : null;

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard can be blocked; the code is still visible to copy by hand.
    }
  };

  return (
    <aside
      aria-label="Scores"
      className="fixed right-4 top-4 z-30 flex min-h-[236px] shadow-[8px_8px_0_#162c9a] compact:right-2.5 compact:top-2.5 compact:min-h-0 compact:shadow-[5px_5px_0_#162c9a]"
      // Mouse-only hover; touch and keyboard use the tap/Enter toggle instead
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHovered(false)}
    >
      <div className="flex w-12 items-end justify-center bg-black pb-3 text-white compact:hidden">
        <span className="rotate-180 text-[34px] font-extrabold leading-none tracking-tight [writing-mode:vertical-rl]">
          tactica
        </span>
      </div>

      <div
        className={`flex flex-col overflow-hidden transition-[width,background-color,color] duration-300 ease-out ${
          open ? 'w-[300px] bg-white text-black compact:w-[250px]' : 'w-[236px] bg-black text-white compact:w-[150px]'
        }`}
      >
        <button
          type="button"
          onClick={() => setPinned((p) => !p)}
          aria-expanded={open}
          className="flex flex-col px-4 pb-3 pt-3 text-left compact:px-2.5 compact:py-1.5"
        >
          {orderedPlayers.map((p) => {
            const palette = COLOR_PALETTE[p.color];
            const isActive = room.status === 'playing' && p.id === activePlayerId;
            const isOnline = p.isBot || (p.userId ? onlineUserIds.has(p.userId) : false);
            return (
              <div
                key={p.id}
                className={`border-l-4 py-2 pl-2.5 compact:py-1 compact:pl-1.5 ${isActive ? 'border-sun' : 'border-transparent'}`}
              >
                <div className="flex items-baseline gap-2">
                  <span className="h-3 w-3 shrink-0 self-center" style={{ backgroundColor: palette.hex }} />
                  <span
                    className="flex min-w-0 flex-1 items-center gap-1 truncate text-[15px] font-bold transition-colors duration-300 compact:text-[13px]"
                    style={{ color: open ? undefined : palette.hex }}
                  >
                    {p.isBot && <Bot className="h-3.5 w-3.5 shrink-0" />}
                    <span className="truncate">{p.displayName}</span>
                    {p.id === myPlayerId && <span className="text-xs font-semibold opacity-70 compact:hidden">(you)</span>}
                  </span>
                  <span
                    className="text-2xl font-extrabold tabular-nums transition-colors duration-300 compact:text-lg"
                    style={{ color: open ? undefined : palette.hex }}
                  >
                    {total(p)}
                  </span>
                </div>
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ${
                    open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="mt-1.5 h-2.5 bg-[#edeff5]">
                      <div
                        className="h-full transition-[width] duration-500"
                        style={{ width: `${(total(p) / topScore) * 100}%`, backgroundColor: palette.hex }}
                      />
                    </div>
                    <p className="mt-1 text-xs font-medium text-neutral-600">
                      {isActive ? 'Playing now, ' : ''}
                      {p.cardsRemaining} cards left{isOnline ? '' : ', offline'}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </button>

        <div
          className={`grid transition-[grid-template-rows,opacity] duration-300 ${
            open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            {lastMove && lastMovePlayer && (
              <p className="px-4 pb-3 text-xs font-medium text-neutral-600">
                Last move: {lastMovePlayer.displayName} played their {lastMove.cardChoice} card
                {lastMove.flipped ? ' flipped' : ''}.
              </p>
            )}
            <div className="flex items-center gap-2 border-t-2 border-black px-4 py-3">
              <button
                type="button"
                onClick={copyRoomCode}
                title="Copy room code"
                className="flex items-center gap-1.5 text-sm font-extrabold tracking-wider"
              >
                Room {room.code}
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              <span className="ml-auto text-xs font-semibold">
                {room.settings.mode === 'limited'
                  ? `Round ${room.round} of ${LIMITED_SPACE_ROUNDS}`
                  : `Turn ${room.turnNumber + 1}`}
              </span>
              <button type="button" onClick={onOpenHelp} title="How to play" className="p-1 hover:bg-[#edeff5]">
                <HelpCircle className="h-4 w-4" />
              </button>
              <button type="button" onClick={onLeave} title="Leave match" className="p-1 hover:bg-[#edeff5]">
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
