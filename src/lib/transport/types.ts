import type {
  BoardCard,
  MoveIntent,
  PlayerColor,
  RoomSettings,
} from '@engine/types.ts';

export type TransportMode = 'supabase' | 'local';

export interface RoomInfo {
  id: string;
  code: string;
  hostId: string;
  status: 'lobby' | 'playing' | 'finished';
  settings: RoomSettings;
  turnOrder: string[];
  currentTurnIndex: number;
  turnNumber: number;
  winnerIds: string[];
  /** Current round (Limited Space plays several; other modes stay at 1). */
  round: number;
  createdAt: string;
}

export interface LobbyPlayer {
  id: string;
  roomId: string;
  userId: string | null;
  seatIndex: number;
  displayName: string;
  color: PlayerColor;
  isBot: boolean;
  isReady: boolean;
  cardsRemaining: number;
  visibleScore: number;
  /** Points kept from finished Limited Space rounds. */
  bankedScore: number;
  /** Left mid-match; a bot plays this seat now. */
  hasLeft: boolean;
}

export interface RecentMove {
  id: string;
  turnNumber: number;
  playerId: string | null;
  cardChoice: 'top' | 'bottom';
  cardDefId: string;
  flipped: boolean;
  placement: {
    x: number;
    y: number;
    rotationDeg: number;
    flipped: boolean;
    cardDefId: string;
  };
  scoreDeltas: Record<string, number>;
  createdAt: string;
}

export interface PrivateHand {
  playerId: string;
  topCardId: string | null;
  bottomCardId: string | null;
  cardsRemaining: number;
}

export interface RoomSnapshot {
  room: RoomInfo;
  players: LobbyPlayer[];
  boardCards: BoardCard[];
  recentMoves: RecentMove[];
  myHand: PrivateHand | null;
}

export interface LobbyPatch {
  settings?: Partial<RoomSettings>;
  addBot?: boolean;
  removePlayerId?: string;
  isReady?: boolean;
  displayName?: string;
  color?: PlayerColor;
  targetPlayerId?: string;
}

export interface GameTransport {
  readonly mode: TransportMode;
  getCurrentUserId(): Promise<string>;
  createRoom(displayName: string, settings?: Partial<RoomSettings>): Promise<RoomSnapshot>;
  joinRoom(code: string, displayName: string): Promise<RoomSnapshot>;
  getRoomState(roomId: string): Promise<RoomSnapshot>;
  updateLobby(roomId: string, patch: LobbyPatch): Promise<RoomSnapshot>;
  startGame(roomId: string): Promise<RoomSnapshot>;
  submitMove(
    roomId: string,
    expectedTurnNumber: number,
    intent: MoveIntent,
  ): Promise<RoomSnapshot>;
  stepBot(roomId: string, expectedTurnNumber: number): Promise<RoomSnapshot>;
  rematch(roomId: string): Promise<RoomSnapshot>;
  /** Leave (or, with targetPlayerId, hand a disconnected player's stalled turn to a bot). */
  leaveRoom(roomId: string, targetPlayerId?: string): Promise<void>;
  subscribeRoom(
    roomId: string,
    onSnapshot: (snapshot: RoomSnapshot) => void,
    onPresenceChange: (onlineUserIds: Set<string>) => void,
  ): () => void;
}
