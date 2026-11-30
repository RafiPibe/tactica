// Live backend smoke test: node --env-file=.env --experimental-strip-types tests/smoke.live.ts (or npx tsx)
import { createClient } from '@supabase/supabase-js';
import { chooseBotMove } from '../supabase/functions/_shared/engine/index.ts';
const url = process.env.VITE_SUPABASE_URL!, key = process.env.VITE_SUPABASE_ANON_KEY!;
const mk = async () => {
  const c = createClient(url, key, { db: { schema: 'tactica' }, auth: { persistSession: false } });
  const { error } = await c.auth.signInAnonymously(); if (error) throw error;
  const call = async (body: any) => { const { data, error } = await c.functions.invoke('room-action', { body });
    if (error) throw new Error(`${body.action}: ${await error.context?.text?.() ?? error.message}`); return data; };
  return { c, call };
};
const host = await mk(), guest = await mk();
let s = await host.call({ action: 'create_room', displayName: 'Host' });
console.log('created', s.room.code);
s = await guest.call({ action: 'join_room', code: s.room.code, displayName: 'Guest' });
s = await host.call({ action: 'update_lobby', roomId: s.room.id, patch: { addBot: true } });
console.log('players', s.players.map((p: any) => p.displayName));
await guest.call({ action: 'update_lobby', roomId: s.room.id, patch: { isReady: true } });
s = await host.call({ action: 'start_game', roomId: s.room.id });
const { data: hand, error: he } = await guest.c.rpc('get_my_hand', { p_room_id: s.room.id });
console.log('guest hand via RPC', he?.message ?? hand);
const { data: decks } = await guest.c.from('player_decks').select('*');
console.log('guest can read hidden decks?', decks?.length ? 'YES (BAD)' : 'no');
for (let i = 0; i < 6 && s.room.status === 'playing'; i++) {
  const cur = s.room.turnOrder[s.room.currentTurnIndex ?? 0];
  const p = s.players.find((x: any) => x.id === cur);
  const who = p.isBot ? 'bot' : p.userId === (await host.c.auth.getUser()).data.user!.id ? host : guest;
  if (who === 'bot') { s = await host.call({ action: 'step_bot', roomId: s.room.id, expectedTurnNumber: s.room.turnNumber }); }
  else { const st = await who.call({ action: 'get_room_state', roomId: s.room.id });
    const h = st.myHand; const intent = chooseBotMove(st.boardCards, h.playerId, p.color, h.topCardId, h.bottomCardId, st.room.settings);
    s = await who.call({ action: 'submit_move', roomId: s.room.id, expectedTurnNumber: s.room.turnNumber, intent }); }
  console.log('turn', s.room.turnNumber, p.isBot ? 'bot' : p.displayName, 'board', s.boardCards.length);
}
await host.call({ action: 'leave_room', roomId: s.room.id }); await guest.call({ action: 'leave_room', roomId: s.room.id });
console.log('OK');
