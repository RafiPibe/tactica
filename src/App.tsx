import { useCallback, useEffect, useMemo, useState } from 'react';
import { getLegalPlacementsForCard } from '@engine/rules.ts';
import type { MoveIntent } from '@engine/types.ts';
import { GameBoard } from './components/board/GameBoard';
import { HowToPlayModal } from './components/common/HowToPlayModal';
import { GameOverModal } from './components/hud/GameOverModal';
import { HandDock } from './components/hud/HandDock';
import { Scoreboard } from './components/hud/Scoreboard';
import { HomeScreen } from './components/lobby/HomeScreen';
import { LobbyScreen } from './components/lobby/LobbyScreen';
import { useGameRoom } from './hooks/useGameRoom';

export function App() {
  const {
    transportMode,
    userId,
    displayName,
    setDisplayName,
    snapshot,
    onlineUserIds,
    busy,
    error,
    clearError,
    createRoom,
    createQuickSoloRoom,
    joinRoom,
    updateLobby,
    startGame,
    submitMove,
    rematch,
    leaveRoom,
  } = useGameRoom();

  const [helpOpen, setHelpOpen] = useState(false);
  const [selectedChoice, setSelectedChoice] = useState<'top' | 'bottom'>('top');
  const [flipped, setFlipped] = useState(false);
  const [lockedTargetKey, setLockedTargetKey] = useState<string | null>(null);
  const [variantIdx, setVariantIdx] = useState(0);
  const [isolatedRotationDeg, setIsolatedRotationDeg] = useState(0);
  const [showHints, setShowHints] = useState(true);
  const [highlightDotsMode, setHighlightDotsMode] = useState(false);

  const room = snapshot?.room ?? null;
  const players = snapshot?.players ?? [];
  const boardCards = snapshot?.boardCards ?? [];
  const myHand = snapshot?.myHand ?? null;

  const myPlayer = useMemo(
    () => players.find((p) => p.userId === userId && !p.isBot) ?? null,
    [players, userId],
  );

  const activeTurnPlayerId =
    room && room.status === 'playing' ? room.turnOrder[room.currentTurnIndex] ?? null : null;
  const activeTurnPlayer = useMemo(
    () => players.find((p) => p.id === activeTurnPlayerId) ?? null,
    [players, activeTurnPlayerId],
  );
  const isMyTurn = Boolean(
    room?.status === 'playing' && myPlayer && activeTurnPlayerId === myPlayer.id,
  );

  // Sync default hint setting and reset inspect mode when room status shifts
  useEffect(() => {
    if (room?.settings) {
      setShowHints(room.settings.showHintsByDefault);
    }
    if (room?.status !== 'finished') {
      setHighlightDotsMode(false);
    }
  }, [room?.id, room?.status, room?.settings]);

  // Reset locked target & orientation whenever turn advances
  useEffect(() => {
    setLockedTargetKey(null);
    setVariantIdx(0);
    setIsolatedRotationDeg(0);
  }, [room?.turnNumber, selectedChoice, flipped]);

  // Ensure selectedChoice stays valid when hand has 1 card
  const effectiveChoice: 'top' | 'bottom' = useMemo(() => {
    if (!myHand) return 'top';
    if (selectedChoice === 'top' && !myHand.topCardId && myHand.bottomCardId) return 'bottom';
    if (selectedChoice === 'bottom' && !myHand.bottomCardId && myHand.topCardId) return 'top';
    return selectedChoice;
  }, [myHand, selectedChoice]);

  const selectedCardId = useMemo(() => {
    if (!myHand) return null;
    return effectiveChoice === 'top' ? myHand.topCardId : myHand.bottomCardId;
  }, [myHand, effectiveChoice]);

  const legalPlacements = useMemo(() => {
    if (!room || room.status !== 'playing' || !isMyTurn || !selectedCardId) return [];
    return getLegalPlacementsForCard(
      boardCards,
      selectedCardId,
      effectiveChoice,
      flipped,
      room.settings,
    );
  }, [room, isMyTurn, selectedCardId, boardCards, effectiveChoice, flipped]);

  const oppositeSideLegalCount = useMemo(() => {
    if (!room || room.status !== 'playing' || !isMyTurn || !selectedCardId) return 0;
    return getLegalPlacementsForCard(
      boardCards,
      selectedCardId,
      effectiveChoice,
      !flipped,
      room.settings,
    ).length;
  }, [room, isMyTurn, selectedCardId, boardCards, effectiveChoice, flipped]);

  const isIsolatedMode = Boolean(
    isMyTurn &&
      selectedCardId &&
      legalPlacements.length === 0 &&
      oppositeSideLegalCount === 0,
  );

  const lockedPlacementsList = useMemo(() => {
    if (!lockedTargetKey) return [];
    return legalPlacements.filter(
      (p) => `${p.targetBoardCardId}:${p.targetShapeId}` === lockedTargetKey,
    );
  }, [lockedTargetKey, legalPlacements]);

  const lockedPlacement =
    lockedPlacementsList.length > 0
      ? lockedPlacementsList[variantIdx % lockedPlacementsList.length]
      : null;

  const handleSelectTarget = useCallback(
    (targetBoardCardId: string, targetShapeId: string) => {
      const key = `${targetBoardCardId}:${targetShapeId}`;
      if (lockedTargetKey === key) {
        const count = legalPlacements.filter(
          (p) => `${p.targetBoardCardId}:${p.targetShapeId}` === key,
        ).length;
        if (count > 1) {
          setVariantIdx((v) => (v + 1) % count);
        }
      } else {
        setLockedTargetKey(key);
        setVariantIdx(0);
      }
    },
    [lockedTargetKey, legalPlacements],
  );

  const handleConfirmPlacement = useCallback(
    async (intent: MoveIntent) => {
      if (busy) return;
      const res = await submitMove(intent);
      if (res) {
        setLockedTargetKey(null);
        setVariantIdx(0);
      }
    },
    [busy, submitMove],
  );

  const handleCycleVariant = useCallback(() => {
    if (isIsolatedMode) {
      setIsolatedRotationDeg((r) => (r + 45) % 360);
      return;
    }
    if (lockedPlacementsList.length > 1) {
      setVariantIdx((v) => (v + 1) % lockedPlacementsList.length);
    }
  }, [isIsolatedMode, lockedPlacementsList.length]);

  // Keyboard shortcuts during active gameplay
  useEffect(() => {
    if (!room || room.status !== 'playing' || !isMyTurn) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();

      if (key === 'f') {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (key === 'r') {
        e.preventDefault();
        handleCycleVariant();
      } else if (key === 'escape') {
        setLockedTargetKey(null);
      } else if (key === 'tab') {
        e.preventDefault();
        setSelectedChoice((c) => (c === 'top' ? 'bottom' : 'top'));
      } else if (key === 'enter' && lockedPlacement) {
        e.preventDefault();
        handleConfirmPlacement(lockedPlacement.intent);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [room, isMyTurn, lockedPlacement, handleCycleVariant, handleConfirmPlacement]);

  if (!snapshot || !room) {
    return (
      <>
        <HomeScreen
          transportMode={transportMode}
          displayName={displayName}
          busy={busy}
          error={error}
          onChangeDisplayName={setDisplayName}
          onCreateRoom={() => createRoom()}
          onQuickSolo={() => createQuickSoloRoom()}
          onJoinRoom={joinRoom}
          onOpenHelp={() => setHelpOpen(true)}
          onClearError={clearError}
        />
        <HowToPlayModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      </>
    );
  }

  if (room.status === 'lobby') {
    return (
      <>
        <LobbyScreen
          room={room}
          players={players}
          myUserId={userId}
          onlineUserIds={onlineUserIds}
          busy={busy}
          error={error}
          onUpdateLobby={updateLobby}
          onStartGame={startGame}
          onLeave={leaveRoom}
          onClearError={clearError}
        />
        <HowToPlayModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      </>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090a0f]">
      <Scoreboard
        room={room}
        players={players}
        myPlayerId={myPlayer?.id ?? null}
        onlineUserIds={onlineUserIds}
        recentMoves={snapshot.recentMoves}
        onOpenHelp={() => setHelpOpen(true)}
        onLeave={leaveRoom}
      />

      {error && (
        <div className="fixed left-1/2 top-24 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/90 px-4 py-2 text-xs text-rose-200 shadow-xl">
          <span>{error}</span>
          <button
            type="button"
            onClick={clearError}
            className="rounded bg-rose-900/80 px-2 py-0.5 text-[11px] font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      <GameBoard
        boardCards={boardCards}
        players={players}
        myPlayer={myPlayer}
        settings={room.settings}
        isMyTurn={isMyTurn}
        selectedCardId={selectedCardId}
        selectedChoice={effectiveChoice}
        flipped={flipped}
        legalPlacements={legalPlacements}
        isIsolatedMode={isIsolatedMode}
        lockedTargetKey={lockedTargetKey}
        variantIdx={variantIdx}
        isolatedRotationDeg={isolatedRotationDeg}
        highlightDotsMode={highlightDotsMode}
        showHints={showHints}
        onToggleHints={() => setShowHints((s) => !s)}
        onSelectTarget={handleSelectTarget}
        onConfirmPlacement={handleConfirmPlacement}
        onClearLocked={() => setLockedTargetKey(null)}
      />

      {room.status === 'playing' && (
        <HandDock
          myPlayer={myPlayer}
          activeTurnPlayer={activeTurnPlayer}
          myHand={myHand}
          isMyTurn={isMyTurn}
          busy={busy}
          selectedChoice={effectiveChoice}
          flipped={flipped}
          legalCount={legalPlacements.length}
          oppositeSideLegalCount={oppositeSideLegalCount}
          isIsolatedMode={isIsolatedMode}
          isolatedRotationDeg={isolatedRotationDeg}
          lockedPlacement={lockedPlacement}
          lockedVariantCount={lockedPlacementsList.length}
          variantIdx={variantIdx}
          onSelectChoice={setSelectedChoice}
          onToggleFlip={() => setFlipped((f) => !f)}
          onCycleVariant={handleCycleVariant}
          onConfirmLocked={() => {
            if (lockedPlacement) handleConfirmPlacement(lockedPlacement.intent);
          }}
          onCancelLocked={() => setLockedTargetKey(null)}
        />
      )}

      <GameOverModal
        room={room}
        players={players}
        isHost={room.hostId === userId}
        busy={busy}
        inspecting={highlightDotsMode}
        onToggleInspect={() => setHighlightDotsMode((h) => !h)}
        onRematch={rematch}
        onLeave={leaveRoom}
      />

      <HowToPlayModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}

export default App;
