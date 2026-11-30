import { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  HelpCircle,
  Link2,
  LogOut,
  Play,
  Plus,
  Settings2,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { ALL_COLORS, COLOR_PALETTE, type GameMode, type PlayerColor } from '@engine/types.ts';
import { colorLimit, lobbyStartError } from '@engine/modes.ts';

// The official Tacta variants, in the host's words
const MODES: Array<{ id: GameMode; label: string; blurb: string }> = [
  { id: 'classic', label: 'Basic', blurb: 'Everyone plays their own deck. Most dots showing wins.' },
  {
    id: 'limited',
    label: 'Limited Space',
    blurb: '3 short rounds, one suit each. Scores add up across rounds.',
  },
  {
    id: 'sabotage',
    label: 'Sabotage',
    blurb: 'Each player passes one suit to the player on their left. Play their cards to bury them, but only your colour scores.',
  },
  {
    id: 'teams',
    label: 'Team Play',
    blurb: 'Teams of two share a colour and split its deck. Teams take turns and win together. 4 or 6 players.',
  },
];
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
  onOpenHelp: () => void;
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
  onOpenHelp,
}: LobbyScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isHost = room.hostId === myUserId;
  const myPlayer = players.find((p) => p.userId === myUserId && !p.isBot) ?? null;
  const limit = colorLimit(room.settings);
  const isTeams = room.settings.mode === 'teams';
  const openSeats = Math.max(0, room.settings.maxPlayers - players.length);
  const unreadyHumans = players.filter(
    (p) => !p.isBot && p.userId !== room.hostId && !p.isReady,
  );
  const startError = lobbyStartError(room.settings, players);
  const canStart = isHost && !startError && unreadyHumans.length === 0;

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

  const optionClass = (active: boolean) =>
    `py-2 text-sm font-bold transition disabled:cursor-not-allowed ${
      active ? 'bg-black text-white' : 'border-2 border-black bg-white hover:bg-[#edeff5] disabled:opacity-40'
    }`;

  return (
    <div className="tacta-grid-bg flex min-h-screen flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white text-black shadow-[10px_10px_0_#162c9a]">
        {/* Header: black band with the room code */}
        <div className="flex flex-wrap items-center gap-3 bg-black px-6 py-5 text-white">
          <div className="mr-auto">
            <p className="text-sm font-semibold text-neutral-300">Room code</p>
            <button
              type="button"
              onClick={copyCode}
              className="flex items-center gap-2 text-4xl font-extrabold tracking-[0.15em]"
              title="Copy room code"
            >
              {room.code}
              {copiedCode ? <Check className="h-5 w-5 text-sun" /> : <Copy className="h-5 w-5 text-neutral-400" />}
            </button>
          </div>
          <button
            type="button"
            onClick={copyInviteLink}
            className="flex items-center gap-1.5 bg-sun px-3.5 py-2 text-sm font-extrabold text-black"
          >
            {copiedLink ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
            {copiedLink ? 'Link copied' : 'Copy invite link'}
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            className="flex items-center gap-1.5 border-2 border-white px-3.5 py-1.5 text-sm font-bold"
          >
            <HelpCircle className="h-4 w-4" />
            How to play
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 border-2 border-white px-3.5 py-1.5 text-sm font-bold"
          >
            <LogOut className="h-4 w-4" />
            Leave
          </button>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-2 bg-[#f0452f] px-6 py-2.5 text-sm font-semibold text-white">
            <span>{error}</span>
            <button type="button" onClick={onClearError} aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid md:grid-cols-[1.5fr_1fr]">
          {/* Seats */}
          <div className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-extrabold">
                Players {players.length}/{room.settings.maxPlayers}
              </h2>
              {isHost && openSeats > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onUpdateLobby({ addBot: true })}
                  className="flex items-center gap-1 border-2 border-black px-2.5 py-1 text-sm font-bold disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                  Add bot
                </button>
              )}
            </div>

            <div className="space-y-3">
              {players.map((p) => {
                const palette = COLOR_PALETTE[p.color];
                const isPlayerHost = p.userId === room.hostId;
                const isMe = p.userId === myUserId && !p.isBot;
                const canEditColor = isMe || (isHost && p.isBot);
                const isOnline = p.isBot || (p.userId ? onlineUserIds.has(p.userId) : false);

                return (
                  <div key={p.id} className="flex border-2 border-black">
                    <div className="w-3 shrink-0" style={{ backgroundColor: palette.hex }} />
                    <div className="min-w-0 flex-1 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {p.isBot ? <Bot className="h-5 w-5 shrink-0" /> : <User className="h-5 w-5 shrink-0" />}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-base font-extrabold">{p.displayName}</span>
                              {isPlayerHost && (
                                <span className="inline-flex items-center gap-0.5 bg-sun px-1.5 py-0.5 text-[11px] font-bold">
                                  <Crown className="h-3 w-3" />
                                  host
                                </span>
                              )}
                              {isMe && <span className="bg-black px-1.5 py-0.5 text-[11px] font-bold text-white">you</span>}
                            </div>
                            <p className="mt-0.5 text-xs font-medium text-neutral-600">
                              {isTeams ? `Team ${palette.label}, ` : ''}
                              {p.isBot ? 'computer player' : isOnline ? 'connected' : 'connecting…'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {!isPlayerHost && (
                            <span
                              className={`px-2 py-1 text-xs font-bold ${
                                p.isReady ? 'bg-black text-white' : 'bg-[#edeff5] text-neutral-600'
                              }`}
                            >
                              {p.isReady ? 'Ready' : 'Not ready'}
                            </span>
                          )}
                          {isHost && !isMe && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onUpdateLobby({ removePlayerId: p.id })}
                              title="Remove from lobby"
                              className="p-1.5 hover:bg-[#edeff5]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {canEditColor && (
                        <div className="mt-3 flex items-center gap-2">
                          <span className="text-xs font-semibold text-neutral-600">Colour</span>
                          {ALL_COLORS.map((col: PlayerColor) => {
                            const entry = COLOR_PALETTE[col];
                            const selected = p.color === col;
                            const takenByOther =
                              !selected &&
                              players.filter((o) => o.color === col && o.id !== p.id).length >= limit;
                            return (
                              <button
                                key={col}
                                type="button"
                                disabled={busy || takenByOther}
                                onClick={() => onUpdateLobby({ color: col, targetPlayerId: p.id })}
                                title={takenByOther ? `${entry.label} (taken)` : entry.label}
                                aria-label={entry.label}
                                aria-pressed={selected}
                                className={`h-6 w-6 transition ${
                                  selected
                                    ? 'outline-3 outline-offset-2 outline-black'
                                    : takenByOther
                                      ? 'cursor-not-allowed opacity-20'
                                      : 'hover:scale-110'
                                }`}
                                style={{ backgroundColor: entry.hex }}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {Array.from({ length: openSeats }).map((_, idx) => (
                <div
                  key={`open_${idx}`}
                  className="flex items-center justify-between border-2 border-dashed border-neutral-400 px-4 py-3 text-sm font-medium text-neutral-600"
                >
                  <span>Open seat. Share the code {room.code} with a friend.</span>
                  {isHost && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUpdateLobby({ addBot: true })}
                      className="font-bold text-black"
                    >
                      Add bot
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Settings and start */}
          <div className="flex flex-col border-t-2 border-black bg-[#f4f5f9] p-6 md:border-l-2 md:border-t-0">
            <h2 className="mb-4 flex items-center gap-2 text-xl font-extrabold">
              <Settings2 className="h-5 w-5" />
              Match settings
            </h2>

            <div className="space-y-5">
              <div>
                <span className="mb-2 block text-sm font-bold">Game mode</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isHost || busy}
                      onClick={() => onUpdateLobby({ settings: { mode: m.id } })}
                      className={optionClass(room.settings.mode === m.id)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm font-medium leading-snug text-neutral-700">
                  {MODES.find((m) => m.id === room.settings.mode)?.blurb}
                </p>
              </div>

              <div>
                <span className="mb-2 block text-sm font-bold">Seats</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={!isHost || busy || n < players.length}
                      onClick={() => onUpdateLobby({ settings: { maxPlayers: n } })}
                      className={optionClass(room.settings.maxPlayers === n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Round: Limited Space and Sabotage fix their own decks */}
              {(room.settings.mode === 'classic' || isTeams) && (
              <div>
                <span className="mb-2 block text-sm font-bold">Deck</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'standard', label: '3 suits' },
                      { id: 'twoSuits', label: '2 suits' },
                      { id: 'quick', label: '1 suit' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isHost || busy}
                      onClick={() => onUpdateLobby({ settings: { deckMode: opt.id } })}
                      className={optionClass(room.settings.deckMode === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              )}

              <div>
                <span className="mb-2 block text-sm font-bold">Table</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'unlimited', label: 'No edges' },
                      { id: 'bounded', label: 'Fixed table' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isHost || busy}
                      onClick={() => onUpdateLobby({ settings: { tableMode: opt.id } })}
                      className={optionClass(room.settings.tableMode === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-auto pt-6">
              {isHost ? (
                <>
                  <button
                    type="button"
                    disabled={!canStart || busy}
                    onClick={onStartGame}
                    className="flex w-full items-center justify-center gap-2 bg-sun px-4 py-3.5 text-base font-extrabold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {busy ? 'Starting…' : 'Start Match'}
                  </button>
                  {startError && (
                    <p className="mt-2 text-center text-sm font-medium text-neutral-600">
                      {players.length < 2 ? 'Add a bot or wait for a friend to join.' : startError}
                    </p>
                  )}
                  {unreadyHumans.length > 0 && (
                    <p className="mt-2 text-center text-sm font-medium text-neutral-600">
                      Waiting for {unreadyHumans.map((u) => u.displayName).join(', ')} to get ready.
                    </p>
                  )}
                </>
              ) : (
                myPlayer && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUpdateLobby({ isReady: !myPlayer.isReady })}
                    className={`flex w-full items-center justify-center gap-2 px-4 py-3.5 text-base font-extrabold ${
                      myPlayer.isReady ? 'bg-black text-white' : 'bg-sun text-black'
                    }`}
                  >
                    <Check className="h-4 w-4" />
                    {myPlayer.isReady ? "Ready, tap to undo" : 'Mark Ready'}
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
