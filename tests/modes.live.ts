// Live backend check of each game mode: npx tsx --env-file=.env tests/modes.live.ts
import { createClient } from '@supabase/supabase-js';
import { chooseBotMove } from '../supabase/functions/_shared/engine/index.ts';
const url = process.env.VITE_SUPABASE_URL!, key = process.env.VITE_SUPABASE_ANON_KEY!;
const c = createClient(url, key, { db: { schema: 'tactica' }, auth: { persistSession: false } });
const { error } = await c.auth.signInAnonymously(); if (error) throw error;
const call = async (body: any) => { const { data, error } = await c.functions.invoke('room-action', { body });
  if (error) throw new Error(`${body.action}: ${await error.context?.text?.() ?? error.message}`); return data; };
for (const [mode, bots] of [['limited', 1], ['sabotage', 1], ['teams', 3]] as const) {
  let s = await call({ action: 'create_room', displayName: 'Host', settings: { maxPlayers: bots + 1 } });
  s = await call({ action: 'update_lobby', roomId: s.room.id, patch: { settings: { mode, maxPlayers: bots + 1 } } });
  for (let i = 0; i < bots; i++) s = await call({ action: 'update_lobby', roomId: s.room.id, patch: { addBot: true } });
  s = await call({ action: 'start_game', roomId: s.room.id });
  const rounds = new Set([s.room.round]); const hand0 = s.myHand.cardsRemaining;
  const tagged = [s.myHand.topCardId, s.myHand.bottomCardId].some((id: string) => id?.includes('@'));
  for (let g = 0; g < 300 && s.room.status === 'playing'; g++) {
    const active = s.players.find((p: any) => p.id === s.room.turnOrder[s.room.currentTurnIndex]);
    if (active.isBot) s = await call({ action: 'step_bot', roomId: s.room.id, expectedTurnNumber: s.room.turnNumber });
    else {
      const intent = chooseBotMove(s.boardCards, active.id, active.color, s.myHand.topCardId, s.myHand.bottomCardId, s.room.settings);
      s = await call({ action: 'submit_move', roomId: s.room.id, expectedTurnNumber: s.room.turnNumber, intent });
    }
    rounds.add(s.room.round);
  }
  const totals = s.players.map((p: any) => `${p.displayName}(${p.color})=${p.bankedScore + p.visibleScore}`).join(' ');
  const winners = s.players.filter((p: any) => s.room.winnerIds.includes(p.id)).map((p: any) => p.displayName);
  console.log(`${mode}: status=${s.room.status} rounds=${[...rounds]} firstHand=${hand0} handHasPassedCard=${tagged} | ${totals} | winners=${winners}`);
  await call({ action: 'leave_room', roomId: s.room.id });
}
