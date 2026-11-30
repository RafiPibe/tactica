import { getCardDef } from './cards.ts';
import {
  getCardWorldRect,
  getPolygonAabb,
  pointInAabb,
  pointInConvexPolygon,
} from './geometry.ts';
import {
  computeScores,
  findDefaultIsolatedSpot,
  getLegalPlacementsForCard,
} from './rules.ts';
import type {
  BoardCard,
  DotVisibility,
  LegalPlacement,
  MoveIntent,
  PlayerColor,
  RoomSettings,
} from './types.ts';

function evaluateCandidatePlacement(
  visibleDots: DotVisibility[],
  baselineByPlayer: Record<string, number>,
  botOwnerId: string,
  candidate: LegalPlacement,
): number {
  const newCardDef = getCardDef(candidate.cardDefId);
  const newCardDots = newCardDef.value;
  const newRect = getCardWorldRect(candidate);
  const newAabb = getPolygonAabb(newRect);

  let maxOppScore = 0;
  for (const [playerId, beforeScore] of Object.entries(baselineByPlayer)) {
    if (playerId !== botOwnerId && beforeScore > maxOppScore) {
      maxOppScore = beforeScore;
    }
  }

  let selfCovered = 0;
  const oppCoveredByPlayer: Record<string, number> = {};

  for (const dot of visibleDots) {
    if (!pointInAabb(dot.worldPt, newAabb, 0)) continue;
    if (!pointInConvexPolygon(dot.worldPt, newRect, -0.5, true)) continue;
    if (dot.ownerId === botOwnerId) {
      selfCovered++;
    } else {
      oppCoveredByPlayer[dot.ownerId] = (oppCoveredByPlayer[dot.ownerId] ?? 0) + 1;
    }
  }

  let oppLost = 0;
  let coveredLeaderBonus = 0;
  for (const [playerId, lost] of Object.entries(oppCoveredByPlayer)) {
    oppLost += lost;
    if ((baselineByPlayer[playerId] ?? 0) === maxOppScore) {
      coveredLeaderBonus += lost * 0.7;
    }
  }

  const netMyGain = newCardDots - selfCovered;
  return netMyGain * 3.0 + oppLost * 2.8 + coveredLeaderBonus - selfCovered * 3.5;
}

export function chooseBotMove(
  board: BoardCard[],
  botOwnerId: string,
  _botColor: PlayerColor,
  topCardId: string | null,
  bottomCardId: string | null,
  settings: RoomSettings,
  rng: () => number = Math.random,
): MoveIntent | null {
  const choices: Array<{ choice: 'top' | 'bottom'; cardDefId: string }> = [];
  if (topCardId) choices.push({ choice: 'top', cardDefId: topCardId });
  if (bottomCardId && bottomCardId !== topCardId) {
    choices.push({ choice: 'bottom', cardDefId: bottomCardId });
  } else if (bottomCardId && choices.length === 0) {
    choices.push({ choice: 'bottom', cardDefId: bottomCardId });
  }

  if (choices.length === 0) return null;

  const scoreSummary = computeScores(board);
  const visibleDots = scoreSummary.dots.filter((d) => d.visible);
  const baseline = scoreSummary.byPlayer;

  let bestIntent: MoveIntent | null = null;
  let bestScore = -Infinity;

  for (const { choice, cardDefId } of choices) {
    for (const flipped of [false, true]) {
      const placements = getLegalPlacementsForCard(board, cardDefId, choice, flipped, settings);
      for (const candidate of placements) {
        const heuristic =
          evaluateCandidatePlacement(visibleDots, baseline, botOwnerId, candidate) +
          rng() * 0.15;
        if (heuristic > bestScore) {
          bestScore = heuristic;
          bestIntent = candidate.intent;
        }
      }
    }
  }

  if (bestIntent) return bestIntent;

  // Fallback: isolated placement
  const fallbackChoice = choices[0];
  const spot = findDefaultIsolatedSpot(board, settings);
  if (!spot) return null;

  return {
    type: 'isolated',
    cardChoice: fallbackChoice.choice,
    flipped: false,
    x: spot.x,
    y: spot.y,
    rotationDeg: spot.rotationDeg,
  };
}
