import { Bot, Check, Copy, HelpCircle, LogOut } from 'lucide-react';
import { useState } from 'react';
import { COLOR_PALETTE } from '@engine/types.ts';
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

  const orderedPlayers =
    room.turnOrder.length > 0
      ? room.turnOrder
          .map((pid) => players.find((p) => p.id === pid))
          .filter((p): p is LobbyPlayer => Boolean(p))
      : players;

  const activePlayerId = room.turnOrder[room.currentTurnIndex] ?? null;

  const lastMove = recentMoves[0];
  const lastMovePlayer = lastMove ? players.find((p) => p.id === lastMove.playerId) : null;

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col gap-1.5 p-3">
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800/90 bg-[#0d1018]/90 px-3 py-2 shadow-2xl backdrop-blur-md">
        {/* Left: Brand & Room Code */}
        <div className="flex items-center gap-2.5">
          <span className="bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400 bg-clip-text text-sm font-black tracking-widest text-transparent">
            TACTA
          </span>
          <button
            type="button"
            onClick={copyRoomCode}
            title="Copy room code"
            className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2 py-1 text-xs font-mono font-semibold text-slate-300 transition hover:border-cyan-500/50 hover:text-white"
          >
            {room.code}
            {copied ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3 text-slate-400" />
            )}
          </button>
          <span className="hidden text-xs text-slate-500 sm:inline">
            Turn {room.turnNumber + 1}
          </span>
        </div>

        {/* Center: Player Score Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {orderedPlayers.map((p) => {
            const palette = COLOR_PALETTE[p.color];
            const isActive = room.status === 'playing' && p.id === activePlayerId;
            const isMe = p.id === myPlayerId;
            const isOnline = p.isBot || (p.userId ? onlineUserIds.has(p.userId) : false);

            return (
              <div
                key={p.id}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-1 text-xs transition ${
                  isActive ? 'scale-[1.03] shadow-lg' : 'opacity-85'
                }`}
                style={{
                  borderColor: isActive ? palette.hex : 'rgba(51, 65, 85, 0.7)',
                  backgroundColor: isActive ? palette.softBg : 'rgba(15, 23, 42, 0.65)',
                  boxShadow: isActive ? `0 0 14px ${palette.glow}` : undefined,
                }}
              >
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: palette.hex }}
                  />
                  {!isOnline && (
                    <span
                      title="Offline"
                      className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-amber-400 ring-1 ring-slate-950"
                    />
                  )}
                </span>

                <span className="flex items-center gap-1 font-semibold text-slate-100">
                  {p.isBot && <Bot className="h-3 w-3 text-slate-400" />}
                  <span className="max-w-[84px] truncate">{p.displayName}</span>
                  {isMe && <span className="text-[10px] text-slate-400">(You)</span>}
                </span>

                <span
                  className="rounded-md bg-black/40 px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums"
                  style={{ color: palette.text }}
                  title="Visible dots on board"
                >
                  {p.visibleScore}
                </span>

                <span
                  className="text-[11px] text-slate-400 tabular-nums"
                  title="Cards remaining in stack"
                >
                  {p.cardsRemaining}c
                </span>
              </div>
            );
          })}
        </div>

        {/* Right: Help & Leave */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenHelp}
            title="Rules & Controls"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onLeave}
            title="Leave Match"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Subtle Last Move Ticker */}
      {lastMove && lastMovePlayer && (
        <div className="pointer-events-none flex justify-center">
          <div className="rounded-full border border-slate-800/80 bg-[#0b0e16]/85 px-3 py-0.5 text-[11px] text-slate-400 backdrop-blur-sm">
            <span
              className="font-semibold"
              style={{ color: COLOR_PALETTE[lastMovePlayer.color].text }}
            >
              {lastMovePlayer.displayName}
            </span>{' '}
            played <span className="text-slate-300">{lastMove.cardChoice}</span> card
            {lastMove.flipped ? ' (flipped)' : ''}
            {Object.entries(lastMove.scoreDeltas).length > 0 && (
              <span className="ml-1.5 text-slate-500">
                ·{' '}
                {Object.entries(lastMove.scoreDeltas)
                  .map(([pid, d]) => {
                    const who = players.find((pl) => pl.id === pid)?.displayName ?? 'Player';
                    return `${who} ${d > 0 ? `+${d}` : d}`;
                  })
                  .join(', ')}
              </span>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
