import type { BoardCard, CardShapeDef, Vec2 } from './types.ts';

export const CARD_W = 120;
export const CARD_H = 180;
export const CARD_HALF_W = CARD_W / 2;
export const CARD_HALF_H = CARD_H / 2;

/** Local rectangle vertices in canonical clockwise-on-screen (positive signed area) order. */
export const CARD_LOCAL_RECT: Vec2[] = [
  { x: -CARD_HALF_W, y: -CARD_HALF_H },
  { x: CARD_HALF_W, y: -CARD_HALF_H },
  { x: CARD_HALF_W, y: CARD_HALF_H },
  { x: -CARD_HALF_W, y: CARD_HALF_H },
];

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function polygonSignedArea(poly: Vec2[]): number {
  let sum = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

export function polygonArea(poly: Vec2[]): number {
  return Math.abs(polygonSignedArea(poly));
}

export function ensureCanonicalWinding(poly: Vec2[]): Vec2[] {
  if (poly.length < 3) return [...poly];
  return polygonSignedArea(poly) >= 0 ? [...poly] : [...poly].reverse();
}

export function mirrorPointX(p: Vec2): Vec2 {
  return { x: -p.x, y: p.y };
}

export function mirrorPolygonX(poly: Vec2[]): Vec2[] {
  const mirrored = poly.map(mirrorPointX);
  return ensureCanonicalWinding(mirrored);
}

export function normalizeAngleDeg(deg: number): number {
  let wrapped = ((deg % 360) + 360) % 360;
  // Snap near multiples of 45 degrees to eliminate floating point drift
  const nearest45 = Math.round(wrapped / 45) * 45;
  if (Math.abs(wrapped - nearest45) < 1e-4) {
    wrapped = nearest45;
  }
  wrapped = ((wrapped % 360) + 360) % 360;
  if (Math.abs(wrapped - 360) < 1e-4 || Math.abs(wrapped) < 1e-4) {
    return 0;
  }
  return Number(wrapped.toFixed(6));
}

export function rotatePoint(p: Vec2, angleDeg: number): Vec2 {
  const rad = angleDeg * DEG_TO_RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: p.x * cos - p.y * sin,
    y: p.x * sin + p.y * cos,
  };
}

export function transformPoint(
  p: Vec2,
  x: number,
  y: number,
  rotationDeg: number,
  flipped: boolean,
): Vec2 {
  const local = flipped ? mirrorPointX(p) : p;
  const rotated = rotatePoint(local, rotationDeg);
  return {
    x: rotated.x + x,
    y: rotated.y + y,
  };
}

export function transformPolygon(
  poly: Vec2[],
  x: number,
  y: number,
  rotationDeg: number,
  flipped: boolean,
): Vec2[] {
  const base = flipped ? mirrorPolygonX(poly) : poly;
  return base.map((p) => {
    const r = rotatePoint(p, rotationDeg);
    return { x: r.x + x, y: r.y + y };
  });
}

export function getCardWorldRect(card: {
  x: number;
  y: number;
  rotationDeg: number;
}): Vec2[] {
  // Card rectangle is symmetric under X-mirror, so flipped doesn't change outer boundary
  return transformPolygon(CARD_LOCAL_RECT, card.x, card.y, card.rotationDeg, false);
}

export function getShapeWorldPoly(
  shape: CardShapeDef,
  card: { x: number; y: number; rotationDeg: number; flipped: boolean },
): Vec2[] {
  return transformPolygon(shape.poly, card.x, card.y, card.rotationDeg, card.flipped);
}

export function getShapeWorldDots(
  shape: CardShapeDef,
  card: { x: number; y: number; rotationDeg: number; flipped: boolean },
): Vec2[] {
  return shape.dots.map((dot) =>
    transformPoint(dot, card.x, card.y, card.rotationDeg, card.flipped),
  );
}

function cross2(a: Vec2, b: Vec2, c: Vec2): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function intersectSegmentWithLine(s: Vec2, e: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx1 = e.x - s.x;
  const dy1 = e.y - s.y;
  const dx2 = b.x - a.x;
  const dy2 = b.y - a.y;
  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < 1e-9) {
    return e;
  }
  const t = ((a.x - s.x) * dy2 - (a.y - s.y) * dx2) / denom;
  return {
    x: s.x + t * dx1,
    y: s.y + t * dy1,
  };
}

/**
 * Exact Sutherland-Hodgman clipping of convex polygon `subject` against convex polygon `clip`.
 * Both inputs are normalized to positive signed area in y-down coordinates.
 */
export function clipPolygon(subject: Vec2[], clip: Vec2[]): Vec2[] {
  let output = ensureCanonicalWinding(subject);
  const clipper = ensureCanonicalWinding(clip);
  if (output.length < 3 || clipper.length < 3) return [];

  for (let i = 0; i < clipper.length; i++) {
    const a = clipper[i];
    const b = clipper[(i + 1) % clipper.length];
    const input = output;
    output = [];
    if (input.length === 0) break;

    let s = input[input.length - 1];
    let sInside = cross2(a, b, s) >= -1e-7;

    for (let j = 0; j < input.length; j++) {
      const e = input[j];
      const eInside = cross2(a, b, e) >= -1e-7;

      if (eInside) {
        if (!sInside) {
          output.push(intersectSegmentWithLine(s, e, a, b));
        }
        output.push(e);
      } else if (sInside) {
        output.push(intersectSegmentWithLine(s, e, a, b));
      }

      s = e;
      sInside = eInside;
    }
  }

  return output;
}

export function polygonIntersectionArea(a: Vec2[], b: Vec2[]): number {
  // Fast AABB rejection
  let aMinX = Infinity;
  let aMaxX = -Infinity;
  let aMinY = Infinity;
  let aMaxY = -Infinity;
  for (const p of a) {
    if (p.x < aMinX) aMinX = p.x;
    if (p.x > aMaxX) aMaxX = p.x;
    if (p.y < aMinY) aMinY = p.y;
    if (p.y > aMaxY) aMaxY = p.y;
  }

  let bMinX = Infinity;
  let bMaxX = -Infinity;
  let bMinY = Infinity;
  let bMaxY = -Infinity;
  for (const p of b) {
    if (p.x < bMinX) bMinX = p.x;
    if (p.x > bMaxX) bMaxX = p.x;
    if (p.y < bMinY) bMinY = p.y;
    if (p.y > bMaxY) bMaxY = p.y;
  }

  if (aMaxX <= bMinX - 0.1 || bMaxX <= aMinX - 0.1 || aMaxY <= bMinY - 0.1 || bMaxY <= aMinY - 0.1) {
    return 0;
  }

  const intersection = clipPolygon(a, b);
  if (intersection.length < 3) return 0;
  return polygonArea(intersection);
}

export interface Aabb {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function getPolygonAabb(poly: Vec2[]): Aabb {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

export function aabbIntersects(a: Aabb, b: Aabb, padding = 0): boolean {
  return !(
    a.maxX < b.minX - padding ||
    b.maxX < a.minX - padding ||
    a.maxY < b.minY - padding ||
    b.maxY < a.minY - padding
  );
}

export function pointInAabb(pt: Vec2, box: Aabb, padding = 0): boolean {
  return (
    pt.x >= box.minX - padding &&
    pt.x <= box.maxX + padding &&
    pt.y >= box.minY - padding &&
    pt.y <= box.maxY + padding
  );
}

/**
 * Checks whether `pt` is inside convex polygon `poly` (canonical positive winding).
 * `epsilon > 0` expands boundary tolerance; `epsilon < 0` requires strict interior margin.
 */
export function pointInConvexPolygon(
  pt: Vec2,
  poly: Vec2[],
  epsilon = 0,
  alreadyCanonical = false,
): boolean {
  const canonical = alreadyCanonical ? poly : ensureCanonicalWinding(poly);
  const n = canonical.length;
  for (let i = 0; i < n; i++) {
    const a = canonical[i];
    const b = canonical[(i + 1) % n];
    const edgeLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (edgeLen < 1e-9) continue;
    // Signed perpendicular distance inside positive-winding polygon
    const signedDist = cross2(a, b, pt) / edgeLen;
    if (signedDist < -epsilon) {
      return false;
    }
  }
  return true;
}

export function vectorAngleDeg(v: Vec2): number {
  return Math.atan2(v.y, v.x) * RAD_TO_DEG;
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function polygonCentroid(poly: Vec2[]): Vec2 {
  if (poly.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of poly) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / poly.length, y: sy / poly.length };
}

export function getBoardBounds(cards: BoardCard[]): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  if (cards.length === 0) {
    return {
      minX: -CARD_HALF_W,
      maxX: CARD_HALF_W,
      minY: -CARD_HALF_H,
      maxY: CARD_HALF_H,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const card of cards) {
    const rect = getCardWorldRect(card);
    for (const p of rect) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }

  return { minX, maxX, minY, maxY };
}
