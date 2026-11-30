import { getCardDef } from './cards.ts';
import {
  CARD_HALF_H,
  CARD_HALF_W,
  aabbIntersects,
  dist,
  getCardWorldRect,
  getPolygonAabb,
  getShapeWorldDots,
  getShapeWorldPoly,
  mirrorPolygonX,
  normalizeAngleDeg,
  pointInAabb,
  pointInConvexPolygon,
  polygonArea,
  polygonIntersectionArea,
  rotatePoint,
  transformPolygon,
  vectorAngleDeg,
  type Aabb,
} from './geometry.ts';
import {
  ALL_COLORS,
  type BoardCard,
  type CardShapeDef,
  type LegalPlacement,
  type MoveIntent,
  type MoveValidationResult,
  type PlayerColor,
  type RoomSettings,
  type ScoreSummary,
  type Vec2,
} from './types.ts';

export const TABLE_BOUNDS_HALF_W = 540;
export const TABLE_BOUNDS_HALF_H = 380;

const OVERLAP_EPSILON = 1.5;
const EDGE_LEN_EPSILON = 0.2;
const VERTEX_MATCH_EPSILON = 0.25;

export function areShapeTypesCompatible(a: CardShapeDef, b: CardShapeDef): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'triangle') {
    // Triangles strictly connect Corner <-> Edge so cards fan at 45° cleanly without crossing
    return a.placement !== b.placement;
  }
  return a.placement === 'corner' && b.placement === 'corner';
}

export function isShapeUncovered(
  targetCard: BoardCard,
  targetShape: CardShapeDef,
  board: BoardCard[],
): boolean {
  const targetPoly = getShapeWorldPoly(targetShape, targetCard);
  for (const other of board) {
    if (other.zIndex <= targetCard.zIndex) continue;
    const otherRect = getCardWorldRect(other);
    if (polygonIntersectionArea(targetPoly, otherRect) > 0.5) {
      return false;
    }
  }
  return true;
}

export function isRectInsideTableBounds(rect: Vec2[]): boolean {
  for (const p of rect) {
    if (
      p.x < -TABLE_BOUNDS_HALF_W - 0.1 ||
      p.x > TABLE_BOUNDS_HALF_W + 0.1 ||
      p.y < -TABLE_BOUNDS_HALF_H - 0.1 ||
      p.y > TABLE_BOUNDS_HALF_H + 0.1
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Solves for rigid card transform (x, y, rotationDeg) aligning local shape edge `edgeMatchIndex`
 * onto `targetPolyWorld` edge 0 -> 1. Returns null if vertex geometry does not match.
 */
export function solveSnapTransform(
  sourcePolyLocal: Vec2[],
  flipped: boolean,
  targetPolyWorld: Vec2[],
  edgeMatchIndex: number,
): { x: number; y: number; rotationDeg: number } | null {
  const n = sourcePolyLocal.length;
  if (n !== targetPolyWorld.length || n < 3) return null;

  const localPoly = flipped ? mirrorPolygonX(sourcePolyLocal) : sourcePolyLocal;
  const s0 = localPoly[edgeMatchIndex % n];
  const s1 = localPoly[(edgeMatchIndex + 1) % n];
  const t0 = targetPolyWorld[0];
  const t1 = targetPolyWorld[1];

  const sLen = dist(s0, s1);
  const tLen = dist(t0, t1);
  if (Math.abs(sLen - tLen) > EDGE_LEN_EPSILON) return null;

  const sAngle = vectorAngleDeg({ x: s1.x - s0.x, y: s1.y - s0.y });
  const tAngle = vectorAngleDeg({ x: t1.x - t0.x, y: t1.y - t0.y });
  const rotationDeg = normalizeAngleDeg(tAngle - sAngle);

  const rs0 = rotatePoint(s0, rotationDeg);
  const x = Number((t0.x - rs0.x).toFixed(4));
  const y = Number((t0.y - rs0.y).toFixed(4));

  // Verify every transformed vertex matches the corresponding target vertex
  const placedPoly = transformPolygon(sourcePolyLocal, x, y, rotationDeg, flipped);
  for (let k = 0; k < n; k++) {
    const srcV = placedPoly[(edgeMatchIndex + k) % n];
    const tgtV = targetPolyWorld[k];
    if (dist(srcV, tgtV) > VERTEX_MATCH_EPSILON) {
      return null;
    }
  }

  return { x, y, rotationDeg };
}

export function validateConnectedTransform(
  board: BoardCard[],
  targetCard: BoardCard,
  targetShape: CardShapeDef,
  sourceShape: CardShapeDef,
  x: number,
  y: number,
  rotationDeg: number,
  flipped: boolean,
  settings: RoomSettings,
): boolean {
  if (!areShapeTypesCompatible(sourceShape, targetShape)) return false;
  if (!isShapeUncovered(targetCard, targetShape, board)) return false;

  const targetPolyWorld = getShapeWorldPoly(targetShape, targetCard);
  const targetArea = polygonArea(targetPolyWorld);
  const newCardRect = getCardWorldRect({ x, y, rotationDeg });

  if (settings.tableMode === 'bounded' && !isRectInsideTableBounds(newCardRect)) {
    return false;
  }

  // Must overlap target card ONLY on the matched shape itself (continuous outline guarantee!)
  const targetCardRect = getCardWorldRect(targetCard);
  const overlapWithTarget = polygonIntersectionArea(newCardRect, targetCardRect);
  if (Math.abs(overlapWithTarget - targetArea) > OVERLAP_EPSILON) {
    return false;
  }

  // Verify placed source shape truly covers target shape
  const sourcePolyWorld = getShapeWorldPoly(sourceShape, { x, y, rotationDeg, flipped });
  const shapeOverlap = polygonIntersectionArea(sourcePolyWorld, targetPolyWorld);
  if (Math.abs(shapeOverlap - targetArea) > OVERLAP_EPSILON) {
    return false;
  }

  // Cannot overlap ANY other card on the board (edge touching is permitted)
  for (const other of board) {
    if (other.id === targetCard.id) continue;
    const otherRect = getCardWorldRect(other);
    if (polygonIntersectionArea(newCardRect, otherRect) > OVERLAP_EPSILON) {
      return false;
    }
  }

  return true;
}

export function getLegalPlacementsForCard(
  board: BoardCard[],
  cardDefId: string,
  cardChoice: 'top' | 'bottom',
  flipped: boolean,
  settings: RoomSettings,
): LegalPlacement[] {
  const sourceCardDef = getCardDef(cardDefId);
  const placements: LegalPlacement[] = [];

  // Precompute rects + AABBs once per board card
  const boardGeometry = board.map((card) => {
    const rect = getCardWorldRect(card);
    return {
      card,
      rect,
      aabb: getPolygonAabb(rect),
    };
  });

  for (let bIdx = 0; bIdx < boardGeometry.length; bIdx++) {
    const { card: targetCard, rect: targetCardRect } = boardGeometry[bIdx];
    const targetCardDef = getCardDef(targetCard.cardDefId);

    for (const targetShape of targetCardDef.shapes) {
      const targetPolyWorld = getShapeWorldPoly(targetShape, targetCard);
      const targetShapeAabb = getPolygonAabb(targetPolyWorld);

      // Fast uncovered check using precomputed board geometry
      let uncovered = true;
      for (let k = 0; k < boardGeometry.length; k++) {
        if (boardGeometry[k].card.zIndex <= targetCard.zIndex) continue;
        if (!aabbIntersects(targetShapeAabb, boardGeometry[k].aabb, 0.5)) continue;
        if (polygonIntersectionArea(targetPolyWorld, boardGeometry[k].rect) > 0.5) {
          uncovered = false;
          break;
        }
      }
      if (!uncovered) continue;

      const targetArea = polygonArea(targetPolyWorld);

      for (const sourceShape of sourceCardDef.shapes) {
        if (!areShapeTypesCompatible(sourceShape, targetShape)) continue;

        const seenTransforms = new Set<string>();
        let variantIndex = 0;

        for (let edgeIdx = 0; edgeIdx < sourceShape.poly.length; edgeIdx++) {
          const solved = solveSnapTransform(
            sourceShape.poly,
            flipped,
            targetPolyWorld,
            edgeIdx,
          );
          if (!solved) continue;

          const transformKey = `${Math.round(solved.x * 10)},${Math.round(solved.y * 10)},${Math.round(solved.rotationDeg * 10)}`;
          if (seenTransforms.has(transformKey)) continue;

          const newCardRect = getCardWorldRect(solved);
          if (settings.tableMode === 'bounded' && !isRectInsideTableBounds(newCardRect)) {
            continue;
          }

          const overlapWithTarget = polygonIntersectionArea(newCardRect, targetCardRect);
          if (Math.abs(overlapWithTarget - targetArea) > OVERLAP_EPSILON) {
            continue;
          }

          const sourcePolyWorld = getShapeWorldPoly(sourceShape, {
            ...solved,
            flipped,
          });
          const shapeOverlap = polygonIntersectionArea(sourcePolyWorld, targetPolyWorld);
          if (Math.abs(shapeOverlap - targetArea) > OVERLAP_EPSILON) {
            continue;
          }

          const newAabb: Aabb = getPolygonAabb(newCardRect);
          let collides = false;
          for (let k = 0; k < boardGeometry.length; k++) {
            if (k === bIdx) continue;
            if (!aabbIntersects(newAabb, boardGeometry[k].aabb, 0.2)) continue;
            if (polygonIntersectionArea(newCardRect, boardGeometry[k].rect) > OVERLAP_EPSILON) {
              collides = true;
              break;
            }
          }
          if (collides) continue;

          seenTransforms.add(transformKey);
          placements.push({
            intent: {
              type: 'connect',
              cardChoice,
              flipped,
              sourceShapeId: sourceShape.id,
              targetBoardCardId: targetCard.id,
              targetShapeId: targetShape.id,
              variantIndex,
            },
            x: solved.x,
            y: solved.y,
            rotationDeg: solved.rotationDeg,
            flipped,
            cardDefId,
            targetBoardCardId: targetCard.id,
            targetShapeId: targetShape.id,
            sourceShapeId: sourceShape.id,
          });
          variantIndex++;
        }
      }
    }
  }

  return placements;
}

export function hasAnyConnectedPlacement(
  board: BoardCard[],
  cardDefId: string,
  settings: RoomSettings,
): boolean {
  for (const flipped of [false, true]) {
    if (getLegalPlacementsForCard(board, cardDefId, 'top', flipped, settings).length > 0) {
      return true;
    }
  }
  return false;
}

export function isIsolatedRectValid(
  board: BoardCard[],
  x: number,
  y: number,
  rotationDeg: number,
  settings: RoomSettings,
): boolean {
  const newRect = getCardWorldRect({ x, y, rotationDeg });
  if (settings.tableMode === 'bounded' && !isRectInsideTableBounds(newRect)) {
    return false;
  }
  for (const card of board) {
    const otherRect = getCardWorldRect(card);
    // Isolated placement must not touch or overlap any existing card
    const expandedOverlap = polygonIntersectionArea(newRect, otherRect);
    if (expandedOverlap > 0.1) return false;
    // Also reject exact edge-to-edge touching when isolated
    for (const p of newRect) {
      if (pointInConvexPolygon(p, otherRect, 0.5)) return false;
    }
    for (const p of otherRect) {
      if (pointInConvexPolygon(p, newRect, 0.5)) return false;
    }
  }
  return true;
}

export function findDefaultIsolatedSpot(
  board: BoardCard[],
  settings: RoomSettings,
): { x: number; y: number; rotationDeg: number } | null {
  if (board.length === 0) {
    return { x: 0, y: 0, rotationDeg: 0 };
  }

  // Search concentric spiral grid around origin
  const stepX = CARD_HALF_W * 2 + 24;
  const stepY = CARD_HALF_H * 2 + 24;
  for (let ring = 1; ring <= 8; ring++) {
    for (let gx = -ring; gx <= ring; gx++) {
      for (let gy = -ring; gy <= ring; gy++) {
        if (Math.abs(gx) !== ring && Math.abs(gy) !== ring) continue;
        const x = gx * stepX;
        const y = gy * stepY;
        if (isIsolatedRectValid(board, x, y, 0, settings)) {
          return { x, y, rotationDeg: 0 };
        }
      }
    }
  }
  return null;
}

export function validateMove(
  board: BoardCard[],
  topCardId: string | null,
  bottomCardId: string | null,
  intent: MoveIntent,
  settings: RoomSettings,
): MoveValidationResult {
  const chosenCardId = intent.cardChoice === 'top' ? topCardId : bottomCardId;
  if (!chosenCardId) {
    return { valid: false, error: `No ${intent.cardChoice} card available in hand.` };
  }

  if (intent.type === 'connect') {
    const targetCard = board.find((c) => c.id === intent.targetBoardCardId);
    if (!targetCard) {
      return { valid: false, error: 'Target card is no longer on the board.' };
    }

    const candidates = getLegalPlacementsForCard(
      board,
      chosenCardId,
      intent.cardChoice,
      intent.flipped,
      settings,
    ).filter(
      (p) =>
        p.targetBoardCardId === intent.targetBoardCardId &&
        p.targetShapeId === intent.targetShapeId &&
        p.sourceShapeId === intent.sourceShapeId,
    );

    const matched = candidates[intent.variantIndex];
    if (!matched) {
      return { valid: false, error: 'Illegal placement or target shape is already covered.' };
    }

    return {
      valid: true,
      placement: {
        x: matched.x,
        y: matched.y,
        rotationDeg: matched.rotationDeg,
        flipped: intent.flipped,
        cardDefId: chosenCardId,
      },
    };
  }

  // Isolated fallback
  if (hasAnyConnectedPlacement(board, chosenCardId, settings)) {
    return {
      valid: false,
      error: 'A legal shape connection exists for this card; isolated placement is not allowed.',
    };
  }

  const normalizedRot = normalizeAngleDeg(intent.rotationDeg);
  if (!Number.isFinite(intent.x) || !Number.isFinite(intent.y)) {
    return { valid: false, error: 'Invalid isolated placement coordinates.' };
  }

  if (!isIsolatedRectValid(board, intent.x, intent.y, normalizedRot, settings)) {
    return {
      valid: false,
      error: 'Isolated card must not touch, overlap other cards, or overhang the table.',
    };
  }

  return {
    valid: true,
    placement: {
      x: Number(intent.x.toFixed(2)),
      y: Number(intent.y.toFixed(2)),
      rotationDeg: normalizedRot,
      flipped: intent.flipped,
      cardDefId: chosenCardId,
    },
  };
}

export function computeScores(board: BoardCard[]): ScoreSummary {
  const sorted = [...board].sort((a, b) => a.zIndex - b.zIndex);
  const rects = sorted.map((c) => getCardWorldRect(c));
  const aabbs = rects.map((r) => getPolygonAabb(r));

  const byPlayer: Record<string, number> = {};
  const byColor: Record<PlayerColor, number> = {
    blue: 0,
    green: 0,
    orange: 0,
    pink: 0,
    purple: 0,
    red: 0,
  };
  const dots: ScoreSummary['dots'] = [];

  for (let i = 0; i < sorted.length; i++) {
    const card = sorted[i];
    if (card.color === 'starter' || !card.ownerId) continue;

    const cardDef = getCardDef(card.cardDefId);
    for (const shape of cardDef.shapes) {
      const worldDots = getShapeWorldDots(shape, card);
      for (let dotIndex = 0; dotIndex < worldDots.length; dotIndex++) {
        const worldPt = worldDots[dotIndex];
        let visible = true;
        for (let j = i + 1; j < sorted.length; j++) {
          if (!pointInAabb(worldPt, aabbs[j], 0)) continue;
          // Strict interior check (-0.5) ensures dots under a higher card are hidden
          if (pointInConvexPolygon(worldPt, rects[j], -0.5, true)) {
            visible = false;
            break;
          }
        }

        if (visible) {
          byPlayer[card.ownerId] = (byPlayer[card.ownerId] ?? 0) + 1;
          byColor[card.color] = (byColor[card.color] ?? 0) + 1;
        }

        dots.push({
          boardCardId: card.id,
          shapeId: shape.id,
          dotIndex,
          worldPt,
          color: card.color,
          ownerId: card.ownerId,
          visible,
        });
      }
    }
  }

  return { byPlayer, byColor, dots };
}

export function determineFirstPlayerIndex(
  players: Array<{ id: string; topCardId: string; bottomCardId: string }>,
): number {
  if (players.length === 0) return 0;

  let bestIndex = 0;
  let bestMin = Infinity;
  let bestSum = Infinity;

  for (let i = 0; i < players.length; i++) {
    const topVal = getCardDef(players[i].topCardId).value;
    const bottomVal = getCardDef(players[i].bottomCardId).value;
    const minVal = Math.min(topVal, bottomVal);
    const sumVal = topVal + bottomVal;

    if (minVal < bestMin || (minVal === bestMin && sumVal < bestSum)) {
      bestMin = minVal;
      bestSum = sumVal;
      bestIndex = i;
    }
  }

  return bestIndex;
}

export function shuffleDeck(cardIds: string[], rng: () => number = Math.random): string[] {
  const arr = [...cardIds];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickUnusedColor(usedColors: PlayerColor[]): PlayerColor {
  for (const c of ALL_COLORS) {
    if (!usedColors.includes(c)) return c;
  }
  return ALL_COLORS[0];
}
