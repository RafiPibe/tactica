import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MoveIntent, RoomSettings } from '@engine/types.ts';
import {
  getGameTransport,
  type LobbyPatch,
  type RoomSnapshot,
} from '@/lib/transport';

const DISPLAY_NAME_KEY = 'tacta_display_name_v1';
const ACTIVE_ROOM_KEY = 'tacta_active_room_id_v1';

function loadStoredName(): string {
  try {
    return localStorage.getItem(DISPLAY_NAME_KEY) ?? 'Player';
  } catch {
    return 'Player';
  }
}

export function useGameRoom() {
  const transport = useMemo(() => getGameTransport(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [displayName, setDisplayNameState] = useState<string>(loadStoredName);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Room code from an invite link; the home screen fills it in so the player can name themselves first
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const botSteppingTurnRef = useRef<number | null>(null);
  // Rooms the player left: late replies (an in-flight bot move, a realtime refresh) must not pull them back in
  const leftRoomIds = useRef(new Set<string>());
  const applyRoomUpdate = useCallback((next: RoomSnapshot) => {
    if (!leftRoomIds.current.has(next.room.id)) setSnapshot(next);
  }, []);

  const setDisplayName = useCallback((name: string) => {
    const cleaned = name.slice(0, 24);
    setDisplayNameState(cleaned);
    try {
      localStorage.setItem(DISPLAY_NAME_KEY, cleaned);
    } catch {
      // ignore
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  // Initialize user identity & reconnect to active session room or ?room=CODE invite
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const uid = await transport.getCurrentUserId();
        if (!active) return;
        setUserId(uid);

        const params = new URLSearchParams(window.location.search);
        const inviteCode = params.get('room');
        if (inviteCode && inviteCode.trim().length >= 4) {
          setInviteCode(inviteCode.trim().toUpperCase());
          const url = new URL(window.location.href);
          url.searchParams.delete('room');
          window.history.replaceState({}, '', url.toString());
          return;
        }

        const savedRoomId = sessionStorage.getItem(ACTIVE_ROOM_KEY);
        if (savedRoomId) {
          const existing = await transport.getRoomState(savedRoomId);
          if (!active) return;
          setSnapshot(existing);
        }
      } catch {
        sessionStorage.removeItem(ACTIVE_ROOM_KEY);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [transport]);

  // Subscribe to realtime room updates + presence when inside a room
  const roomId = snapshot?.room.id ?? null;
  useEffect(() => {
    if (!roomId) return;
    const unsub = transport.subscribeRoom(
      roomId,
      applyRoomUpdate,
      (onlineSet) => {
        setOnlineUserIds(onlineSet);
      },
    );
    return unsub;
  }, [roomId, transport, applyRoomUpdate]);

  // Automatic paced execution of bot turns
  useEffect(() => {
    if (!snapshot || snapshot.room.status !== 'playing') {
      botSteppingTurnRef.current = null;
      return;
    }

    const activePlayerId = snapshot.room.turnOrder[snapshot.room.currentTurnIndex];
    const activePlayer = snapshot.players.find((p) => p.id === activePlayerId);
    if (!activePlayer) return;

    // Host executes bot turns; if host is offline, lowest-seat online human acts as backup
    const isHost = snapshot.room.hostId === userId;
    const hostOnline = onlineUserIds.has(snapshot.room.hostId);
    const onlineHumanSeats = snapshot.players.filter(
      (p) => !p.isBot && p.userId && onlineUserIds.has(p.userId),
    );
    const isBackupDriver =
      !hostOnline && onlineHumanSeats.length > 0 && onlineHumanSeats[0].userId === userId;

    if (!isHost && !isBackupDriver) return;

    if (!activePlayer.isBot) {
      botSteppingTurnRef.current = null;
      // A human whose turn it is dropped offline: after a grace period a bot takes their seat.
      // Only once presence has synced (we can see ourselves), so a slow start isn't mistaken for a drop.
      const presenceReady = userId !== null && onlineUserIds.has(userId);
      const offline = activePlayer.userId !== null && !onlineUserIds.has(activePlayer.userId);
      if (!presenceReady || !offline) return;
      const roomId = snapshot.room.id;
      const takeover = window.setTimeout(() => {
        transport.leaveRoom(roomId, activePlayer.id).catch(() => {
          // the next snapshot or presence change re-arms this
        });
      }, 20000);
      return () => window.clearTimeout(takeover);
    }

    const currentTurn = snapshot.room.turnNumber;
    if (botSteppingTurnRef.current === currentTurn) return;

    const timer = window.setTimeout(async () => {
      botSteppingTurnRef.current = currentTurn;
      try {
        const nextSnap = await transport.stepBot(snapshot.room.id, currentTurn);
        applyRoomUpdate(nextSnap);
      } catch (err) {
        botSteppingTurnRef.current = null;
        setError(err instanceof Error ? err.message : 'Bot turn failed');
      }
    }, 1600); // long enough for the turn popup to play before the bot moves

    return () => window.clearTimeout(timer);
  }, [snapshot, userId, onlineUserIds, transport, applyRoomUpdate]);

  const withBusy = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const createRoom = useCallback(
    async (settings?: Partial<RoomSettings>) => {
      const res = await withBusy(() => transport.createRoom(displayName, settings));
      if (res) {
        leftRoomIds.current.delete(res.room.id);
        setSnapshot(res);
        sessionStorage.setItem(ACTIVE_ROOM_KEY, res.room.id);
      }
      return res;
    },
    [displayName, transport, withBusy],
  );

  const createQuickSoloRoom = useCallback(async () => {
    return withBusy(async () => {
      const created = await transport.createRoom(displayName, {
        maxPlayers: 2,
        deckMode: 'standard',
        tableMode: 'unlimited',
      });
      const withBot = await transport.updateLobby(created.room.id, { addBot: true });
      setSnapshot(withBot);
      sessionStorage.setItem(ACTIVE_ROOM_KEY, withBot.room.id);
      return withBot;
    });
  }, [displayName, transport, withBusy]);

  const joinRoom = useCallback(
    async (code: string) => {
      const res = await withBusy(() => transport.joinRoom(code, displayName));
      if (res) {
        setInviteCode(null);
        leftRoomIds.current.delete(res.room.id);
        setSnapshot(res);
        sessionStorage.setItem(ACTIVE_ROOM_KEY, res.room.id);
      }
      return res;
    },
    [displayName, transport, withBusy],
  );

  const updateLobby = useCallback(
    async (patch: LobbyPatch) => {
      if (!snapshot) return null;
      const res = await withBusy(() => transport.updateLobby(snapshot.room.id, patch));
      if (res) applyRoomUpdate(res);
      return res;
    },
    [snapshot, transport, withBusy],
  );

  const startGame = useCallback(async () => {
    if (!snapshot) return null;
    const res = await withBusy(() => transport.startGame(snapshot.room.id));
    if (res) applyRoomUpdate(res);
    return res;
  }, [snapshot, transport, withBusy]);

  const submitMove = useCallback(
    async (intent: MoveIntent) => {
      if (!snapshot) return null;
      const res = await withBusy(() =>
        transport.submitMove(snapshot.room.id, snapshot.room.turnNumber, intent),
      );
      if (res) applyRoomUpdate(res);
      return res;
    },
    [snapshot, transport, withBusy],
  );

  const rematch = useCallback(async () => {
    if (!snapshot) return null;
    const res = await withBusy(() => transport.rematch(snapshot.room.id));
    if (res) applyRoomUpdate(res);
    return res;
  }, [snapshot, transport, withBusy]);

  const leaveRoom = useCallback(async () => {
    if (!snapshot) return;
    const id = snapshot.room.id;
    leftRoomIds.current.add(id);
    sessionStorage.removeItem(ACTIVE_ROOM_KEY);
    setSnapshot(null);
    setOnlineUserIds(new Set());
    try {
      await transport.leaveRoom(id);
    } catch {
      // ignore cleanup errors
    }
  }, [snapshot, transport]);

  return {
    transportMode: transport.mode,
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
  };
}
