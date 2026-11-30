import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, HelpCircle, Play, Plus, X } from 'lucide-react';
import { STARTER_CARD } from '@engine/cards.ts';
import type { TransportMode } from '@/lib/transport';
import { TactaCardSvg } from '../board/TactaCardSvg';

interface HomeScreenProps {
  transportMode: TransportMode;
  /** Room code from an invite link, filled in for the player. */
  inviteCode: string | null;
  displayName: string;
  busy: boolean;
  error: string | null;
  onChangeDisplayName: (name: string) => void;
  onCreateRoom: () => void;
  onQuickSolo: () => void;
  onJoinRoom: (code: string) => void;
  onOpenHelp: () => void;
  onClearError: () => void;
}

export function HomeScreen({
  transportMode,
  inviteCode,
  displayName,
  busy,
  error,
  onChangeDisplayName,
  onCreateRoom,
  onQuickSolo,
  onJoinRoom,
  onOpenHelp,
  onClearError,
}: HomeScreenProps) {
  const [roomCode, setRoomCode] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);

  // Invite links fill in the code and send the player to the name box first
  useEffect(() => {
    if (!inviteCode) return;
    setRoomCode(inviteCode);
    nameRef.current?.focus();
    nameRef.current?.select();
  }, [inviteCode]);

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    if (roomCode.trim().length < 4) return;
    onJoinRoom(roomCode.trim().toUpperCase());
  };

  return (
    <div className="tacta-grid-bg relative flex min-h-screen items-center justify-center overflow-hidden p-6">
      {/* A few real cards scattered on the table */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="-600 -360 1200 720"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
      >
        <TactaCardSvg cardDefId={STARTER_CARD.id} color="starter" x={-470} y={-210} rotationDeg={-14} />
        <TactaCardSvg cardDefId="tacta_06" color="red" x={-400} y={230} rotationDeg={22} />
        <TactaCardSvg cardDefId="tacta_12" color="green" x={480} y={190} rotationDeg={-9} flipped />
        <TactaCardSvg cardDefId="tacta_18" color="orange" x={440} y={-240} rotationDeg={31} />
      </svg>

      <button
        type="button"
        onClick={onOpenHelp}
        className="absolute right-5 top-5 z-20 flex items-center gap-1.5 bg-white px-3 py-2 text-sm font-bold text-black shadow-[5px_5px_0_#162c9a] compact:right-2.5 compact:top-2.5 compact:px-2.5 compact:py-1.5 compact:text-xs"
      >
        <HelpCircle className="h-4 w-4" />
        How to play
      </button>

      <div className="relative z-10 grid w-full max-w-5xl grid-cols-[minmax(0,1fr)] items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,440px)] compact:gap-6">
        <div className="text-white">
          <div className="mb-6 h-20 w-20 rounded-full bg-sun compact:mb-3 compact:h-12 compact:w-12" aria-hidden />
          <h1 className="text-6xl font-extrabold leading-[0.9] tracking-tight sm:text-7xl lg:text-8xl compact:text-5xl">tactica</h1>
          <p className="mt-5 max-w-sm text-lg font-medium leading-relaxed compact:mt-3 compact:text-sm">
            Overlap cards, cover your rivals' dots and keep the most of yours showing.
          </p>
        </div>

        <div className="bg-white p-6 text-black shadow-[10px_10px_0_#162c9a] compact:p-4">
          {error && (
            <div className="mb-4 flex items-center justify-between gap-2 bg-[#f0452f] px-3 py-2 text-sm font-semibold text-white">
              <span>{error}</span>
              <button type="button" onClick={onClearError} aria-label="Dismiss" className="p-0.5">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {inviteCode && (
            <p className="mb-4 bg-sun px-3 py-2 text-sm font-bold">
              You're invited to room {inviteCode}. Enter your name, then press Join.
            </p>
          )}

          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">Your nickname</span>
            <input
              ref={nameRef}
              type="text"
              value={displayName}
              maxLength={24}
              onChange={(e) => onChangeDisplayName(e.target.value)}
              placeholder="Enter nickname"
              className="w-full border-2 border-black bg-white px-3 py-2.5 text-base font-semibold outline-none focus:bg-[#fff8dc]"
            />
          </label>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onCreateRoom}
              disabled={busy}
              className="flex items-center justify-center gap-2 whitespace-nowrap bg-sun px-3 py-3 text-sm font-extrabold compact:px-2 compact:text-xs disabled:opacity-50"
            >
              <Plus className="h-4 w-4 compact:hidden" />
              Create lobby
            </button>
            <button
              type="button"
              onClick={onQuickSolo}
              disabled={busy}
              className="flex items-center justify-center gap-2 whitespace-nowrap bg-black px-3 py-3 text-sm font-extrabold text-white compact:px-2 compact:text-xs disabled:opacity-50"
            >
              <Bot className="h-4 w-4 compact:hidden" />
              Solo vs bot
            </button>
          </div>

          <form onSubmit={handleJoin} className="mt-6 border-t-2 border-black pt-5 compact:mt-4 compact:pt-3">
            <span className="mb-1.5 block text-sm font-bold">Join a friend's game</span>
            <div className="flex gap-2">
              <input
                type="text"
                value={roomCode}
                maxLength={6}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                aria-label="Room code"
                className="min-w-0 flex-1 border-2 border-black bg-white px-3 py-2.5 text-base font-extrabold uppercase tracking-[0.2em] outline-none placeholder:font-semibold placeholder:tracking-normal placeholder:text-neutral-400 focus:bg-[#fff8dc]"
              />
              <button
                type="submit"
                disabled={busy || roomCode.trim().length < 4}
                className="flex items-center gap-1.5 border-2 border-black px-4 text-sm font-extrabold disabled:opacity-40"
              >
                <Play className="h-4 w-4" />
                Join
              </button>
            </div>
          </form>

          {transportMode === 'local' && (
            <p className="mt-4 text-xs font-medium leading-relaxed text-neutral-600">
              Offline mode: open a second tab and join with your room code to play against yourself.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
