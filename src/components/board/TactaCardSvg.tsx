import type { MouseEvent } from 'react';
import { getCardDef } from '@engine/cards.ts';
import { CARD_H, CARD_HALF_H, CARD_HALF_W, CARD_W } from '@engine/geometry.ts';
import { COLOR_PALETTE, type CardShapeDef, type PlayerColor } from '@engine/types.ts';

interface TactaCardSvgProps {
  cardDefId: string;
  color: PlayerColor | 'starter';
  x?: number;
  y?: number;
  rotationDeg?: number;
  flipped?: boolean;
  isGhost?: boolean;
  isInvalidGhost?: boolean;
  isLastPlayed?: boolean;
  showShadow?: boolean;
  /** Shapes on this card that are currently legal snap targets for the active player. */
  legalTargetShapeIds?: Set<string>;
  hoveredTargetShapeId?: string | null;
  lockedTargetShapeId?: string | null;
  onShapeHover?: (shapeId: string | null) => void;
  onShapeClick?: (shapeId: string, e: MouseEvent) => void;
  /** Visible dot indices to emphasize (e.g. during post-game board inspection). */
  visibleDotKeySet?: Set<string>;
  boardCardId?: string;
  highlightDotsMode?: boolean;
  showHints?: boolean;
}

function polyPoints(shape: CardShapeDef): string {
  return shape.poly.map((p) => `${p.x},${p.y}`).join(' ');
}

export function TactaCardSvg({
  cardDefId,
  color,
  x = 0,
  y = 0,
  rotationDeg = 0,
  flipped = false,
  isGhost = false,
  isInvalidGhost = false,
  isLastPlayed = false,
  showShadow = true,
  legalTargetShapeIds,
  hoveredTargetShapeId = null,
  lockedTargetShapeId = null,
  onShapeHover,
  onShapeClick,
  visibleDotKeySet,
  boardCardId,
  highlightDotsMode = false,
  showHints = true,
}: TactaCardSvgProps) {
  const cardDef = getCardDef(cardDefId);
  const palette = COLOR_PALETTE[color];
  const strokeHex = isInvalidGhost ? '#ef4444' : palette.hex;
  const isStarter = color === 'starter';

  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotationDeg})`}>
      {/* Drop shadow for layered physical card depth */}
      {showShadow && !isGhost && (
        <rect
          x={-CARD_HALF_W + 2}
          y={-CARD_HALF_H + 4}
          width={CARD_W}
          height={CARD_H}
          rx={9}
          fill="rgba(0, 0, 0, 0.58)"
        />
      )}

      {/* Last played outer glow */}
      {isLastPlayed && !isGhost && (
        <rect
          x={-CARD_HALF_W - 4}
          y={-CARD_HALF_H - 4}
          width={CARD_W + 8}
          height={CARD_H + 8}
          rx={12}
          fill="none"
          stroke={strokeHex}
          strokeWidth={2}
          strokeOpacity={0.75}
          className="animate-tacta-pulse"
        />
      )}

      {/* Card body */}
      <rect
        x={-CARD_HALF_W}
        y={-CARD_HALF_H}
        width={CARD_W}
        height={CARD_H}
        rx={9}
        fill={
          isGhost
            ? isInvalidGhost
              ? 'rgba(239, 68, 68, 0.12)'
              : 'rgba(13, 16, 24, 0.78)'
            : '#101219'
        }
        stroke={
          isGhost
            ? strokeHex
            : isStarter
              ? '#e2e8f0'
              : 'rgba(255, 255, 255, 0.85)'
        }
        strokeWidth={isGhost ? 2.4 : 1.75}
        strokeDasharray={isGhost ? '7 4' : undefined}
      />

      {/* Subtle inner pinstripe border */}
      {!isGhost && (
        <rect
          x={-CARD_HALF_W + 4}
          y={-CARD_HALF_H + 4}
          width={CARD_W - 8}
          height={CARD_H - 8}
          rx={6}
          fill="none"
          stroke={isStarter ? 'rgba(255,255,255,0.12)' : strokeHex}
          strokeOpacity={isStarter ? 1 : 0.25}
          strokeWidth={1}
        />
      )}

      {/* Shapes & dots (mirrored horizontally when flipped === true) */}
      <g transform={flipped ? 'scale(-1, 1)' : undefined}>
        {cardDef.shapes.map((shape) => {
          const hasDots = shape.dots.length > 0;
          const isTargetLegal = legalTargetShapeIds?.has(shape.id) ?? false;
          const isHovered = hoveredTargetShapeId === shape.id;
          const isLocked = lockedTargetShapeId === shape.id;

          let fill = hasDots ? palette.softBg : 'rgba(9, 10, 15, 0.65)';
          let shapeStroke = strokeHex;
          let shapeStrokeWidth = 2.1;

          if (isStarter) {
            fill = 'rgba(255, 255, 255, 0.05)';
            shapeStroke = '#f8fafc';
          }

          if (isGhost) {
            fill = hasDots ? palette.softBg : 'rgba(0,0,0,0.25)';
            shapeStrokeWidth = 2.2;
          }

          if (isLocked || isHovered) {
            fill = 'rgba(255, 255, 255, 0.16)';
            shapeStrokeWidth = 3.2;
          }

          return (
            <g
              key={shape.id}
              className={isTargetLegal ? 'cursor-pointer' : undefined}
              onPointerEnter={
                isTargetLegal && onShapeHover ? () => onShapeHover(shape.id) : undefined
              }
              onPointerLeave={
                isTargetLegal && onShapeHover ? () => onShapeHover(null) : undefined
              }
              onClick={
                isTargetLegal && onShapeClick
                  ? (e) => {
                      e.stopPropagation();
                      onShapeClick(shape.id, e);
                    }
                  : undefined
              }
            >
              <polygon
                points={polyPoints(shape)}
                fill={fill}
                stroke={shapeStroke}
                strokeWidth={shapeStrokeWidth}
                strokeLinejoin="round"
                opacity={isGhost ? 0.92 : 1}
              />

              {/* Legal target hint pulse ring */}
              {isTargetLegal && (showHints || isHovered || isLocked) && (
                <polygon
                  points={polyPoints(shape)}
                  fill={isHovered || isLocked ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.06)'}
                  stroke="#ffffff"
                  strokeWidth={isHovered || isLocked ? 2.8 : 1.75}
                  strokeDasharray={isHovered || isLocked ? undefined : '5 3'}
                  strokeLinejoin="round"
                  className={!isHovered && !isLocked ? 'animate-tacta-pulse' : undefined}
                />
              )}

              {/* Dots inside shape */}
              {shape.dots.map((dot, idx) => {
                const key = boardCardId ? `${boardCardId}:${shape.id}:${idx}` : '';
                const isHighlightedVisible =
                  highlightDotsMode && visibleDotKeySet ? visibleDotKeySet.has(key) : false;
                const dimmedByInspect =
                  highlightDotsMode && visibleDotKeySet && !isHighlightedVisible;

                return (
                  <g key={idx} opacity={dimmedByInspect ? 0.25 : 1}>
                    {isHighlightedVisible && (
                      <circle
                        cx={dot.x}
                        cy={dot.y}
                        r={8.5}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={1.6}
                        strokeOpacity={0.85}
                      />
                    )}
                    <circle
                      cx={dot.x}
                      cy={dot.y}
                      r={4.5}
                      fill={strokeHex}
                      stroke="#090a0f"
                      strokeWidth={1.1}
                    />
                    <circle
                      cx={dot.x - 1}
                      cy={dot.y - 1}
                      r={1.4}
                      fill="#ffffff"
                      fillOpacity={0.65}
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>

      {/* Center suit & numeric value badge (kept upright regardless of flip) */}
      <g pointerEvents="none">
        {isStarter ? (
          <>
            <circle
              cx={0}
              cy={0}
              r={21}
              fill="#090a0f"
              stroke="#f8fafc"
              strokeWidth={1.8}
            />
            <path
              d="M -8 -8 L 8 8 M 8 -8 L -8 8"
              stroke="#f8fafc"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            {cardDef.suit === 'circle' && (
              <circle
                cx={0}
                cy={0}
                r={17}
                fill="#0b0d14"
                stroke={strokeHex}
                strokeWidth={1.7}
                strokeOpacity={0.85}
              />
            )}
            {cardDef.suit === 'square' && (
              <rect
                x={-15.5}
                y={-15.5}
                width={31}
                height={31}
                rx={4}
                fill="#0b0d14"
                stroke={strokeHex}
                strokeWidth={1.7}
                strokeOpacity={0.85}
              />
            )}
            {cardDef.suit === 'triangle' && (
              <polygon
                points="0,-19 18,13 -18,13"
                fill="#0b0d14"
                stroke={strokeHex}
                strokeWidth={1.7}
                strokeLinejoin="round"
                strokeOpacity={0.85}
              />
            )}
            <text
              x={0}
              y={cardDef.suit === 'triangle' ? 4.5 : 1}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#f8fafc"
              fontSize={14}
              fontWeight={800}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {cardDef.value}
            </text>
          </>
        )}
      </g>
    </g>
  );
}
