// Live check of leaving mid-match: npx tsx --env-file=.env tests/leave.live.ts
import { createClient } from '@supabase/supabase-js';
const url = process.env.VITE_SUPABASE_URL!, key = process.env.VITE_SUPABASE_ANON_KEY!;
const mk = async () => {
  const c = createClient(url, key, { db: { schema: 'tactica' }, auth: { persistSession: false } });
  const { error } = await c.auth.signInAnonymously(); if (error) throw error;
  const call = async (body: any) => { const { data, error } = await c.functions.invoke('room-action', { body });
    if (error) return { error: await error.context?.text?.() ?? error.message }; return data; };
  return call;
};
const host = await mk(), guest = await mk(), third = await mk();
let s = await host({ action: 'create_room', displayName: 'Host', settings: { maxPlayers: 3 } });
const id = s.room.id;
await guest({ action: 'join_room', code: s.room.code, displayName: 'Guest' });
await third({ action: 'join_room', code: s.room.code, displayName: 'Third' });
await guest({ action: 'update_lobby', roomId: id, patch: { isReady: true } });
await third({ action: 'update_lobby', roomId: id, patch: { isReady: true } });
s = await host({ action: 'start_game', roomId: id });
const active = () => s.players.find((p: any) => p.id === s.room.turnOrder[s.room.currentTurnIndex]);

await guest({ action: 'leave_room', roomId: id });
s = await host({ action: 'get_room_state', roomId: id });
const g = s.players.find((p: any) => p.displayName === 'Guest');
console.log('guest after leaving: isBot', g.isBot, 'hasLeft', g.hasLeft, 'userId', g.userId);

// non-host may not take over someone else's seat
const thirdSeat = s.players.find((p: any) => p.displayName === 'Third');
const notHost = await third({ action: 'leave_room', roomId: id, targetPlayerId: s.players.find((p: any) => p.displayName === 'Host').id });
console.log('non-host takeover of host (only allowed if host is the stalled player):', JSON.stringify(notHost).slice(0, 90));

// play until it's Guest's (now bot) turn and step it
for (let i = 0; i < 6 && active().displayName !== 'Guest'; i++) {
  const a = active();
  if (a.displayName === 'Host' || a.displayName === 'Third') {
    // hand the human's turn to a bot via the host to keep the test short
    const r = await host({ action: 'leave_room', roomId: id, targetPlayerId: a.id });
    s = await host({ action: 'get_room_state', roomId: id });
    console.log(`host takeover of ${a.displayName}'s stalled turn:`, JSON.stringify(r), '-> isBot', s.players.find((p: any) => p.id === a.id).isBot);
    if (a.displayName === 'Host') break;
  }
}
console.log('takeover of a non-active seat refused:', JSON.stringify(await host({ action: 'leave_room', roomId: id, targetPlayerId: thirdSeat.id })).slice(0, 80));
const step = await host({ action: 'step_bot', roomId: id, expectedTurnNumber: s.room.turnNumber });
console.log('bot plays a left seat: turn', s.room.turnNumber, '->', step.room?.turnNumber ?? JSON.stringify(step).slice(0, 80));
