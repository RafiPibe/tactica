import { useState, type FormEvent } from 'react';
import { Bot, Cloud, CloudOff, HelpCircle, Play, Plus, Users, X } from 'lucide-react';
import { STARTER_CARD } from '@engine/cards.ts';
import type { TransportMode } from '@/lib/transport';
import { TactaCardSvg } from '../board/TactaCardSvg';

interface HomeScreenProps {
  transportMode: TransportMode;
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
  const [showSetupModal, setShowSetupModal] = useState(false);

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    if (roomCode.trim().length < 4) return;
    onJoinRoom(roomCode.trim().toUpperCase());
  };

  return (
    <div className="tacta-grid-bg relative flex min-h-screen flex-col items-center justify-center overflow-hidden p-4">
      {/* Decorative tilted background Tacta cards */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-25">
        <svg className="h-full w-full" viewBox="-500 -350 1000 700" preserveAspectRatio="xMidYMid slice">
          <TactaCardSvg cardDefId={STARTER_CARD.id} color="starter" x={-290} y={-110} rotationDeg={-18} />
          <TactaCardSvg cardDefId="tacta_06" color="blue" x={-215} y={-20} rotationDeg={27} />
          <TactaCardSvg cardDefId="tacta_12" color="purple" x={280} y={90} rotationDeg={15} flipped />
          <TactaCardSvg cardDefId="tacta_18" color="pink" x={210} y={-125} rotationDeg={-30} />
        </svg>
      </div>

      {/* Top status bar */}
      <div className="relative z-10 mb-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setShowSetupModal(true)}
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-md transition ${
            transportMode === 'supabase'
              ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300 hover:bg-emerald-900/60'
              : 'border-cyan-500/30 bg-slate-900/80 text-cyan-200 hover:border-cyan-400/60'
          }`}
        >
          {transportMode === 'supabase' ? (
            <>
              <Cloud className="h-3.5 w-3.5" />
              <span>Online · Supabase Connected</span>
            </>
          ) : (
            <>
              <CloudOff className="h-3.5 w-3.5 text-amber-400" />
              <span>Local &amp; Multi-Tab Mode (Setup Supabase Online →)</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          className="flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/80 px-3 py-1 text-xs font-medium text-slate-300 backdrop-blur-md transition hover:border-slate-500 hover:text-white"
        >
          <HelpCircle className="h-3.5 w-3.5 text-cyan-400" />
          How to Play
        </button>
      </div>

      {/* Main Card */}
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-800/90 bg-[#0d1018]/92 p-7 shadow-2xl backdrop-blur-xl">
        <div className="mb-6 text-center">
          <h1 className="bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400 bg-clip-text text-5xl font-black tracking-[0.18em] text-transparent">
            TACTA
          </h1>
          <p className="mt-2 text-xs text-slate-400">
            Flip, twist &amp; overlap neon cards · Claim the most visible dots
          </p>
        </div>

        {error && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={onClearError}
              className="rounded p-0.5 text-rose-300 hover:bg-rose-900/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Display Name */}
        <label className="mb-4 block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
            Your Nickname
          </span>
          <input
            type="text"
            value={displayName}
            maxLength={24}
            onChange={(e) => onChangeDisplayName(e.target.value)}
            placeholder="Enter nickname"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm font-medium text-white outline-none transition focus:border-cyan-400"
          />
        </label>

        {/* Primary Create Actions */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={onCreateRoom}
            disabled={busy}
            className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Create Lobby
          </button>

          <button
            type="button"
            onClick={onQuickSolo}
            disabled={busy}
            className="flex items-center justify-center gap-2 rounded-xl border border-purple-500/50 bg-purple-500/15 px-4 py-3 text-sm font-bold text-purple-200 transition hover:bg-purple-500/25 disabled:opacity-50"
          >
            <Bot className="h-4 w-4" />
            Solo vs Bot
          </button>
        </div>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-800" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Or Join Match
          </span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        {/* Join by Code */}
        <form onSubmit={handleJoin} className="flex gap-2">
          <div className="relative flex-1">
            <Users className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={roomCode}
              maxLength={6}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="ROOM CODE"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2.5 pl-9 pr-3 font-mono text-sm font-bold uppercase tracking-widest text-white outline-none transition placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 focus:border-cyan-400"
            />
          </div>
          <button
            type="submit"
            disabled={busy || roomCode.trim().length < 4}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            Join
          </button>
        </form>

        {transportMode === 'local' && (
          <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-500">
            Tip: Open a second tab in this browser and join with your room code to test multi-player
            sync locally, or connect Supabase for internet play.
          </p>
        )}
      </div>

      {/* Supabase Setup Modal */}
      {showSetupModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowSetupModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#10131c] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Supabase Online Setup</h3>
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs leading-relaxed text-slate-300">
              All SQL migrations, RLS policies, and the authoritative{' '}
              <code className="rounded bg-slate-800 px-1 py-0.5 text-cyan-300">room-action</code> Edge
              Function are ready in <code className="text-slate-200">supabase/</code>. To go live
              online:
            </p>
            <ol className="space-y-2 text-xs text-slate-300">
              <li>
                1. Create a free Supabase project and enable{' '}
                <strong className="text-white">Anonymous Sign-Ins</strong> under Authentication →
                Providers.
              </li>
              <li>
                2. Link and push from this folder:
                <pre className="mt-1.5 overflow-x-auto rounded-xl border border-slate-800 bg-black/60 p-3 font-mono text-[11px] text-cyan-300">
                  {`supabase login\nsupabase link --project-ref YOUR_REF\nsupabase db push\nsupabase functions deploy room-action --no-verify-jwt`}
                </pre>
              </li>
              <li>
                3. Copy <code className="text-slate-200">.env.example</code> to{' '}
                <code className="text-slate-200">.env</code> with{' '}
                <code className="text-cyan-300">VITE_SUPABASE_URL</code> and{' '}
                <code className="text-cyan-300">VITE_SUPABASE_ANON_KEY</code>, then restart Vite.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
