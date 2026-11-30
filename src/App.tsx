import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getLegalPlacementsForCard } from '@engine/rules.ts';
import { COLOR_PALETTE, type MoveIntent } from '@engine/types.ts';
import { GameBoard } from './components/board/GameBoard';
import { HowToPlayModal } from './components/common/HowToPlayModal';
import { GameOverModal } from './components/hud/GameOverModal';
import { HandDock } from './components/hud/HandDock';
import { Scoreboard } from './components/hud/Scoreboard';
import { HomeScreen } from './components/lobby/HomeScreen';
import { LobbyScreen } from './components/lobby/LobbyScreen';
import { useGameRoom } from './hooks/useGameRoom';
import { playSound } from './lib/sound';

export function App() {
  const {
    transportMode,
    userId,
    displayName,
    setDisplayName,
    snapshot,
    onlineUserIds,
    inviteCode,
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
  // Drag from hand: `dragging` drives the board, `hiddenChoice` keeps the card out of the hand until the move lands
  const [dragging, setDragging] = useState(false);
  const [hiddenChoice, setHiddenChoice] = useState<'top' | 'bottom' | null>(null);
  const [returnKey, setReturnKey] = useState(0);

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

  // Sound cues for things every player sees: cards landing, turn changes, game end
  const boardCount = boardCards.length;
  const prevBoardCount = useRef(boardCount);
  useEffect(() => {
    if (boardCount > prevBoardCount.current && prevBoardCount.current > 0) playSound('place');
    prevBoardCount.current = boardCount;
  }, [boardCount]);

  useEffect(() => {
    if (activeTurnPlayerId) playSound(isMyTurn ? 'yourTurn' : 'otherTurn');
  }, [activeTurnPlayerId, room?.turnNumber, isMyTurn]);

  useEffect(() => {
    if (room?.status === 'finished') playSound('gameOver');
  }, [room?.status]);

  // Mid-game leavers keep their seat but drop offline; with no bots, the match can't go on without them.
  // Every other real person has left (a bot took their seat) or dropped offline
  const otherPeople = players.filter((p) => p.id !== myPlayer?.id && (!p.isBot || p.hasLeft));
  const othersGone = Boolean(
    room?.status === 'playing' &&
      myPlayer &&
      otherPeople.length > 0 &&
      otherPeople.every((p) => p.hasLeft || !(p.userId && onlineUserIds.has(p.userId))),
  );

  // "Name left" notice the moment a bot takes over someone's seat
  const [leftNotice, setLeftNotice] = useState<string | null>(null);
  const leftIds = players.filter((p) => p.hasLeft).map((p) => p.id).join();
  const prevLeftIds = useRef(leftIds);
  useEffect(() => {
    const before = new Set(prevLeftIds.current.split(','));
    prevLeftIds.current = leftIds;
    const newcomer = players.find((p) => p.hasLeft && !before.has(p.id));
    if (!newcomer) return;
    setLeftNotice(`${newcomer.displayName} left. A bot is playing their cards.`);
    const t = window.setTimeout(() => setLeftNotice(null), 4000);
    return () => window.clearTimeout(t);
    // players is read only when the set of leavers changes
  }, [leftIds]);
  const [aloneNotice, setAloneNotice] = useState<'hidden' | 'shown' | 'dismissed'>('hidden');

  // Limited Space: the table clears between rounds, so say why
  const [roundNotice, setRoundNotice] = useState<number | null>(null);
  const currentRound = room?.status === 'playing' ? room.round : 1;
  useEffect(() => {
    if (currentRound <= 1) return;
    setRoundNotice(currentRound);
    const t = window.setTimeout(() => setRoundNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [currentRound]);
  useEffect(() => {
    if (!othersGone) {
      setAloneNotice('hidden');
      return;
    }
    // Pressing Leave is final; a dropped connection gets a grace period in case it's a quick refresh
    const delay = otherPeople.every((p) => p.hasLeft) ? 0 : 5000;
    const t = window.setTimeout(() => setAloneNotice((n) => (n === 'hidden' ? 'shown' : n)), delay);
    return () => window.clearTimeout(t);
    // otherPeople only matters when othersGone flips
  }, [othersGone]);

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

  const handleDragStart = useCallback((choice: 'top' | 'bottom') => {
    playSound('pickup');
    setSelectedChoice(choice);
    setLockedTargetKey(null);
    setHiddenChoice(choice);
    setDragging(true);
  }, []);

  const handleDragTarget = useCallback((key: string | null) => {
    if (key) playSound('snap');
    setLockedTargetKey(key);
    setVariantIdx(0);
  }, []);

  const handleDrop = useCallback(
    async (intent: MoveIntent | null) => {
      setDragging(false);
      if (intent) await handleConfirmPlacement(intent);
      else {
        setLockedTargetKey(null);
        setReturnKey((k) => k + 1);
        playSound('return');
      }
      setHiddenChoice(null);
    },
    [handleConfirmPlacement],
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
        playSound('flip');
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
          inviteCode={inviteCode}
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
          onOpenHelp={() => setHelpOpen(true)}
        />
        <HowToPlayModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      </>
    );
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-cobalt">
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
        <div className="fixed left-1/2 top-20 z-40 flex -translate-x-1/2 items-center gap-3 bg-[#f0452f] px-4 py-2 text-sm font-semibold text-white shadow-[6px_6px_0_#162c9a]">
          <span>{error}</span>
          <button
            type="button"
            onClick={clearError}
            className="bg-white px-2 py-0.5 text-xs font-bold text-black"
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
        dragging={dragging}
        onDragTarget={handleDragTarget}
        onDrop={handleDrop}
      />

      {room.status === 'playing' &&
        (isMyTurn ? (
          <div
            key={`turn-${room.turnNumber}`}
            className="turn-badge intro pointer-events-none fixed z-40 grid h-[168px] w-[168px] place-items-center rounded-full bg-sun text-center text-black compact:h-20 compact:w-20"
          >
            <div>
              <div className="text-[32px] font-extrabold leading-none compact:text-base">
                Your
                <br />
                turn
              </div>
              <div className="mt-1.5 text-xs font-semibold compact:hidden">
                {myHand?.cardsRemaining ?? myPlayer?.cardsRemaining ?? 0} cards left
              </div>
            </div>
          </div>
        ) : (
          activeTurnPlayer && (
            <div
              key={`turn-${room.turnNumber}`}
              className="turn-badge intro pointer-events-none fixed z-40 grid h-28 w-28 place-items-center rounded-full p-3 text-center text-black compact:h-20 compact:w-20 compact:p-2"
              style={{ backgroundColor: COLOR_PALETTE[activeTurnPlayer.color].hex }}
            >
              <div className="w-full text-sm font-extrabold leading-tight [overflow-wrap:anywhere] compact:text-[11px]">
                <span className="block">{activeTurnPlayer.displayName}</span>
                is playing
              </div>
            </div>
          )
        ))}

      {room.status === 'playing' && (
        <p className="pointer-events-none fixed inset-x-4 bottom-[196px] z-20 compact:hidden text-[15px] font-medium leading-relaxed text-white lg:bottom-8 lg:left-8 lg:right-auto lg:max-w-[360px] [&_kbd]:mx-0.5 [&_kbd]:bg-white [&_kbd]:px-1.5 [&_kbd]:font-[inherit] [&_kbd]:font-extrabold [&_kbd]:text-cobalt">
          {!isMyTurn ? (
            <>Watch the table. Your hand is ready for your next turn.</>
          ) : lockedPlacement ? (
            <>
              Press <kbd>Enter</kbd> to place, <kbd>R</kbd> for another angle or <kbd>Esc</kbd> to
              cancel.
            </>
          ) : legalPlacements.length > 0 ? (
            <>
              Drag a card from your hand onto a matching shape. Press <kbd>F</kbd> to flip it and{' '}
              <kbd>Tab</kbd> to switch cards.
            </>
          ) : oppositeSideLegalCount > 0 ? (
            <>
              This side doesn't fit anywhere. Press <kbd>F</kbd> to flip the card.
            </>
          ) : isIsolatedMode ? (
            <>
              Nothing on the table matches, so drop the card on any open space. Press <kbd>R</kbd>{' '}
              to rotate it.
            </>
          ) : null}
        </p>
      )}

      {room.status === 'playing' && (
        <HandDock
          myPlayer={myPlayer}
          myHand={myHand}
          isMyTurn={isMyTurn}
          busy={busy}
          selectedChoice={effectiveChoice}
          flipped={flipped}
          lockedPlacement={lockedPlacement}
          lockedVariantCount={lockedPlacementsList.length}
          variantIdx={variantIdx}
          draggingChoice={hiddenChoice}
          returnKey={returnKey}
          onDragStart={handleDragStart}
          onSelectChoice={setSelectedChoice}
          onToggleFlip={() => {
            setFlipped((f) => !f);
            playSound('flip');
          }}
          onCycleVariant={handleCycleVariant}
          onConfirmLocked={() => {
            if (lockedPlacement) handleConfirmPlacement(lockedPlacement.intent);
          }}
          onCancelLocked={() => setLockedTargetKey(null)}
        />
      )}

      {leftNotice && (
        <div
          role="status"
          className="how-to-step pointer-events-none fixed left-1/2 top-24 z-40 -translate-x-1/2 bg-black px-4 py-2.5 text-sm font-bold text-white shadow-[6px_6px_0_#162c9a] compact:top-auto compact:bottom-[156px]"
        >
          {leftNotice}
        </div>
      )}

      {roundNotice && (
        <div
          role="status"
          className="how-to-step pointer-events-none fixed left-1/2 top-6 z-40 -translate-x-1/2 bg-white px-5 py-3 text-center text-black shadow-[6px_6px_0_#162c9a] compact:top-auto compact:bottom-[156px]"
        >
          <div className="text-xl font-extrabold">Round {roundNotice} of 3</div>
          <div className="text-sm font-medium text-neutral-600">Scores are banked. New suit, fresh table.</div>
        </div>
      )}

      {aloneNotice === 'shown' && (
        <div className="fixed inset-0 z-50 flex overflow-y-auto bg-black/50 p-4">
          <div
            role="alertdialog"
            aria-labelledby="alone-title"
            className="m-auto w-full max-w-sm bg-white p-6 text-black shadow-[10px_10px_0_#162c9a]"
          >
            <h2 id="alone-title" className="text-2xl font-extrabold">
              Everyone else has left
            </h2>
            <p className="mt-2 text-sm font-medium leading-relaxed text-neutral-700">
              You're the only person still here. Keep playing against bots, who take over the
              empty seats, or head home and start a new game.
            </p>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={leaveRoom} className="bg-sun px-4 py-2 text-sm font-bold">
                Back to home
              </button>
              <button
                type="button"
                onClick={() => setAloneNotice('dismissed')}
                className="border-2 border-black px-4 py-2 text-sm font-bold"
              >
                Keep playing
              </button>
            </div>
          </div>
        </div>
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
