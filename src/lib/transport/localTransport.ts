import {
  ALL_COLORS,
  DEFAULT_ROOM_SETTINGS,
  STARTER_CARD,
  cardColorOf,
  cardDefIdOf,
  chooseBotMove,
  colorLimit,
  computeScores,
  hasNextRound,
  lobbyStartError,
  pickColorFor,
  planRound,
  recolorForMode,
  scoreForColor,
  validateMove,
  type BoardCard,
  type MoveIntent,
  type PlayerColor,
  type RoomSettings,
} from '@engine/index.ts';
import type {
  GameTransport,
  LobbyPatch,
  LobbyPlayer,
  RecentMove,
  RoomInfo,
  RoomSnapshot,
} from './types';

const STORAGE_KEY = 'tacta_local_rooms_v1';
const USER_KEY = 'tacta_local_user_id_v1';
const CHANNEL_NAME = 'tacta_local_sync_v1';

interface StoredLocalRoom {
  room: RoomInfo;
  players: LobbyPlayer[];
  decks: Record<string, string[]>;
  boardCards: BoardCard[];
  recentMoves: RecentMove[];
}

function getTabUserId(): string {
  let id = sessionStorage.getItem(USER_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(USER_KEY, id);
  }
  return id;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function sanitizeDisplayName(raw: string, fallback = 'Player'): string {
  const trimmed = raw.trim().slice(0, 24);
  return trimmed.length > 0 ? trimmed : fallback;
}

function loadAllRooms(): Record<string, StoredLocalRoom> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const rooms = JSON.parse(raw) as Record<string, StoredLocalRoom>;
    // Rooms saved before game modes existed lack these fields
    for (const r of Object.values(rooms)) {
      r.room.settings = { ...DEFAULT_ROOM_SETTINGS, ...r.room.settings };
      r.room.round ??= 1;
      for (const p of r.players) {
        p.bankedScore ??= 0;
        p.hasLeft ??= false;
      }
    }
    return rooms;
  } catch {
    return {};
  }
}

function saveAllRooms(rooms: Record<string, StoredLocalRoom>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
}

function toSnapshot(stored: StoredLocalRoom, userId: string): RoomSnapshot {
  const callerSeat = stored.players.find((p) => p.userId === userId && !p.isBot);
  let myHand: RoomSnapshot['myHand'] = null;
  if (callerSeat && stored.decks[callerSeat.id]) {
    const cards = stored.decks[callerSeat.id];
    myHand = {
      playerId: callerSeat.id,
      topCardId: cards[0] ?? null,
      bottomCardId: cards.length > 0 ? cards[cards.length - 1] : null,
      cardsRemaining: cards.length,
    };
  }
  return {
    room: stored.room,
    players: [...stored.players].sort((a, b) => a.seatIndex - b.seatIndex),
    boardCards: [...stored.boardCards].sort((a, b) => a.zIndex - b.zIndex),
    recentMoves: [...stored.recentMoves],
    myHand,
  };
}

export class LocalGameTransport implements GameTransport {
  readonly mode = 'local' as const;
  private channel: BroadcastChannel | null =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

  async getCurrentUserId(): Promise<string> {
    return getTabUserId();
  }

  private notifyRoomChanged(roomId: string): void {
    this.channel?.postMessage({ type: 'room-updated', roomId });
  }

  private getStoredRoom(roomId: string): {
    all: Record<string, StoredLocalRoom>;
    stored: StoredLocalRoom;
  } {
    const all = loadAllRooms();
    const stored = all[roomId];
    if (!stored) throw new Error('Room not found.');
    return { all, stored };
  }

  async createRoom(
    displayName: string,
    settings?: Partial<RoomSettings>,
  ): Promise<RoomSnapshot> {
    const userId = getTabUserId();
    const all = loadAllRooms();

    let code = generateRoomCode();
    const existingCodes = new Set(Object.values(all).map((r) => r.room.code));
    while (existingCodes.has(code)) {
      code = generateRoomCode();
    }

    const roomId = crypto.randomUUID();
    const mergedSettings: RoomSettings = {
      ...DEFAULT_ROOM_SETTINGS,
      ...(settings ?? {}),
    };
    mergedSettings.maxPlayers = Math.min(6, Math.max(2, mergedSettings.maxPlayers));

    const hostPlayer: LobbyPlayer = {
      id: crypto.randomUUID(),
      roomId,
      userId,
      seatIndex: 0,
      displayName: sanitizeDisplayName(displayName, 'Host'),
      color: ALL_COLORS[0],
      isBot: false,
      isReady: true,
      cardsRemaining: 0,
      visibleScore: 0,
      bankedScore: 0,
      hasLeft: false,
    };

    const stored: StoredLocalRoom = {
      room: {
        id: roomId,
        code,
        hostId: userId,
        status: 'lobby',
        settings: mergedSettings,
        turnOrder: [],
        currentTurnIndex: 0,
        turnNumber: 0,
        winnerIds: [],
        round: 1,
        createdAt: new Date().toISOString(),
      },
      players: [hostPlayer],
      decks: {},
      boardCards: [],
      recentMoves: [],
    };

    all[roomId] = stored;
    saveAllRooms(all);
    this.notifyRoomChanged(roomId);
    return toSnapshot(stored, userId);
  }

  async joinRoom(codeInput: string, displayName: string): Promise<RoomSnapshot> {
    const userId = getTabUserId();
    const code = codeInput.trim().toUpperCase();
    const all = loadAllRooms();
    const stored = Object.values(all).find((r) => r.room.code === code);
    if (!stored) {
      throw new Error(`Room "${code}" not found in this browser.`);
    }

    const existing = stored.players.find((p) => p.userId === userId);
    if (existing) {
      if (stored.room.status === 'lobby') {
        existing.displayName = sanitizeDisplayName(displayName, existing.displayName);
        saveAllRooms(all);
        this.notifyRoomChanged(stored.room.id);
      }
      return toSnapshot(stored, userId);
    }

    if (stored.room.status !== 'lobby') {
      throw new Error('Match already in progress.');
    }

    if (stored.players.length >= stored.room.settings.maxPlayers) {
      throw new Error('Room is full.');
    }

    const usedSeats = new Set(stored.players.map((p) => p.seatIndex));
    let nextSeat = 0;
    while (usedSeats.has(nextSeat) && nextSeat < stored.room.settings.maxPlayers) nextSeat++;

    const nextColor = pickColorFor(stored.room.settings, stored.players.map((p) => p.color));
    stored.players.push({
      id: crypto.randomUUID(),
      roomId: stored.room.id,
      userId,
      seatIndex: nextSeat,
      displayName: sanitizeDisplayName(displayName, 'Player'),
      color: nextColor,
      isBot: false,
      isReady: false,
      cardsRemaining: 0,
      visibleScore: 0,
      bankedScore: 0,
      hasLeft: false,
    });

    saveAllRooms(all);
    this.notifyRoomChanged(stored.room.id);
    return toSnapshot(stored, userId);
  }

  async getRoomState(roomId: string): Promise<RoomSnapshot> {
    const userId = getTabUserId();
    const { stored } = this.getStoredRoom(roomId);
    return toSnapshot(stored, userId);
  }

  async updateLobby(roomId: string, patch: LobbyPatch): Promise<RoomSnapshot> {
    const userId = getTabUserId();
    const { all, stored } = this.getStoredRoom(roomId);
    if (stored.room.status !== 'lobby') {
      throw new Error('Lobby settings cannot be changed mid-match.');
    }

    const isHost = stored.room.hostId === userId;
    const callerSeat = stored.players.find((p) => p.userId === userId);

    if (patch.settings && isHost) {
      const next: RoomSettings = {
        ...stored.room.settings,
        ...patch.settings,
      };
      next.maxPlayers = Math.min(6, Math.max(2, next.maxPlayers));
      if (next.maxPlayers < stored.players.length) {
        throw new Error(
          `Remove ${stored.players.length - next.maxPlayers} player(s) before shrinking seats.`,
        );
      }
      if (next.mode !== stored.room.settings.mode) {
        const bySeat = [...stored.players].sort((a, b) => a.seatIndex - b.seatIndex);
        const recolored = recolorForMode(next, bySeat);
        for (const p of stored.players) p.color = recolored[p.id];
      }
      stored.room.settings = next;
    }

    if (patch.addBot && isHost) {
      if (stored.players.length >= stored.room.settings.maxPlayers) {
        throw new Error('All seats are already filled.');
      }
      const usedSeats = new Set(stored.players.map((p) => p.seatIndex));
      let nextSeat = 0;
      while (usedSeats.has(nextSeat) && nextSeat < stored.room.settings.maxPlayers) nextSeat++;
      const botNumber = stored.players.filter((p) => p.isBot).length + 1;
      stored.players.push({
        id: crypto.randomUUID(),
        roomId,
        userId: null,
        seatIndex: nextSeat,
        displayName: `Bot ${botNumber}`,
        color: pickColorFor(stored.room.settings, stored.players.map((p) => p.color)),
        isBot: true,
        isReady: true,
        cardsRemaining: 0,
        visibleScore: 0,
        bankedScore: 0,
        hasLeft: false,
      });
    }

    if (patch.removePlayerId && isHost) {
      const target = stored.players.find((p) => p.id === patch.removePlayerId);
      if (!target) throw new Error('Target player not found.');
      if (target.userId === userId) throw new Error('Host cannot remove themselves.');
      stored.players = stored.players.filter((p) => p.id !== target.id);
    }

    if (typeof patch.isReady === 'boolean' && callerSeat) {
      callerSeat.isReady = patch.isReady;
    }

    if (typeof patch.displayName === 'string' && callerSeat) {
      callerSeat.displayName = sanitizeDisplayName(patch.displayName, callerSeat.displayName);
    }

    if (patch.color && ALL_COLORS.includes(patch.color)) {
      const targetId = isHost && patch.targetPlayerId ? patch.targetPlayerId : callerSeat?.id;
      const target = stored.players.find((p) => p.id === targetId);
      if (target) {
        const others = stored.players.filter(
          (p) => p.color === patch.color && p.id !== target.id,
        ).length;
        if (others >= colorLimit(stored.room.settings)) throw new Error('That colour is already taken.');
        target.color = patch.color;
      }
    }

    saveAllRooms(all);
    this.notifyRoomChanged(roomId);
    return toSnapshot(stored, userId);
  }

  async startGame(roomId: string): Promise<RoomSnapshot> {
    const userId = getTabUserId();
    const { all, stored } = this.getStoredRoom(roomId);
    if (stored.room.hostId !== userId) {
      throw new Error('Only the host can start the match.');
    }
    const startError = lobbyStartError(stored.room.settings, stored.players);
    if (startError) throw new Error(startError);
    const unreadyHuman = stored.players.find(
      (p) => !p.isBot && p.userId !== stored.room.hostId && !p.isReady,
    );
    if (unreadyHuman) {
      throw new Error(`Waiting for ${unreadyHuman.displayName} to mark Ready.`);
    }

    for (const p of stored.players) {
      p.visibleScore = 0;
      p.bankedScore = 0;
      p.hasLeft = false;
      p.isReady = true;
    }
    stored.recentMoves = [];
    stored.room.status = 'playing';
    stored.room.turnNumber = 0;
    stored.room.winnerIds = [];
    this.dealRound(stored, 1);

    saveAllRooms(all);
    this.notifyRoomChanged(roomId);
    return toSnapshot(stored, userId);
  }

  /** Clears the table and deals a round's decks (shared by start and Limited Space rounds). */
  private dealRound(stored: StoredLocalRoom, round: number): void {
    const bySeat = [...stored.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const plan = planRound(stored.room.settings, bySeat, round);
    stored.decks = plan.decks;
    for (const p of stored.players) p.cardsRemaining = plan.decks[p.id].length;
    stored.boardCards = [
      {
        id: crypto.randomUUID(),
        zIndex: 0,
        ownerId: null,
        color: 'starter',
        cardDefId: STARTER_CARD.id,
        x: 0,
        y: 0,
        rotationDeg: 0,
        flipped: false,
      },
    ];
    stored.room.round = round;
    stored.room.turnOrder = plan.turnOrder;
    stored.room.currentTurnIndex = plan.firstIndex;
  }

  private commitMoveInternal(
    stored: StoredLocalRoom,
    activePlayer: LobbyPlayer,
    intent: MoveIntent,
  ): void {
    const deck = stored.decks[activePlayer.id] ?? [];
    const topCardId = deck[0] ?? null;
    const bottomCardId = deck[deck.length - 1] ?? null;

    const validation = validateMove(
      stored.boardCards,
      topCardId,
      bottomCardId,
      intent,
      stored.room.settings,
    );
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    if (intent.cardChoice === 'top') {
      deck.shift();
    } else {
      deck.pop();
    }
    activePlayer.cardsRemaining = deck.length;

    const beforeScores = computeScores(stored.boardCards).byColor;
    const nextZ = stored.boardCards.reduce((m, c) => Math.max(m, c.zIndex), 0) + 1;
    stored.boardCards.push({
      id: crypto.randomUUID(),
      zIndex: nextZ,
      ownerId: activePlayer.id,
      color: cardColorOf(validation.placement.cardDefId, activePlayer.color),
      cardDefId: cardDefIdOf(validation.placement.cardDefId),
      x: validation.placement.x,
      y: validation.placement.y,
      rotationDeg: validation.placement.rotationDeg,
      flipped: validation.placement.flipped,
    });

    const afterScores = computeScores(stored.boardCards).byColor;
    const scoreDeltas: Record<string, number> = {};
    for (const p of stored.players) {
      const nextScore = scoreForColor(afterScores, p.color);
      const delta = nextScore - scoreForColor(beforeScores, p.color);
      if (delta !== 0) scoreDeltas[p.id] = delta;
      p.visibleScore = nextScore;
    }

    const nextTurnNumber = stored.room.turnNumber + 1;
    stored.recentMoves.unshift({
      id: crypto.randomUUID(),
      turnNumber: nextTurnNumber,
      playerId: activePlayer.id,
      cardChoice: intent.cardChoice,
      cardDefId: cardDefIdOf(validation.placement.cardDefId),
      flipped: validation.placement.flipped,
      placement: validation.placement,
      scoreDeltas,
      createdAt: new Date().toISOString(),
    });
    if (stored.recentMoves.length > 12) {
      stored.recentMoves.length = 12;
    }

    const turnOrder = stored.room.turnOrder;
    let nextIdx = stored.room.currentTurnIndex;
    let hasNext = false;
    for (let offset = 1; offset <= turnOrder.length; offset++) {
      const candidateIdx = (stored.room.currentTurnIndex + offset) % turnOrder.length;
      const candidatePlayer = stored.players.find((p) => p.id === turnOrder[candidateIdx]);
      if (candidatePlayer && candidatePlayer.cardsRemaining > 0) {
        nextIdx = candidateIdx;
        hasNext = true;
        break;
      }
    }

    stored.room.turnNumber = nextTurnNumber;
    if (!hasNext && hasNextRound(stored.room.settings, stored.room.round)) {
      // Limited Space: bank this round's dots and deal the next suit
      for (const p of stored.players) {
        p.bankedScore += p.visibleScore;
        p.visibleScore = 0;
      }
      this.dealRound(stored, stored.room.round + 1);
    } else if (!hasNext) {
      stored.room.status = 'finished';
      const total = (p: LobbyPlayer) => p.bankedScore + p.visibleScore;
      const maxScore = Math.max(...stored.players.map(total));
      stored.room.winnerIds = stored.players.filter((p) => total(p) === maxScore).map((p) => p.id);
    } else {
      stored.room.currentTurnIndex = nextIdx;
    }
  }

  async submitMove(
    roomId: string,
    expectedTurnNumber: number,
    intent: MoveIntent,
  ): Promise<RoomSnapshot> {
    const userId = getTabUserId();
    const { all, stored } = this.getStoredRoom(roomId);
    if (stored.room.status !== 'playing') {
      throw new Error('Game is not active.');
    }
    if (stored.room.turnNumber !== expectedTurnNumber) {
      throw new Error('Turn state changed; syncing latest board.');
    }

    const activePlayerId = stored.room.turnOrder[stored.room.currentTurnIndex];
    const activePlayer = stored.players.find((p) => p.id === activePlayerId);
    if (!activePlayer || activePlayer.userId !== userId || activePlayer.isBot) {
      throw new Error('It is not your turn.');
    }

    this.commitMoveInternal(stored, activePlayer, intent);
    saveAllRooms(all);
    this.notifyRoomChanged(roomId);
    return toSnapshot(stored, userId);
  }

  async stepBot(roomId: string, expectedTurnNumber: number): Promise<RoomSnapshot> {
    const userId = getTabUserId();
    const { all, stored } = this.getStoredRoom(roomId);
    if (stored.room.status !== 'playing' || stored.room.turnNumber !== expectedTurnNumber) {
      return toSnapshot(stored, userId);
    }

    const activePlayerId = stored.room.turnOrder[stored.room.currentTurnIndex];
    const activePlayer = stored.players.find((p) => p.id === activePlayerId);
    if (!activePlayer || !activePlayer.isBot) {
      return toSnapshot(stored, userId);
    }

    const deck = stored.decks[activePlayer.id] ?? [];
    const botIntent = chooseBotMove(
      stored.boardCards,
      activePlayer.id,
      activePlayer.color as PlayerColor,
      deck[0] ?? null,
      deck.length > 0 ? deck[deck.length - 1] : null,
      stored.room.settings,
    );

    if (!botIntent) {
      throw new Error('Bot could not find a legal move.');
    }

    this.commitMoveInternal(stored, activePlayer, botIntent);
    saveAllRooms(all);
    this.notifyRoomChanged(roomId);
    return toSnapshot(stored, userId);
  }

  async rematch(roomId: string): Promise<RoomSnapshot> {
    const userId = getTabUserId();
    const { all, stored } = this.getStoredRoom(roomId);
    if (stored.room.hostId !== userId) {
      throw new Error('Only the host can start a rematch.');
    }

    stored.boardCards = [];
    stored.recentMoves = [];
    stored.decks = {};
    for (const p of stored.players) {
      p.cardsRemaining = 0;
      p.visibleScore = 0;
      p.bankedScore = 0;
      p.hasLeft = false;
      p.isReady = p.isBot || p.userId === stored.room.hostId;
    }
    stored.room.status = 'lobby';
    stored.room.turnOrder = [];
    stored.room.currentTurnIndex = 0;
    stored.room.turnNumber = 0;
    stored.room.winnerIds = [];
    stored.room.round = 1;

    saveAllRooms(all);
    this.notifyRoomChanged(roomId);
    return toSnapshot(stored, userId);
  }

  async leaveRoom(roomId: string, targetPlayerId?: string): Promise<void> {
    const userId = getTabUserId();
    const all = loadAllRooms();
    const stored = all[roomId];
    if (!stored) return;

    // Mid-match: keep the seat and let a bot play it (same rules as the server)
    if (stored.room.status !== 'lobby') {
      const seat = targetPlayerId
        ? stored.players.find((p) => p.id === targetPlayerId)
        : stored.players.find((p) => p.userId === userId && !p.isBot);
      if (!seat || seat.isBot) return;
      if (targetPlayerId) {
        const isStalledTurn = stored.room.turnOrder[stored.room.currentTurnIndex] === seat.id;
        const mayTakeOver = stored.room.hostId === userId || seat.userId === stored.room.hostId;
        if (!isStalledTurn || !mayTakeOver) return;
      }
      if (stored.room.hostId === seat.userId) {
        const nextHost = stored.players.find((p) => !p.isBot && p.userId && p.id !== seat.id);
        if (nextHost?.userId) stored.room.hostId = nextHost.userId;
      }
      seat.isBot = true;
      seat.userId = null;
      seat.hasLeft = true;
      saveAllRooms(all);
      this.notifyRoomChanged(roomId);
      return;
    }

    if (stored.room.status === 'lobby') {
      stored.players = stored.players.filter((p) => p.userId !== userId);
      const remainingHumans = stored.players.filter((p) => !p.isBot && p.userId);
      if (remainingHumans.length === 0) {
        delete all[roomId];
      } else if (stored.room.hostId === userId) {
        stored.room.hostId = remainingHumans[0].userId!;
        remainingHumans[0].isReady = true;
      }
      saveAllRooms(all);
      this.notifyRoomChanged(roomId);
    }
  }

  subscribeRoom(
    roomId: string,
    onSnapshot: (snapshot: RoomSnapshot) => void,
    onPresenceChange: (onlineUserIds: Set<string>) => void,
  ): () => void {
    const myUserId = getTabUserId();
    const onlinePeers = new Map<string, number>([[myUserId, Date.now()]]);

    const emitPresence = () => {
      const now = Date.now();
      for (const [uid, ts] of onlinePeers.entries()) {
        if (uid !== myUserId && now - ts > 8000) {
          onlinePeers.delete(uid);
        }
      }
      onPresenceChange(new Set(onlinePeers.keys()));
    };

    const syncFromStorage = () => {
      try {
        const all = loadAllRooms();
        const stored = all[roomId];
        if (stored) {
          onSnapshot(toSnapshot(stored, myUserId));
        }
      } catch {
        // ignore
      }
    };

    const ch =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

    const onChannelMsg = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; roomId?: string; userId?: string } | null;
      if (!data || data.roomId !== roomId) return;
      if (data.type === 'room-updated') {
        syncFromStorage();
      } else if (data.type === 'presence-ping' && data.userId) {
        onlinePeers.set(data.userId, Date.now());
        emitPresence();
      }
    };

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY) syncFromStorage();
    };

    ch?.addEventListener('message', onChannelMsg);
    window.addEventListener('storage', onStorage);

    const ping = () => {
      ch?.postMessage({ type: 'presence-ping', roomId, userId: myUserId });
      emitPresence();
    };
    ping();
    const timer = window.setInterval(ping, 2500);

    return () => {
      window.clearInterval(timer);
      ch?.removeEventListener('message', onChannelMsg);
      ch?.close();
      window.removeEventListener('storage', onStorage);
    };
  }
}
