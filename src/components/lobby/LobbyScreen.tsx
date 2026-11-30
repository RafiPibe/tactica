import { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  Plus,
  Settings2,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { ALL_COLORS, COLOR_PALETTE, type PlayerColor } from '@engine/types.ts';
import type { LobbyPatch, LobbyPlayer, RoomInfo } from '@/lib/transport';

interface LobbyScreenProps {
  room: RoomInfo;
  players: LobbyPlayer[];
  myUserId: string | null;
  onlineUserIds: Set<string>;
  busy: boolean;
  error: string | null;
  onUpdateLobby: (patch: LobbyPatch) => void;
  onStartGame: () => void;
  onLeave: () => void;
  onClearError: () => void;
}

export function LobbyScreen({
  room,
  players,
  myUserId,
  onlineUserIds,
  busy,
  error,
  onUpdateLobby,
  onStartGame,
  onLeave,
  onClearError,
}: LobbyScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isHost = room.hostId === myUserId;
  const myPlayer = players.find((p) => p.userId === myUserId && !p.isBot) ?? null;
  const takenColors = new Set(players.map((p) => p.color));
  const openSeats = Math.max(0, room.settings.maxPlayers - players.length);
  const unreadyHumans = players.filter(
    (p) => !p.isBot && p.userId !== room.hostId && !p.isReady,
  );
  const canStart = isHost && players.length >= 2 && unreadyHumans.length === 0;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // ignore
    }
  };

  const copyInviteLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', room.code);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="tacta-grid-bg flex min-h-screen flex-col items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-3xl border border-slate-800/90 bg-[#0d1018]/94 p-6 shadow-2xl backdrop-blur-xl">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-400">
              Match Lobby
            </span>
            <div className="mt-1 flex items-center gap-3">
              <button
                type="button"
                onClick={copyCode}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-1.5 font-mono text-2xl font-black tracking-[0.2em] text-white transition hover:border-cyan-400"
                title="Copy Room Code"
              >
                {room.code}
                {copiedCode ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4 text-slate-400" />
                )}
              </button>

              <button
                type="button"
                onClick={copyInviteLink}
                className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/50 hover:text-white"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Invite Copied!</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Copy Invite Link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave Lobby
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
            <span>{error}</span>
            <button type="button" onClick={onClearError} className="text-rose-300 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
          {/* Seats Grid */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Players &amp; Bots ({players.length}/{room.settings.maxPlayers})
              </h2>
              {isHost && openSeats > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onUpdateLobby({ addBot: true })}
                  className="flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-500/15 px-2.5 py-1 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add AI Bot
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {players.map((p) => {
                const palette = COLOR_PALETTE[p.color];
                const isPlayerHost = p.userId === room.hostId;
                const isMe = p.userId === myUserId && !p.isBot;
                const canEditColor = isMe || (isHost && p.isBot);
                const isOnline = p.isBot || (p.userId ? onlineUserIds.has(p.userId) : false);

                return (
                  <div
                    key={p.id}
                    className="rounded-2xl border bg-slate-900/70 p-3.5 transition"
                    style={{
                      borderColor: palette.border,
                      boxShadow: isMe ? `0 0 18px ${palette.softBg}` : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="flex h-8 w-8 items-center justify-center rounded-xl"
                          style={{ backgroundColor: palette.softBg, color: palette.hex }}
                        >
                          {p.isBot ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-white">{p.displayName}</span>
                            {isPlayerHost && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                <Crown className="h-2.5 w-2.5" />
                                HOST
                              </span>
                            )}
                            {p.isBot && (
                              <span className="rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-bold text-purple-300">
                                AI BOT
                              </span>
                            )}
                            {isMe && (
                              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                            <span className="flex items-center gap-1">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isOnline ? 'bg-emerald-400' : 'bg-amber-400'
                                }`}
                              />
                              {isOnline ? 'Connected' : 'Connecting...'}
                            </span>
                            <span>·</span>
                            <span style={{ color: palette.text }}>{palette.label}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {!isPlayerHost && (
                          <span
                            className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                              p.isReady
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {p.isReady ? 'Ready' : 'Not Ready'}
                          </span>
                        )}

                        {isHost && !isMe && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onUpdateLobby({ removePlayerId: p.id })}
                            title="Remove from lobby"
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Neon Color Picker */}
                    {canEditColor && (
                      <div className="mt-3 flex items-center gap-2 border-t border-slate-800/80 pt-2.5">
                        <span className="text-[11px] text-slate-500">Deck Color:</span>
                        <div className="flex items-center gap-1.5">
                          {ALL_COLORS.map((col: PlayerColor) => {
                            const entry = COLOR_PALETTE[col];
                            const selected = p.color === col;
                            const takenByOther = takenColors.has(col) && !selected;
                            return (
                              <button
                                key={col}
                                type="button"
                                disabled={busy || takenByOther}
                                onClick={() =>
                                  onUpdateLobby({
                                    color: col,
                                    targetPlayerId: p.id,
                                  })
                                }
                                title={takenByOther ? `${entry.label} (taken)` : entry.label}
                                className={`h-5 w-5 rounded-full transition ${
                                  selected
                                    ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                                    : takenByOther
                                      ? 'cursor-not-allowed opacity-20'
                                      : 'opacity-75 hover:scale-110 hover:opacity-100'
                                }`}
                                style={{ backgroundColor: entry.hex }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Empty open seats */}
              {Array.from({ length: openSeats }).map((_, idx) => (
                <div
                  key={`open_${idx}`}
                  className="flex items-center justify-between rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-3 text-xs text-slate-500"
                >
                  <span>Open Seat — share code {room.code} for a friend to join</span>
                  {isHost && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUpdateLobby({ addBot: true })}
                      className="font-semibold text-purple-300 hover:text-purple-200"
                    >
                      + Bot
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Right Panel: Match Settings & Start */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                <Settings2 className="h-4 w-4 text-cyan-400" />
                <span>Match Settings</span>
              </div>

              {/* Total Seats */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-300">Max Players / Bots</span>
                  <span className="font-mono font-bold text-white">
                    {room.settings.maxPlayers} seats
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={!isHost || busy || n < players.length}
                      onClick={() => onUpdateLobby({ settings: { maxPlayers: n } })}
                      className={`rounded-lg py-1.5 font-mono text-xs font-bold transition ${
                        room.settings.maxPlayers === n
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-900 text-slate-400 hover:bg-slate-800 disabled:opacity-40'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Deck Length */}
              <div>
                <span className="mb-1.5 block text-xs text-slate-300">Deck Mode</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'standard', label: 'Standard (18)' },
                      { id: 'quick', label: 'Quick (6)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isHost || busy}
                      onClick={() => onUpdateLobby({ settings: { deckMode: opt.id } })}
                      className={`rounded-lg py-2 text-xs font-semibold transition ${
                        room.settings.deckMode === opt.id
                          ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/60'
                          : 'bg-slate-900 text-slate-400 hover:bg-slate-800 disabled:opacity-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Table Boundaries */}
              <div>
                <span className="mb-1.5 block text-xs text-slate-300">Table Surface</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'unlimited', label: 'Unlimited Canvas' },
                      { id: 'bounded', label: 'Bounded Table' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isHost || busy}
                      onClick={() => onUpdateLobby({ settings: { tableMode: opt.id } })}
                      className={`rounded-lg py-2 text-xs font-semibold transition ${
                        room.settings.tableMode === opt.id
                          ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/60'
                          : 'bg-slate-900 text-slate-400 hover:bg-slate-800 disabled:opacity-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-800 pt-4">
              {isHost ? (
                <>
                  <button
                    type="button"
                    disabled={!canStart || busy}
                    onClick={onStartGame}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-3 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {busy ? 'Starting...' : 'Start Match'}
                  </button>
                  {players.length < 2 && (
                    <p className="mt-2 text-center text-[11px] text-amber-300">
                      Add a bot or wait for at least 1 friend to start.
                    </p>
                  )}
                  {unreadyHumans.length > 0 && (
                    <p className="mt-2 text-center text-[11px] text-amber-300">
                      Waiting for {unreadyHumans.map((u) => u.displayName).join(', ')} to mark Ready.
                    </p>
                  )}
                </>
              ) : (
                myPlayer && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUpdateLobby({ isReady: !myPlayer.isReady })}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                      myPlayer.isReady
                        ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                    }`}
                  >
                    <Check className="h-4 w-4" />
                    {myPlayer.isReady ? 'Ready (Click to Cancel)' : 'Mark Ready'}
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
