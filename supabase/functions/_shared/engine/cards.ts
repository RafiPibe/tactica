import { ensureCanonicalWinding, CARD_HALF_H, CARD_HALF_W } from './geometry.ts';
import type { CardDef, CardShapeDef, CardSuit, Vec2 } from './types.ts';

export const CORNER_SQUARE_SIZE = 40;
export const RECT_SHORT = 34;
export const RECT_LONG = 54;
export const TRI_LEG = 42;
const TRI_HALF_HYP = (TRI_LEG * Math.SQRT2) / 2; // ~29.69848
const TRI_DEPTH = TRI_LEG / Math.SQRT2; // ~29.69848
const INV_SQRT2 = Math.SQRT1_2;

type Corner = 'tl' | 'tr' | 'bl' | 'br';
type SideEdge = 'left' | 'right' | 'top' | 'bottom';

function makeSquareDots(cx: number, cy: number, count: 0 | 1 | 2 | 3 | 4): Vec2[] {
  switch (count) {
    case 0:
      return [];
    case 1:
      return [{ x: cx, y: cy }];
    case 2:
      return [
        { x: cx - 8, y: cy - 8 },
        { x: cx + 8, y: cy + 8 },
      ];
    case 3:
      return [
        { x: cx - 9, y: cy - 8 },
        { x: cx + 9, y: cy - 8 },
        { x: cx, y: cy + 9 },
      ];
    case 4:
      return [
        { x: cx - 8, y: cy - 8 },
        { x: cx + 8, y: cy - 8 },
        { x: cx - 8, y: cy + 8 },
        { x: cx + 8, y: cy + 8 },
      ];
  }
}

function makeRectDots(
  cx: number,
  cy: number,
  orientation: 'tall' | 'wide',
  count: 0 | 1 | 2 | 3 | 4,
): Vec2[] {
  if (count === 0) return [];
  if (count === 1) return [{ x: cx, y: cy }];

  if (orientation === 'tall') {
    if (count === 2) {
      return [
        { x: cx, y: cy - 11 },
        { x: cx, y: cy + 11 },
      ];
    }
    if (count === 3) {
      return [
        { x: cx, y: cy - 15 },
        { x: cx, y: cy },
        { x: cx, y: cy + 15 },
      ];
    }
    return [
      { x: cx - 6.5, y: cy - 12 },
      { x: cx + 6.5, y: cy - 12 },
      { x: cx - 6.5, y: cy + 12 },
      { x: cx + 6.5, y: cy + 12 },
    ];
  }

  // 'wide'
  if (count === 2) {
    return [
      { x: cx - 11, y: cy },
      { x: cx + 11, y: cy },
    ];
  }
  if (count === 3) {
    return [
      { x: cx - 15, y: cy },
      { x: cx, y: cy },
      { x: cx + 15, y: cy },
    ];
  }
  return [
    { x: cx - 12, y: cy - 6.5 },
    { x: cx + 12, y: cy - 6.5 },
    { x: cx - 12, y: cy + 6.5 },
    { x: cx + 12, y: cy + 6.5 },
  ];
}

function makeRightTriangleDots(
  apex: Vec2,
  uDir: Vec2,
  vDir: Vec2,
  count: 0 | 1 | 2 | 3,
): Vec2[] {
  const pt = (u: number, v: number): Vec2 => ({
    x: Number((apex.x + u * uDir.x + v * vDir.x).toFixed(4)),
    y: Number((apex.y + u * uDir.y + v * vDir.y).toFixed(4)),
  });

  switch (count) {
    case 0:
      return [];
    case 1:
      return [pt(12, 12)];
    case 2:
      return [pt(8.5, 17.5), pt(17.5, 8.5)];
    case 3:
      return [pt(7.5, 7.5), pt(20, 7.5), pt(7.5, 20)];
  }
}

export function cornerSquare(corner: Corner, dots: 0 | 1 | 2 | 3 | 4 = 0): CardShapeDef {
  const s = CORNER_SQUARE_SIZE;
  const x0 = corner === 'tl' || corner === 'bl' ? -CARD_HALF_W : CARD_HALF_W - s;
  const y0 = corner === 'tl' || corner === 'tr' ? -CARD_HALF_H : CARD_HALF_H - s;
  const cx = x0 + s / 2;
  const cy = y0 + s / 2;

  return {
    id: `sq_${corner}`,
    kind: 'square',
    placement: 'corner',
    poly: ensureCanonicalWinding([
      { x: x0, y: y0 },
      { x: x0 + s, y: y0 },
      { x: x0 + s, y: y0 + s },
      { x: x0, y: y0 + s },
    ]),
    dots: makeSquareDots(cx, cy, dots),
  };
}

export function cornerRect(
  corner: Corner,
  orientation: 'tall' | 'wide',
  dots: 0 | 1 | 2 | 3 | 4 = 0,
): CardShapeDef {
  const w = orientation === 'tall' ? RECT_SHORT : RECT_LONG;
  const h = orientation === 'tall' ? RECT_LONG : RECT_SHORT;
  const x0 = corner === 'tl' || corner === 'bl' ? -CARD_HALF_W : CARD_HALF_W - w;
  const y0 = corner === 'tl' || corner === 'tr' ? -CARD_HALF_H : CARD_HALF_H - h;
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;

  return {
    id: `rect_${orientation}_${corner}`,
    kind: 'rectangle',
    placement: 'corner',
    poly: ensureCanonicalWinding([
      { x: x0, y: y0 },
      { x: x0 + w, y: y0 },
      { x: x0 + w, y: y0 + h },
      { x: x0, y: y0 + h },
    ]),
    dots: makeRectDots(cx, cy, orientation, dots),
  };
}

export function cornerTriangle(corner: Corner, dots: 0 | 1 | 2 | 3 = 0): CardShapeDef {
  const L = TRI_LEG;
  let apex: Vec2;
  let uDir: Vec2;
  let vDir: Vec2;

  switch (corner) {
    case 'tl':
      apex = { x: -CARD_HALF_W, y: -CARD_HALF_H };
      uDir = { x: 1, y: 0 };
      vDir = { x: 0, y: 1 };
      break;
    case 'tr':
      apex = { x: CARD_HALF_W, y: -CARD_HALF_H };
      uDir = { x: -1, y: 0 };
      vDir = { x: 0, y: 1 };
      break;
    case 'bl':
      apex = { x: -CARD_HALF_W, y: CARD_HALF_H };
      uDir = { x: 1, y: 0 };
      vDir = { x: 0, y: -1 };
      break;
    case 'br':
      apex = { x: CARD_HALF_W, y: CARD_HALF_H };
      uDir = { x: -1, y: 0 };
      vDir = { x: 0, y: -1 };
      break;
  }

  return {
    id: `ctri_${corner}`,
    kind: 'triangle',
    placement: 'corner',
    poly: ensureCanonicalWinding([
      apex,
      { x: apex.x + uDir.x * L, y: apex.y + uDir.y * L },
      { x: apex.x + vDir.x * L, y: apex.y + vDir.y * L },
    ]),
    dots: makeRightTriangleDots(apex, uDir, vDir, dots),
  };
}

export function edgeTriangle(side: SideEdge, dots: 0 | 1 | 2 | 3 = 0): CardShapeDef {
  let apex: Vec2;
  let p1: Vec2;
  let p2: Vec2;
  let uDir: Vec2;
  let vDir: Vec2;

  switch (side) {
    case 'left':
      apex = { x: Number((-CARD_HALF_W + TRI_DEPTH).toFixed(4)), y: 0 };
      p1 = { x: -CARD_HALF_W, y: Number((-TRI_HALF_HYP).toFixed(4)) };
      p2 = { x: -CARD_HALF_W, y: Number(TRI_HALF_HYP.toFixed(4)) };
      uDir = { x: -INV_SQRT2, y: -INV_SQRT2 };
      vDir = { x: -INV_SQRT2, y: INV_SQRT2 };
      break;
    case 'right':
      apex = { x: Number((CARD_HALF_W - TRI_DEPTH).toFixed(4)), y: 0 };
      p1 = { x: CARD_HALF_W, y: Number((-TRI_HALF_HYP).toFixed(4)) };
      p2 = { x: CARD_HALF_W, y: Number(TRI_HALF_HYP.toFixed(4)) };
      uDir = { x: INV_SQRT2, y: -INV_SQRT2 };
      vDir = { x: INV_SQRT2, y: INV_SQRT2 };
      break;
    case 'top':
      apex = { x: 0, y: Number((-CARD_HALF_H + TRI_DEPTH).toFixed(4)) };
      p1 = { x: Number((-TRI_HALF_HYP).toFixed(4)), y: -CARD_HALF_H };
      p2 = { x: Number(TRI_HALF_HYP.toFixed(4)), y: -CARD_HALF_H };
      uDir = { x: -INV_SQRT2, y: -INV_SQRT2 };
      vDir = { x: INV_SQRT2, y: -INV_SQRT2 };
      break;
    case 'bottom':
      apex = { x: 0, y: Number((CARD_HALF_H - TRI_DEPTH).toFixed(4)) };
      p1 = { x: Number((-TRI_HALF_HYP).toFixed(4)), y: CARD_HALF_H };
      p2 = { x: Number(TRI_HALF_HYP.toFixed(4)), y: CARD_HALF_H };
      uDir = { x: -INV_SQRT2, y: INV_SQRT2 };
      vDir = { x: INV_SQRT2, y: INV_SQRT2 };
      break;
  }

  return {
    id: `etri_${side}`,
    kind: 'triangle',
    placement: 'edge',
    poly: ensureCanonicalWinding([apex, p1, p2]),
    dots: makeRightTriangleDots(apex, uDir, vDir, dots),
  };
}

function buildCard(
  id: string,
  name: string,
  suit: CardSuit,
  shapes: CardShapeDef[],
): CardDef {
  const value = shapes.reduce((acc, s) => acc + s.dots.length, 0);
  return { id, name, suit, value, shapes };
}

/**
 * Black-and-white central Starting Card ("X"), featuring all 5 connectable geometric primitives
 * (corner square, corner triangle, tall corner rectangle, wide corner rectangle, and left/right edge triangles).
 */
export const STARTER_CARD: CardDef = buildCard('starter_x', 'Center X', 'starter', [
  cornerSquare('tl', 0),
  cornerTriangle('tr', 0),
  cornerRect('bl', 'tall', 0),
  cornerRect('br', 'wide', 0),
  edgeTriangle('left', 0),
  edgeTriangle('right', 0),
]);

/**
 * Balanced 18-card Tacta player deck (3 suits x 6 cards, values 2..6 = 69 total dots per deck).
 * Each card is asymmetric so mirror-flipping unlocks distinct board extensions.
 */
export const PLAYER_DECK_CARDS: CardDef[] = [
  // ================= CIRCLE SUIT (6 cards: values 2, 3, 3, 4, 5, 6) =================
  buildCard('tacta_01', 'C-2 Orbit', 'circle', [
    cornerSquare('tl', 2),
    cornerTriangle('tr', 0),
    cornerRect('bl', 'wide', 0),
    edgeTriangle('right', 0),
  ]),
  buildCard('tacta_02', 'C-3 Prism', 'circle', [
    cornerTriangle('tl', 2),
    cornerRect('tr', 'tall', 0),
    cornerSquare('br', 1),
    edgeTriangle('left', 0),
  ]),
  buildCard('tacta_03', 'C-3 Axis', 'circle', [
    cornerRect('tl', 'wide', 2),
    cornerSquare('tr', 0),
    cornerTriangle('bl', 0),
    edgeTriangle('right', 1),
  ]),
  buildCard('tacta_04', 'C-4 Bastion', 'circle', [
    cornerSquare('tl', 3),
    cornerRect('tr', 'tall', 1),
    cornerTriangle('bl', 0),
    cornerRect('br', 'wide', 0),
    edgeTriangle('left', 0),
  ]),
  buildCard('tacta_05', 'C-5 Zenith', 'circle', [
    cornerRect('tl', 'tall', 3),
    cornerTriangle('tr', 2),
    cornerSquare('bl', 0),
    cornerTriangle('br', 0),
    edgeTriangle('right', 0),
  ]),
  buildCard('tacta_06', 'C-6 Nova', 'circle', [
    cornerSquare('tl', 4),
    cornerRect('tr', 'wide', 0),
    cornerTriangle('bl', 0),
    cornerSquare('br', 2),
    edgeTriangle('left', 0),
    edgeTriangle('right', 0),
  ]),

  // ================= SQUARE SUIT (6 cards: values 2, 3, 3, 4, 5, 6) =================
  buildCard('tacta_07', 'S-2 Grid', 'square', [
    cornerRect('tl', 'tall', 2),
    cornerSquare('tr', 0),
    cornerTriangle('br', 0),
    edgeTriangle('left', 0),
  ]),
  buildCard('tacta_08', 'S-3 Corner', 'square', [
    cornerSquare('tl', 0),
    cornerTriangle('tr', 1),
    cornerRect('bl', 'tall', 2),
    edgeTriangle('right', 0),
  ]),
  buildCard('tacta_09', 'S-3 Lattice', 'square', [
    cornerRect('tr', 'wide', 2),
    cornerSquare('bl', 1),
    cornerTriangle('br', 0),
    edgeTriangle('left', 0),
    edgeTriangle('right', 0),
  ]),
  buildCard('tacta_10', 'S-4 Anchor', 'square', [
    cornerSquare('tl', 2),
    cornerTriangle('tr', 0),
    cornerRect('bl', 'wide', 2),
    cornerSquare('br', 0),
    edgeTriangle('right', 0),
  ]),
  buildCard('tacta_11', 'S-5 Matrix', 'square', [
    cornerRect('tl', 'wide', 3),
    cornerSquare('tr', 2),
    cornerTriangle('bl', 0),
    cornerRect('br', 'tall', 0),
    edgeTriangle('left', 0),
  ]),
  buildCard('tacta_12', 'S-6 Vault', 'square', [
    cornerRect('tl', 'tall', 4),
    cornerTriangle('tr', 0),
    cornerSquare('bl', 0),
    cornerTriangle('br', 2),
    edgeTriangle('left', 0),
    edgeTriangle('right', 0),
  ]),

  // ================= TRIANGLE SUIT (6 cards: values 2, 3, 3, 4, 5, 6) =================
  buildCard('tacta_13', 'T-2 Shard', 'triangle', [
    cornerTriangle('tl', 1),
    cornerRect('tr', 'wide', 0),
    edgeTriangle('left', 1),
    cornerSquare('br', 0),
  ]),
  buildCard('tacta_14', 'T-3 Delta', 'triangle', [
    cornerSquare('tl', 0),
    cornerTriangle('bl', 2),
    cornerRect('br', 'tall', 0),
    edgeTriangle('right', 1),
  ]),
  buildCard('tacta_15', 'T-3 Spire', 'triangle', [
    cornerTriangle('tr', 2),
    cornerRect('bl', 'wide', 0),
    cornerSquare('br', 1),
    edgeTriangle('left', 0),
    edgeTriangle('right', 0),
  ]),
  buildCard('tacta_16', 'T-4 Vector', 'triangle', [
    cornerTriangle('tl', 3),
    cornerRect('tr', 'tall', 0),
    cornerSquare('bl', 0),
    cornerRect('br', 'wide', 1),
    edgeTriangle('right', 0),
  ]),
  buildCard('tacta_17', 'T-5 Apex', 'triangle', [
    cornerSquare('tl', 0),
    cornerRect('tr', 'wide', 2),
    cornerTriangle('bl', 0),
    edgeTriangle('left', 2),
    edgeTriangle('right', 1),
  ]),
  buildCard('tacta_18', 'T-6 Eclipse', 'triangle', [
    cornerRect('tl', 'wide', 3),
    cornerTriangle('tr', 0),
    cornerSquare('bl', 0),
    cornerTriangle('br', 3),
    edgeTriangle('left', 0),
    edgeTriangle('right', 0),
  ]),
];

export const ALL_CARDS_BY_ID: Record<string, CardDef> = Object.fromEntries(
  [STARTER_CARD, ...PLAYER_DECK_CARDS].map((card) => [card.id, card]),
);

export function getCardDef(cardDefId: string): CardDef {
  const card = ALL_CARDS_BY_ID[cardDefId];
  if (!card) {
    throw new Error(`Unknown Tacta card definition: ${cardDefId}`);
  }
  return card;
}

export function getDeckCardIds(deckMode: 'standard' | 'quick'): string[] {
  if (deckMode === 'quick') {
    // 2 cards per suit (6 total) for quick test/casual rounds
    return ['tacta_01', 'tacta_04', 'tacta_08', 'tacta_11', 'tacta_14', 'tacta_17'];
  }
  return PLAYER_DECK_CARDS.map((c) => c.id);
}
