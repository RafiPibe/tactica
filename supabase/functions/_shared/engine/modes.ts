import { getSuitCardIds, PLAYER_DECK_CARDS } from './cards.ts';
import { determineFirstPlayerIndex, pickUnusedColor, shuffleDeck } from './rules.ts';
import type { CardSuit, PlayerColor, RoomSettings } from './types.ts';

/**
 * Official Tacta variants:
 * - classic:  basic game; Quick Round = deckMode removes one or two suits.
 * - limited:  Limited Space, 3 rounds with one suit each, scores added up.
 * - sabotage: pass one of your suits to the player on your left; you only score your own colour.
 * - teams:    Team Play, two players share a colour and split its deck; teams alternate turns.
 */

export const LIMITED_SPACE_ROUNDS = 3;
const SUITS: CardSuit[] = ['circle', 'square', 'triangle'];

/** Sabotage hands mix colours, so a hand card id can name its deck colour: "tacta_06@pink". */
export function cardColorOf(cardId: string, fallback: PlayerColor): PlayerColor {
  return (cardId.split('@')[1] as PlayerColor | undefined) ?? fallback;
}

export function cardDefIdOf(cardId: string): string {
  return cardId.split('@')[0];
}

/** A player's score: every visible dot of their colour (teammates share it). */
export function scoreForColor(byColor: Record<string, number>, color: PlayerColor): number {
  return byColor[color] ?? 0;
}

/** How many players may share one colour in this mode. */
export function colorLimit(settings: RoomSettings): number {
  return settings.mode === 'teams' ? 2 : 1;
}

/** Colour for a newly seated player or bot: in Team Play, fill a half-empty team first. */
export function pickColorFor(settings: RoomSettings, usedColors: PlayerColor[]): PlayerColor {
  if (settings.mode === 'teams') {
    const halfTeam = usedColors.find((c) => usedColors.filter((u) => u === c).length === 1);
    if (halfTeam) return halfTeam;
  }
  return pickUnusedColor(usedColors);
}

/**
 * Colours after the host switches mode: Team Play pairs seats up (1+2, 3+4, 5+6),
 * other modes split any shared colour back into unique ones.
 */
export function recolorForMode(
  settings: RoomSettings,
  playersBySeat: Array<{ id: string; color: PlayerColor }>,
): Record<string, PlayerColor> {
  const out: Record<string, PlayerColor> = {};
  if (settings.mode === 'teams') {
    playersBySeat.forEach((p, i) => {
      out[p.id] = i % 2 === 0 ? p.color : out[playersBySeat[i - 1].id];
    });
    return out;
  }
  const used: PlayerColor[] = [];
  for (const p of playersBySeat) {
    out[p.id] = used.includes(p.color) ? pickUnusedColor(used) : p.color;
    used.push(out[p.id]);
  }
  return out;
}

/** Why the host can't start yet, or null when the lobby is valid for the mode. */
export function lobbyStartError(
  settings: RoomSettings,
  players: Array<{ color: PlayerColor }>,
): string | null {
  if (players.length < 2) return 'Need at least 2 players (human or bot) to start.';
  if (settings.mode === 'teams') {
    if (players.length !== 4 && players.length !== 6) return 'Team play needs 4 or 6 players.';
    const unpaired = players.some((p) => players.filter((q) => q.color === p.color).length !== 2);
    if (unpaired) return 'Give each pair of teammates the same colour.';
  }
  return null;
}

/** Turn order: seat order, except Team Play alternates teams (A1, B1, C1, A2, B2, C2). */
export function turnOrderFor(
  settings: RoomSettings,
  playersBySeat: Array<{ id: string; color: PlayerColor }>,
): string[] {
  if (settings.mode !== 'teams') return playersBySeat.map((p) => p.id);
  const teams: string[][] = [];
  const teamOf = new Map<PlayerColor, string[]>();
  for (const p of playersBySeat) {
    let team = teamOf.get(p.color);
    if (!team) {
      team = [];
      teamOf.set(p.color, team);
      teams.push(team);
    }
    team.push(p.id);
  }
  const order: string[] = [];
  for (let k = 0; k < 2; k++) for (const team of teams) if (team[k]) order.push(team[k]);
  return order;
}

function classicDeck(settings: RoomSettings, rng: () => number): string[] {
  if (settings.deckMode === 'standard') return PLAYER_DECK_CARDS.map((c) => c.id);
  // Quick Round: the same random suit(s) are removed from everyone's deck
  const kept = shuffleDeck(SUITS, rng).slice(0, settings.deckMode === 'quick' ? 1 : 2);
  return kept.flatMap((s) => getSuitCardIds(s as CardSuit));
}

export interface RoundPlan {
  turnOrder: string[];
  decks: Record<string, string[]>;
  firstIndex: number;
}

/** Deals every deck for a round (round is 1-based; only Limited Space has more than one). */
export function planRound(
  settings: RoomSettings,
  playersBySeat: Array<{ id: string; color: PlayerColor }>,
  round: number,
  rng: () => number = Math.random,
): RoundPlan {
  const turnOrder = turnOrderFor(settings, playersBySeat);
  const byId = new Map(playersBySeat.map((p) => [p.id, p]));
  const ordered = turnOrder.map((id) => byId.get(id)!);
  const decks: Record<string, string[]> = {};

  if (settings.mode === 'limited') {
    const suitCards = getSuitCardIds(SUITS[(round - 1) % SUITS.length]);
    for (const p of ordered) decks[p.id] = shuffleDeck(suitCards, rng);
  } else if (settings.mode === 'sabotage') {
    // shortcut: the suit each player passes is picked at random, not chosen; add a pre-game pick if players ask
    const passed = ordered.map(() => SUITS[Math.floor(rng() * SUITS.length)]);
    ordered.forEach((p, i) => {
      const kept = SUITS.filter((s) => s !== passed[i]).flatMap((s) => getSuitCardIds(s));
      const from = ordered[(i - 1 + ordered.length) % ordered.length];
      const received = getSuitCardIds(passed[(i - 1 + ordered.length) % ordered.length]).map(
        (id) => `${id}@${from.color}`,
      );
      decks[p.id] = shuffleDeck([...kept, ...received], rng);
    });
  } else if (settings.mode === 'teams') {
    const base = classicDeck(settings, rng);
    for (const color of new Set(ordered.map((p) => p.color))) {
      const mates = ordered.filter((p) => p.color === color);
      const split = shuffleDeck(base, rng);
      mates.forEach((p, i) => {
        decks[p.id] = split.filter((_, j) => j % mates.length === i);
      });
    }
  } else {
    const base = classicDeck(settings, rng);
    for (const p of ordered) decks[p.id] = shuffleDeck(base, rng);
  }

  const firstIndex = determineFirstPlayerIndex(
    ordered.map((p) => ({
      id: p.id,
      topCardId: decks[p.id][0],
      bottomCardId: decks[p.id][decks[p.id].length - 1],
    })),
  );
  return { turnOrder, decks, firstIndex };
}

/** Limited Space keeps going until all rounds are played; everything else is one round. */
export function hasNextRound(settings: RoomSettings, round: number): boolean {
  return settings.mode === 'limited' && round < LIMITED_SPACE_ROUNDS;
}
