import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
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
} from '../_shared/engine/index.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function sanitizeDisplayName(raw: unknown, fallback = 'Player'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 24);
  return trimmed.length > 0 ? trimmed : fallback;
}

interface DbRoom {
  id: string;
  code: string;
  host_id: string;
  status: 'lobby' | 'playing' | 'finished';
  settings: RoomSettings;
  turn_order: string[];
  current_turn_index: number;
  turn_number: number;
  winner_ids: string[];
  round: number;
  created_at: string;
}

interface DbPlayer {
  id: string;
  room_id: string;
  user_id: string | null;
  seat_index: number;
  display_name: string;
  color: PlayerColor;
  is_bot: boolean;
  is_ready: boolean;
  cards_remaining: number;
  visible_score: number;
  banked_score: number;
  has_left: boolean;
}

interface DbBoardCard {
  id: string;
  room_id: string;
  z_index: number;
  owner_player_id: string | null;
  color: PlayerColor | 'starter';
  card_def_id: string;
  x: number;
  y: number;
  rotation_deg: number;
  flipped: boolean;
}

function toEngineBoard(rows: DbBoardCard[]): BoardCard[] {
  return rows.map((r) => ({
    id: r.id,
    zIndex: r.z_index,
    ownerId: r.owner_player_id,
    color: r.color,
    cardDefId: r.card_def_id,
    x: r.x,
    y: r.y,
    rotationDeg: r.rotation_deg,
    flipped: r.flipped,
  }));
}

async function buildSnapshotResponse(
  // deno-lint-ignore no-explicit-any
  admin: any,
  roomId: string,
  callerUserId: string,
) {
  const [{ data: room, error: roomErr }, { data: players }, { data: boardRows }, { data: moveRows }] =
    await Promise.all([
      admin.from('rooms').select('*').eq('id', roomId).single(),
      admin.from('room_players').select('*').eq('room_id', roomId).order('seat_index', { ascending: true }),
      admin.from('board_cards').select('*').eq('room_id', roomId).order('z_index', { ascending: true }),
      admin
        .from('game_moves')
        .select('*')
        .eq('room_id', roomId)
        .order('turn_number', { ascending: false })
        .limit(12),
    ]);

  if (roomErr || !room) {
    throw new Error('Room not found');
  }

  const typedPlayers = (players ?? []) as DbPlayer[];
  const callerSeat = typedPlayers.find((p) => p.user_id === callerUserId && !p.is_bot);
  let myHand: {
    playerId: string;
    topCardId: string | null;
    bottomCardId: string | null;
    cardsRemaining: number;
  } | null = null;

  if (callerSeat) {
    const { data: deckRow } = await admin
      .from('player_decks')
      .select('card_ids')
      .eq('room_id', roomId)
      .eq('player_id', callerSeat.id)
      .maybeSingle();

    const cards = (deckRow?.card_ids as string[] | undefined) ?? [];
    myHand = {
      playerId: callerSeat.id,
      topCardId: cards.length > 0 ? cards[0] : null,
      bottomCardId: cards.length > 0 ? cards[cards.length - 1] : null,
      cardsRemaining: cards.length,
    };
  }

  return {
    room: {
      id: room.id,
      code: room.code,
      hostId: room.host_id,
      status: room.status,
      settings: { ...DEFAULT_ROOM_SETTINGS, ...(room.settings ?? {}) },
      turnOrder: room.turn_order ?? [],
      currentTurnIndex: room.current_turn_index ?? 0,
      turnNumber: room.turn_number ?? 0,
      winnerIds: room.winner_ids ?? [],
      round: room.round ?? 1,
      createdAt: room.created_at,
    },
    players: typedPlayers.map((p) => ({
      id: p.id,
      roomId: p.room_id,
      userId: p.user_id,
      seatIndex: p.seat_index,
      displayName: p.display_name,
      color: p.color,
      isBot: p.is_bot,
      isReady: p.is_ready,
      cardsRemaining: p.cards_remaining,
      visibleScore: p.visible_score,
      bankedScore: p.banked_score ?? 0,
      hasLeft: p.has_left ?? false,
    })),
    boardCards: (boardRows ?? []).map((b: DbBoardCard) => ({
      id: b.id,
      zIndex: b.z_index,
      ownerId: b.owner_player_id,
      color: b.color,
      cardDefId: b.card_def_id,
      x: b.x,
      y: b.y,
      rotationDeg: b.rotation_deg,
      flipped: b.flipped,
    })),
    recentMoves: (moveRows ?? []).map((m: Record<string, unknown>) => ({
      id: m.id,
      turnNumber: m.turn_number,
      playerId: m.player_id,
      cardChoice: m.card_choice,
      cardDefId: m.card_def_id,
      flipped: m.flipped,
      placement: m.placement,
      scoreDeltas: m.score_deltas ?? {},
      createdAt: m.created_at,
    })),
    myHand,
  };
}

function roomSettings(room: DbRoom): RoomSettings {
  return { ...DEFAULT_ROOM_SETTINGS, ...(room.settings ?? {}) };
}

/** Clears the table and deals a fresh round; returns the turn order and first player. */
async function dealRound(
  // deno-lint-ignore no-explicit-any
  admin: any,
  roomId: string,
  settings: RoomSettings,
  players: DbPlayer[],
  round: number,
) {
  const bySeat = [...players].sort((a, b) => a.seat_index - b.seat_index);
  const plan = planRound(settings, bySeat, round);

  await admin.from('board_cards').delete().eq('room_id', roomId);
  await admin.from('player_decks').delete().eq('room_id', roomId);
  await admin.from('board_cards').insert({
    room_id: roomId,
    z_index: 0,
    owner_player_id: null,
    color: 'starter',
    card_def_id: STARTER_CARD.id,
    x: 0,
    y: 0,
    rotation_deg: 0,
    flipped: false,
  });
  await admin.from('player_decks').insert(
    bySeat.map((p) => ({ room_id: roomId, player_id: p.id, card_ids: plan.decks[p.id] })),
  );
  return plan;
}

async function commitValidatedMove(
  // deno-lint-ignore no-explicit-any
  admin: any,
  room: DbRoom,
  players: DbPlayer[],
  activePlayer: DbPlayer,
  deckCards: string[],
  boardRows: DbBoardCard[],
  intent: MoveIntent,
) {
  const topCardId = deckCards[0] ?? null;
  const bottomCardId = deckCards[deckCards.length - 1] ?? null;
  const engineBoard = toEngineBoard(boardRows);
  const settings = roomSettings(room);

  const validation = validateMove(engineBoard, topCardId, bottomCardId, intent, settings);

  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // Optimistic lock on room.turn_number so duplicate concurrent submits fail cleanly
  const nextTurnNumber = room.turn_number + 1;
  const remainingDeck = [...deckCards];
  if (intent.cardChoice === 'top') {
    remainingDeck.shift();
  } else {
    remainingDeck.pop();
  }

  const nextZ = engineBoard.reduce((max, c) => Math.max(max, c.zIndex), 0) + 1;
  const beforeScores = computeScores(engineBoard).byColor;

  const { data: insertedCard, error: insertErr } = await admin
    .from('board_cards')
    .insert({
      room_id: room.id,
      z_index: nextZ,
      owner_player_id: activePlayer.id,
      color: cardColorOf(validation.placement.cardDefId, activePlayer.color),
      card_def_id: cardDefIdOf(validation.placement.cardDefId),
      x: validation.placement.x,
      y: validation.placement.y,
      rotation_deg: validation.placement.rotationDeg,
      flipped: validation.placement.flipped,
    })
    .select('*')
    .single();

  if (insertErr || !insertedCard) {
    throw new Error(insertErr?.message ?? 'Failed to commit card to board');
  }

  const updatedEngineBoard: BoardCard[] = [
    ...engineBoard,
    {
      id: insertedCard.id,
      zIndex: insertedCard.z_index,
      ownerId: insertedCard.owner_player_id,
      color: insertedCard.color,
      cardDefId: insertedCard.card_def_id,
      x: insertedCard.x,
      y: insertedCard.y,
      rotationDeg: insertedCard.rotation_deg,
      flipped: insertedCard.flipped,
    },
  ];

  const afterScores = computeScores(updatedEngineBoard).byColor;
  const scoreDeltas: Record<string, number> = {};
  for (const p of players) {
    const delta = scoreForColor(afterScores, p.color) - scoreForColor(beforeScores, p.color);
    if (delta !== 0) scoreDeltas[p.id] = delta;
  }

  // Persist updated hidden deck
  await admin
    .from('player_decks')
    .update({ card_ids: remainingDeck })
    .eq('room_id', room.id)
    .eq('player_id', activePlayer.id);

  // Update each player's cards_remaining & visible_score
  const remainingMap = new Map<string, number>();
  for (const p of players) {
    const rem = p.id === activePlayer.id ? remainingDeck.length : p.cards_remaining;
    remainingMap.set(p.id, rem);
    await admin
      .from('room_players')
      .update({
        cards_remaining: rem,
        visible_score: scoreForColor(afterScores, p.color),
      })
      .eq('id', p.id);
  }

  // Record move history
  await admin.from('game_moves').insert({
    room_id: room.id,
    turn_number: nextTurnNumber,
    player_id: activePlayer.id,
    card_choice: intent.cardChoice,
    card_def_id: cardDefIdOf(validation.placement.cardDefId),
    flipped: validation.placement.flipped,
    placement: validation.placement,
    score_deltas: scoreDeltas,
  });

  // Determine next turn or end of game
  const turnOrder = room.turn_order;
  let nextTurnIndex = room.current_turn_index;
  let hasNextPlayer = false;

  for (let offset = 1; offset <= turnOrder.length; offset++) {
    const candidateIdx = (room.current_turn_index + offset) % turnOrder.length;
    const candidateId = turnOrder[candidateIdx];
    if ((remainingMap.get(candidateId) ?? 0) > 0) {
      nextTurnIndex = candidateIdx;
      hasNextPlayer = true;
      break;
    }
  }

  let nextStatus: 'playing' | 'finished' = 'playing';
  let winnerIds: string[] = [];
  let nextRound = room.round ?? 1;
  let turnOrderUpdate: string[] = turnOrder;

  if (!hasNextPlayer && hasNextRound(settings, nextRound)) {
    // Limited Space: bank this round's dots and deal the next suit
    const banked = players.map((p) => ({
      ...p,
      banked_score: (p.banked_score ?? 0) + scoreForColor(afterScores, p.color),
    }));
    nextRound += 1;
    const plan = await dealRound(admin, room.id, settings, banked, nextRound);
    for (const p of banked) {
      await admin
        .from('room_players')
        .update({ banked_score: p.banked_score, visible_score: 0, cards_remaining: plan.decks[p.id].length })
        .eq('id', p.id);
    }
    turnOrderUpdate = plan.turnOrder;
    nextTurnIndex = plan.firstIndex;
  } else if (!hasNextPlayer) {
    nextStatus = 'finished';
    const total = (p: DbPlayer) => (p.banked_score ?? 0) + scoreForColor(afterScores, p.color);
    const topScore = Math.max(...players.map(total));
    winnerIds = players.filter((p) => total(p) === topScore).map((p) => p.id);
  }

  const { data: lockedRoom, error: lockErr } = await admin
    .from('rooms')
    .update({
      status: nextStatus,
      current_turn_index: nextTurnIndex,
      turn_number: nextTurnNumber,
      turn_order: turnOrderUpdate,
      round: nextRound,
      winner_ids: winnerIds,
      updated_at: new Date().toISOString(),
    })
    .eq('id', room.id)
    .eq('turn_number', room.turn_number)
    .select('id')
    .maybeSingle();

  if (lockErr || !lockedRoom) {
    throw new Error('Concurrent turn conflict; please retry.');
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization') ?? '';
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();

    if (authErr || !user) {
      return jsonResponse({ error: 'Unauthorized: valid Supabase session required.' }, 401);
    }

    const admin = createClient(supabaseUrl, serviceKey, { db: { schema: 'tactica' } });
    const payload = await req.json();
    const action = payload?.action as string;

    if (action === 'create_room') {
      const displayName = sanitizeDisplayName(payload.displayName, 'Host');
      const settings: RoomSettings = {
        ...DEFAULT_ROOM_SETTINGS,
        ...(payload.settings ?? {}),
      };
      settings.maxPlayers = Math.min(6, Math.max(2, Number(settings.maxPlayers) || 4));

      await admin.from('profiles').upsert({ id: user.id, display_name: displayName });

      let code = generateRoomCode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const { data: existing } = await admin
          .from('rooms')
          .select('id')
          .eq('code', code)
          .maybeSingle();
        if (!existing) break;
        code = generateRoomCode();
      }

      const { data: room, error: roomErr } = await admin
        .from('rooms')
        .insert({
          code,
          host_id: user.id,
          status: 'lobby',
          settings,
        })
        .select('*')
        .single();

      if (roomErr || !room) {
        return jsonResponse({ error: roomErr?.message ?? 'Could not create room' }, 400);
      }

      const { error: playerErr } = await admin.from('room_players').insert({
        room_id: room.id,
        user_id: user.id,
        seat_index: 0,
        display_name: displayName,
        color: ALL_COLORS[0],
        is_bot: false,
        is_ready: true,
      });

      if (playerErr) {
        return jsonResponse({ error: playerErr.message }, 400);
      }

      const snapshot = await buildSnapshotResponse(admin, room.id, user.id);
      return jsonResponse(snapshot);
    }

    if (action === 'join_room') {
      const code = String(payload.code ?? '').trim().toUpperCase();
      const displayName = sanitizeDisplayName(payload.displayName, 'Player');

      await admin.from('profiles').upsert({ id: user.id, display_name: displayName });

      const { data: room, error: roomErr } = await admin
        .from('rooms')
        .select('*')
        .eq('code', code)
        .maybeSingle();

      if (roomErr || !room) {
        return jsonResponse({ error: `Room "${code}" not found.` }, 404);
      }

      const { data: players } = await admin
        .from('room_players')
        .select('*')
        .eq('room_id', room.id)
        .order('seat_index', { ascending: true });

      const typedPlayers = (players ?? []) as DbPlayer[];
      const alreadySeated = typedPlayers.find((p) => p.user_id === user.id);
      if (alreadySeated) {
        if (room.status === 'lobby' && displayName !== alreadySeated.display_name) {
          await admin
            .from('room_players')
            .update({ display_name: displayName })
            .eq('id', alreadySeated.id);
        }
        const snapshot = await buildSnapshotResponse(admin, room.id, user.id);
        return jsonResponse(snapshot);
      }

      if (room.status !== 'lobby') {
        return jsonResponse({ error: 'Match already in progress.' }, 400);
      }

      const maxPlayers = Number(room.settings?.maxPlayers ?? 4);
      if (typedPlayers.length >= maxPlayers) {
        return jsonResponse({ error: 'Room is full.' }, 400);
      }

      const usedSeats = new Set(typedPlayers.map((p) => p.seat_index));
      let nextSeat = 0;
      while (usedSeats.has(nextSeat) && nextSeat < maxPlayers) nextSeat++;

      const nextColor = pickColorFor(
        { ...DEFAULT_ROOM_SETTINGS, ...(room.settings ?? {}) },
        typedPlayers.map((p) => p.color),
      );

      const { error: insertErr } = await admin.from('room_players').insert({
        room_id: room.id,
        user_id: user.id,
        seat_index: nextSeat,
        display_name: displayName,
        color: nextColor,
        is_bot: false,
        is_ready: false,
      });

      if (insertErr) {
        return jsonResponse({ error: insertErr.message }, 400);
      }

      const snapshot = await buildSnapshotResponse(admin, room.id, user.id);
      return jsonResponse(snapshot);
    }

    const roomId = payload.roomId as string;
    if (!roomId) {
      return jsonResponse({ error: 'roomId is required.' }, 400);
    }

    const { data: roomRow } = await admin
      .from('rooms')
      .select('*')
      .eq('id', roomId)
      .maybeSingle();

    if (!roomRow) {
      return jsonResponse({ error: 'Room not found.' }, 404);
    }
    const room = roomRow as DbRoom;

    const { data: playersRows } = await admin
      .from('room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('seat_index', { ascending: true });
    const players = (playersRows ?? []) as DbPlayer[];
    const callerSeat = players.find((p) => p.user_id === user.id);

    if (!callerSeat && room.host_id !== user.id) {
      return jsonResponse({ error: 'You are not a member of this room.' }, 403);
    }

    if (action === 'get_room_state') {
      const snapshot = await buildSnapshotResponse(admin, roomId, user.id);
      return jsonResponse(snapshot);
    }

    if (action === 'update_lobby') {
      if (room.status !== 'lobby') {
        return jsonResponse({ error: 'Lobby settings cannot be changed mid-match.' }, 400);
      }
      const patch = payload.patch ?? {};
      const isHost = room.host_id === user.id;

      if (patch.settings && isHost) {
        const nextSettings: RoomSettings = {
          ...DEFAULT_ROOM_SETTINGS,
          ...room.settings,
          ...patch.settings,
        };
        nextSettings.maxPlayers = Math.min(6, Math.max(2, Number(nextSettings.maxPlayers) || 4));
        if (nextSettings.maxPlayers < players.length) {
          return jsonResponse(
            { error: `Remove ${players.length - nextSettings.maxPlayers} player(s) before shrinking seats.` },
            400,
          );
        }
        await admin
          .from('rooms')
          .update({ settings: nextSettings, updated_at: new Date().toISOString() })
          .eq('id', roomId);
        if (nextSettings.mode !== roomSettings(room).mode) {
          const recolored = recolorForMode(
            nextSettings,
            [...players].sort((a, b) => a.seat_index - b.seat_index),
          );
          for (const p of players) {
            if (recolored[p.id] !== p.color) {
              await admin.from('room_players').update({ color: recolored[p.id] }).eq('id', p.id);
              p.color = recolored[p.id];
            }
          }
        }
      }

      if (patch.addBot && isHost) {
        const maxPlayers = Number(room.settings?.maxPlayers ?? 4);
        if (players.length >= maxPlayers) {
          return jsonResponse({ error: 'All seats are already filled.' }, 400);
        }
        const usedSeats = new Set(players.map((p) => p.seat_index));
        let nextSeat = 0;
        while (usedSeats.has(nextSeat) && nextSeat < maxPlayers) nextSeat++;
        const nextColor = pickColorFor(roomSettings(room), players.map((p) => p.color));
        const botCount = players.filter((p) => p.is_bot).length + 1;

        await admin.from('room_players').insert({
          room_id: roomId,
          user_id: null,
          seat_index: nextSeat,
          display_name: `Bot ${botCount}`,
          color: nextColor,
          is_bot: true,
          is_ready: true,
        });
      }

      if (patch.removePlayerId && isHost) {
        const target = players.find((p) => p.id === patch.removePlayerId);
        if (!target) {
          return jsonResponse({ error: 'Target player not found.' }, 404);
        }
        if (target.user_id === user.id) {
          return jsonResponse({ error: 'Host cannot remove themselves.' }, 400);
        }
        await admin.from('room_players').delete().eq('id', target.id);
      }

      if (typeof patch.isReady === 'boolean' && callerSeat) {
        await admin
          .from('room_players')
          .update({ is_ready: patch.isReady })
          .eq('id', callerSeat.id);
      }

      if (typeof patch.displayName === 'string' && callerSeat) {
        await admin
          .from('room_players')
          .update({ display_name: sanitizeDisplayName(patch.displayName, callerSeat.display_name) })
          .eq('id', callerSeat.id);
      }

      if (patch.color && ALL_COLORS.includes(patch.color)) {
        const targetPlayerId = isHost && patch.targetPlayerId ? patch.targetPlayerId : callerSeat?.id;
        if (targetPlayerId) {
          const others = players.filter(
            (p) => p.color === patch.color && p.id !== targetPlayerId,
          ).length;
          if (others >= colorLimit(roomSettings(room))) {
            return jsonResponse({ error: 'That colour is already taken.' }, 400);
          }
          await admin
            .from('room_players')
            .update({ color: patch.color })
            .eq('id', targetPlayerId);
        }
      }

      const snapshot = await buildSnapshotResponse(admin, roomId, user.id);
      return jsonResponse(snapshot);
    }

    if (action === 'start_game') {
      if (room.host_id !== user.id) {
        return jsonResponse({ error: 'Only the host can start the match.' }, 403);
      }
      if (room.status !== 'lobby') {
        return jsonResponse({ error: 'Game has already started.' }, 400);
      }
      const settings = roomSettings(room);
      const startError = lobbyStartError(settings, players);
      if (startError) {
        return jsonResponse({ error: startError }, 400);
      }

      const unreadyHuman = players.find(
        (p) => !p.is_bot && p.user_id !== room.host_id && !p.is_ready,
      );
      if (unreadyHuman) {
        return jsonResponse(
          { error: `Waiting for ${unreadyHuman.display_name} to mark Ready.` },
          400,
        );
      }

      await admin.from('game_moves').delete().eq('room_id', roomId);
      const plan = await dealRound(admin, roomId, settings, players, 1);
      for (const p of players) {
        await admin
          .from('room_players')
          .update({
            cards_remaining: plan.decks[p.id].length,
            visible_score: 0,
            banked_score: 0,
            is_ready: true,
          })
          .eq('id', p.id);
      }

      await admin
        .from('rooms')
        .update({
          status: 'playing',
          turn_order: plan.turnOrder,
          current_turn_index: plan.firstIndex,
          turn_number: 0,
          round: 1,
          winner_ids: [],
          updated_at: new Date().toISOString(),
        })
        .eq('id', roomId);

      const snapshot = await buildSnapshotResponse(admin, roomId, user.id);
      return jsonResponse(snapshot);
    }

    if (action === 'submit_move') {
      if (room.status !== 'playing') {
        return jsonResponse({ error: 'Game is not active.' }, 400);
      }
      const expectedTurnNumber = Number(payload.expectedTurnNumber);
      if (room.turn_number !== expectedTurnNumber) {
        return jsonResponse({ error: 'Turn state changed; syncing latest board.' }, 409);
      }

      const activePlayerId = room.turn_order[room.current_turn_index];
      const activePlayer = players.find((p) => p.id === activePlayerId);
      if (!activePlayer || activePlayer.user_id !== user.id || activePlayer.is_bot) {
        return jsonResponse({ error: 'It is not your turn.' }, 403);
      }

      const [{ data: deckRow }, { data: boardRows }] = await Promise.all([
        admin
          .from('player_decks')
          .select('card_ids')
          .eq('room_id', roomId)
          .eq('player_id', activePlayer.id)
          .single(),
        admin
          .from('board_cards')
          .select('*')
          .eq('room_id', roomId)
          .order('z_index', { ascending: true }),
      ]);

      const deckCards = (deckRow?.card_ids as string[] | undefined) ?? [];
      await commitValidatedMove(
        admin,
        room,
        players,
        activePlayer,
        deckCards,
        (boardRows ?? []) as DbBoardCard[],
        payload.intent as MoveIntent,
      );

      const snapshot = await buildSnapshotResponse(admin, roomId, user.id);
      return jsonResponse(snapshot);
    }

    if (action === 'step_bot') {
      if (room.status !== 'playing') {
        const snapshot = await buildSnapshotResponse(admin, roomId, user.id);
        return jsonResponse(snapshot);
      }
      const expectedTurnNumber = Number(payload.expectedTurnNumber);
      if (room.turn_number !== expectedTurnNumber) {
        const snapshot = await buildSnapshotResponse(admin, roomId, user.id);
        return jsonResponse(snapshot);
      }

      const activePlayerId = room.turn_order[room.current_turn_index];
      const activePlayer = players.find((p) => p.id === activePlayerId);
      if (!activePlayer || !activePlayer.is_bot) {
        const snapshot = await buildSnapshotResponse(admin, roomId, user.id);
        return jsonResponse(snapshot);
      }

      const [{ data: deckRow }, { data: boardRows }] = await Promise.all([
        admin
          .from('player_decks')
          .select('card_ids')
          .eq('room_id', roomId)
          .eq('player_id', activePlayer.id)
          .single(),
        admin
          .from('board_cards')
          .select('*')
          .eq('room_id', roomId)
          .order('z_index', { ascending: true }),
      ]);

      const deckCards = (deckRow?.card_ids as string[] | undefined) ?? [];
      const topCardId = deckCards[0] ?? null;
      const bottomCardId = deckCards[deckCards.length - 1] ?? null;
      const settings = roomSettings(room);

      const botIntent = chooseBotMove(
        toEngineBoard((boardRows ?? []) as DbBoardCard[]),
        activePlayer.id,
        activePlayer.color,
        topCardId,
        bottomCardId,
        settings,
      );

      if (!botIntent) {
        return jsonResponse({ error: 'Bot had no valid moves.' }, 500);
      }

      await commitValidatedMove(
        admin,
        room,
        players,
        activePlayer,
        deckCards,
        (boardRows ?? []) as DbBoardCard[],
        botIntent,
      );

      const snapshot = await buildSnapshotResponse(admin, roomId, user.id);
      return jsonResponse(snapshot);
    }

    if (action === 'rematch') {
      if (room.host_id !== user.id) {
        return jsonResponse({ error: 'Only the host can start a rematch.' }, 403);
      }

      await admin.from('board_cards').delete().eq('room_id', roomId);
      await admin.from('game_moves').delete().eq('room_id', roomId);
      await admin.from('player_decks').delete().eq('room_id', roomId);

      for (const p of players) {
        await admin
          .from('room_players')
          .update({
            cards_remaining: 0,
            visible_score: 0,
            banked_score: 0,
            has_left: false,
            is_ready: p.is_bot || p.user_id === room.host_id,
          })
          .eq('id', p.id);
      }

      await admin
        .from('rooms')
        .update({
          status: 'lobby',
          turn_order: [],
          current_turn_index: 0,
          turn_number: 0,
          round: 1,
          winner_ids: [],
          updated_at: new Date().toISOString(),
        })
        .eq('id', roomId);

      const snapshot = await buildSnapshotResponse(admin, roomId, user.id);
      return jsonResponse(snapshot);
    }

    if (action === 'leave_room') {
      if (callerSeat && room.status === 'lobby') {
        await admin.from('room_players').delete().eq('id', callerSeat.id);
        const remainingHumans = players.filter(
          (p) => !p.is_bot && p.id !== callerSeat.id && p.user_id,
        );
        if (remainingHumans.length === 0) {
          await admin.from('rooms').delete().eq('id', roomId);
        } else if (room.host_id === user.id) {
          await admin
            .from('rooms')
            .update({ host_id: remainingHumans[0].user_id })
            .eq('id', roomId);
          await admin
            .from('room_players')
            .update({ is_ready: true })
            .eq('id', remainingHumans[0].id);
        }
        return jsonResponse({ ok: true });
      }

      // Mid-match: the seat stays so the game can go on, and a bot plays it from now on.
      // With targetPlayerId, the host hands a disconnected player's stalled turn to a bot
      // (anyone may do it when the disconnected player is the host).
      const targetId = typeof payload.targetPlayerId === 'string' ? payload.targetPlayerId : null;
      const seat = targetId ? players.find((p) => p.id === targetId) : callerSeat;
      if (room.status !== 'lobby' && seat && !seat.is_bot) {
        if (targetId) {
          const isStalledTurn = room.turn_order[room.current_turn_index] === seat.id;
          const mayTakeOver = room.host_id === user.id || seat.user_id === room.host_id;
          if (!callerSeat || !isStalledTurn || !mayTakeOver) {
            return jsonResponse({ error: 'You can only take over the seat whose turn is stalled.' }, 403);
          }
        }
        await admin
          .from('room_players')
          .update({ is_bot: true, user_id: null, has_left: true })
          .eq('id', seat.id);
        if (room.host_id === seat.user_id) {
          const nextHost = players.find((p) => !p.is_bot && p.user_id && p.id !== seat.id);
          if (nextHost) {
            await admin.from('rooms').update({ host_id: nextHost.user_id }).eq('id', roomId);
          }
        }
      }
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: `Unknown action: ${action}` }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return jsonResponse({ error: message }, 400);
  }
});
