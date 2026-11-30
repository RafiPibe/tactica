import { beforeEach, describe, expect, it } from 'vitest';
import { chooseBotMove, type GameMode, type RoomSettings } from '@engine/index.ts';

// Minimal browser storage for the offline transport
class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}
Object.assign(globalThis, { localStorage: new MemoryStorage(), sessionStorage: new MemoryStorage() });

const { LocalGameTransport } = await import('@/lib/transport/localTransport');

/** Plays a whole match: the host's turns use the bot brain, everyone else is a bot. */
async function playMatch(settings: Partial<RoomSettings>, bots: number) {
  const t = new LocalGameTransport();
  let snap = await t.createRoom('Host', { maxPlayers: bots + 1 });
  snap = await t.updateLobby(snap.room.id, { settings });
  for (let i = 0; i < bots; i++) snap = await t.updateLobby(snap.room.id, { addBot: true });
  snap = await t.startGame(snap.room.id);
  const start = snap;
  const roundsSeen = new Set<number>([snap.room.round]);

  for (let guard = 0; guard < 400 && snap.room.status === 'playing'; guard++) {
    const activeId = snap.room.turnOrder[snap.room.currentTurnIndex];
    const active = snap.players.find((p) => p.id === activeId)!;
    if (active.isBot) {
      snap = await t.stepBot(snap.room.id, snap.room.turnNumber);
    } else {
      const hand = snap.myHand!;
      const intent = chooseBotMove(
        snap.boardCards,
        active.id,
        active.color,
        hand.topCardId,
        hand.bottomCardId,
        snap.room.settings,
      )!;
      snap = await t.submitMove(snap.room.id, snap.room.turnNumber, intent);
    }
    roundsSeen.add(snap.room.round);
  }
  return { start, end: snap, roundsSeen };
}

describe('Offline matches in every official mode', () => {
  beforeEach(() => {
    (localStorage as unknown as MemoryStorage).clear();
    (sessionStorage as unknown as MemoryStorage).clear();
  });

  const total = (p: { bankedScore: number; visibleScore: number }) => p.bankedScore + p.visibleScore;

  it.each<[GameMode, Partial<RoomSettings>, number]>([
    ['classic', { deckMode: 'twoSuits' }, 2],
    ['limited', {}, 2],
    ['sabotage', {}, 2],
    ['teams', {}, 3],
  ])('%s finishes with correct winners', async (mode, extra, bots) => {
    const { start, end, roundsSeen } = await playMatch({ mode, ...extra }, bots);
    expect(end.room.status).toBe('finished');
    const top = Math.max(...end.players.map(total));
    const expected = end.players.filter((p) => total(p) === top).map((p) => p.id).sort();
    expect([...end.room.winnerIds].sort()).toEqual(expected);

    if (mode === 'limited') expect([...roundsSeen].sort()).toEqual([1, 2, 3]);
    if (mode === 'classic') expect(start.myHand!.cardsRemaining).toBe(12);
    if (mode === 'sabotage') {
      // Every card on the table scores for its own colour, whoever placed it
      const offColour = end.boardCards.filter(
        (c) => c.color !== 'starter' && c.color !== end.players.find((p) => p.id === c.ownerId)?.color,
      );
      expect(offColour.length).toBeGreaterThan(0);
    }
    if (mode === 'teams') {
      // Teammates share a colour and alternate with the other team
      const colorOf = (id: string) => end.players.find((p) => p.id === id)!.color;
      const order = end.room.turnOrder.map(colorOf);
      expect(order[0]).not.toBe(order[1]);
      expect(order[0]).toBe(order[2]);
      expect(start.myHand!.cardsRemaining).toBe(9);
    }
  });
});
