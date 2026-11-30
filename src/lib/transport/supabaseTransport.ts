import type { MoveIntent, RoomSettings } from '@engine/types.ts';
import { ensureAnonSession, supabase } from '@/lib/supabase';
import type { GameTransport, LobbyPatch, RoomSnapshot } from './types';

async function invokeAction<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) {
    throw new Error('Supabase client is unavailable.');
  }
  await ensureAnonSession();
  const { data, error } = await supabase.functions.invoke('room-action', {
    body,
  });

  if (error) {
    // FunctionsHttpError may embed JSON error body in context
    let detail = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const parsed = await ctx.json();
        if (parsed?.error) detail = parsed.error;
      }
    } catch {
      // ignore parse fallback
    }
    throw new Error(detail);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }

  return data as T;
}

export class SupabaseGameTransport implements GameTransport {
  readonly mode = 'supabase' as const;

  async getCurrentUserId(): Promise<string> {
    return ensureAnonSession();
  }

  async createRoom(
    displayName: string,
    settings?: Partial<RoomSettings>,
  ): Promise<RoomSnapshot> {
    return invokeAction<RoomSnapshot>({
      action: 'create_room',
      displayName,
      settings,
    });
  }

  async joinRoom(code: string, displayName: string): Promise<RoomSnapshot> {
    return invokeAction<RoomSnapshot>({
      action: 'join_room',
      code,
      displayName,
    });
  }

  async getRoomState(roomId: string): Promise<RoomSnapshot> {
    return invokeAction<RoomSnapshot>({
      action: 'get_room_state',
      roomId,
    });
  }

  async updateLobby(roomId: string, patch: LobbyPatch): Promise<RoomSnapshot> {
    return invokeAction<RoomSnapshot>({
      action: 'update_lobby',
      roomId,
      patch,
    });
  }

  async startGame(roomId: string): Promise<RoomSnapshot> {
    return invokeAction<RoomSnapshot>({
      action: 'start_game',
      roomId,
    });
  }

  async submitMove(
    roomId: string,
    expectedTurnNumber: number,
    intent: MoveIntent,
  ): Promise<RoomSnapshot> {
    return invokeAction<RoomSnapshot>({
      action: 'submit_move',
      roomId,
      expectedTurnNumber,
      intent,
    });
  }

  async stepBot(roomId: string, expectedTurnNumber: number): Promise<RoomSnapshot> {
    return invokeAction<RoomSnapshot>({
      action: 'step_bot',
      roomId,
      expectedTurnNumber,
    });
  }

  async rematch(roomId: string): Promise<RoomSnapshot> {
    return invokeAction<RoomSnapshot>({
      action: 'rematch',
      roomId,
    });
  }

  async leaveRoom(roomId: string, targetPlayerId?: string): Promise<void> {
    await invokeAction<{ ok: boolean }>({
      action: 'leave_room',
      roomId,
      targetPlayerId,
    });
  }

  subscribeRoom(
    roomId: string,
    onSnapshot: (snapshot: RoomSnapshot) => void,
    onPresenceChange: (onlineUserIds: Set<string>) => void,
  ): () => void {
    if (!supabase) return () => {};

    let disposed = false;
    let refreshTimer: number | null = null;
    const channel = supabase.channel(`tacta-room:${roomId}`, {
      config: { presence: { key: roomId } },
    });

    const scheduleRefresh = () => {
      if (disposed) return;
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(async () => {
        if (disposed) return;
        try {
          const snapshot = await this.getRoomState(roomId);
          if (!disposed) onSnapshot(snapshot);
        } catch {
          // ignore transient refresh failure
        }
      }, 60);
    };

    channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'tactica', table: 'rooms', filter: `id=eq.${roomId}` },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'tactica', table: 'room_players', filter: `room_id=eq.${roomId}` },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'tactica', table: 'board_cards', filter: `room_id=eq.${roomId}` },
        scheduleRefresh,
      )
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<{ user_id?: string }>();
        const online = new Set<string>();
        for (const entries of Object.values(state)) {
          for (const entry of entries) {
            if (entry.user_id) online.add(entry.user_id);
          }
        }
        onPresenceChange(online);
      });

    ensureAnonSession()
      .then((userId) => {
        if (disposed) return;
        channel.subscribe(async (status) => {
          if (status === 'SUBSCRIBED' && !disposed) {
            await channel.track({ user_id: userId, online_at: new Date().toISOString() });
          }
        });
      })
      .catch(() => {
        // handled by caller
      });

    return () => {
      disposed = true;
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      supabase?.removeChannel(channel);
    };
  }
}
