import { getCardDef } from './cards.ts';
import { cardColorOf } from './modes.ts';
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

// Scores are per colour, so the bot protects its own colour (and its teammate's) and
// treats every other colour as an opponent, including opponent cards it plays in Sabotage.
function evaluateCandidatePlacement(
  visibleDots: DotVisibility[],
  baselineByColor: Record<string, number>,
  botColor: PlayerColor,
  cardColor: PlayerColor,
  candidate: LegalPlacement,
): number {
  const newCardDef = getCardDef(candidate.cardDefId);
  const newCardDots = cardColor === botColor ? newCardDef.value : -newCardDef.value;
  const newRect = getCardWorldRect(candidate);
  const newAabb = getPolygonAabb(newRect);

  let maxOppScore = 0;
  for (const [color, beforeScore] of Object.entries(baselineByColor)) {
    if (color !== botColor && beforeScore > maxOppScore) {
      maxOppScore = beforeScore;
    }
  }

  let selfCovered = 0;
  const oppCoveredByColor: Record<string, number> = {};

  for (const dot of visibleDots) {
    if (!pointInAabb(dot.worldPt, newAabb, 0)) continue;
    if (!pointInConvexPolygon(dot.worldPt, newRect, -0.5, true)) continue;
    if (dot.color === botColor) {
      selfCovered++;
    } else {
      oppCoveredByColor[dot.color] = (oppCoveredByColor[dot.color] ?? 0) + 1;
    }
  }

  let oppLost = 0;
  let coveredLeaderBonus = 0;
  for (const [color, lost] of Object.entries(oppCoveredByColor)) {
    oppLost += lost;
    if ((baselineByColor[color] ?? 0) === maxOppScore) {
      coveredLeaderBonus += lost * 0.7;
    }
  }

  const netMyGain = newCardDots - selfCovered;
  return netMyGain * 3.0 + oppLost * 2.8 + coveredLeaderBonus - selfCovered * 3.5;
}

export function chooseBotMove(
  board: BoardCard[],
  _botOwnerId: string,
  botColor: PlayerColor,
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
  const baseline = scoreSummary.byColor;

  let bestIntent: MoveIntent | null = null;
  let bestScore = -Infinity;

  for (const { choice, cardDefId } of choices) {
    for (const flipped of [false, true]) {
      const placements = getLegalPlacementsForCard(board, cardDefId, choice, flipped, settings);
      for (const candidate of placements) {
        const heuristic =
          evaluateCandidatePlacement(
            visibleDots,
            baseline,
            botColor,
            cardColorOf(cardDefId, botColor),
            candidate,
          ) +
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
