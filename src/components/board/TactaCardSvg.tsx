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
  const strokeHex = isInvalidGhost ? '#ff3b30' : palette.hex;
  const SUN = '#f7c41b';
  const isStarter = color === 'starter';

  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotationDeg})`}>
      {/* Drop shadow for layered physical card depth */}
      {showShadow && !isGhost && (
        <rect
          x={-CARD_HALF_W + 7}
          y={-CARD_HALF_H + 7}
          width={CARD_W}
          height={CARD_H}
          rx={2}
          fill="#162c9a"
        />
      )}

      {/* Last played outer glow */}
      {isLastPlayed && !isGhost && (
        <rect
          x={-CARD_HALF_W - 4}
          y={-CARD_HALF_H - 4}
          width={CARD_W + 8}
          height={CARD_H + 8}
          rx={4}
          fill="none"
          stroke={SUN}
          strokeWidth={4}
          className="animate-tacta-pulse"
        />
      )}

      {/* Card body */}
      <rect
        x={-CARD_HALF_W}
        y={-CARD_HALF_H}
        width={CARD_W}
        height={CARD_H}
        rx={2}
        fill={
          isGhost
            ? isInvalidGhost
              ? 'rgba(255, 59, 48, 0.25)'
              : 'rgba(255, 255, 255, 0.3)'
            : isStarter
              ? '#000000'
              : '#ffffff'
        }
        stroke={isGhost ? (isInvalidGhost ? strokeHex : '#ffffff') : 'none'}
        strokeWidth={isGhost ? 3 : 0}
        strokeDasharray={isGhost ? '8 5' : undefined}
      />


      {/* Shapes & dots (mirrored horizontally when flipped === true) */}
      <g transform={flipped ? 'scale(-1, 1)' : undefined}>
        {cardDef.shapes.map((shape) => {
          const hasDots = shape.dots.length > 0;
          const isTargetLegal = legalTargetShapeIds?.has(shape.id) ?? false;
          const isHovered = hoveredTargetShapeId === shape.id;
          const isLocked = lockedTargetShapeId === shape.id;

          let fill = hasDots ? palette.hex : palette.border;
          let shapeStroke = 'none';
          let shapeStrokeWidth = 0;

          if (isStarter) {
            fill = hasDots ? '#ffffff' : 'rgba(255, 255, 255, 0.35)';
          }

          if (isGhost) {
            fill = isInvalidGhost ? 'rgba(255, 59, 48, 0.5)' : palette.hex;
          }

          if (isLocked || isHovered) {
            shapeStroke = SUN;
            shapeStrokeWidth = 4;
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
                opacity={isGhost ? 0.8 : 1}
              />

              {/* Legal target hint pulse ring */}
              {isTargetLegal && (showHints || isHovered || isLocked) && (
                <polygon
                  points={polyPoints(shape)}
                  fill="none"
                  stroke={isHovered || isLocked ? SUN : isStarter ? '#ffffff' : '#000000'}
                  strokeWidth={isHovered || isLocked ? 4 : 2}
                  strokeDasharray={isHovered || isLocked ? undefined : '5 4'}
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
                        stroke={SUN}
                        strokeWidth={2.4}
                      />
                    )}
                    <circle
                      cx={dot.x}
                      cy={dot.y}
                      r={4.6}
                      fill="#000000"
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
              fill="#000000"
              stroke="#ffffff"
              strokeWidth={2.5}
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
                fill="none"
                stroke="#000000"
                strokeWidth={2}
                strokeOpacity={isGhost ? 0.5 : 0.85}
              />
            )}
            {cardDef.suit === 'square' && (
              <rect
                x={-15.5}
                y={-15.5}
                width={31}
                height={31}
                rx={4}
                fill="none"
                stroke="#000000"
                strokeWidth={2}
                strokeOpacity={isGhost ? 0.5 : 0.85}
              />
            )}
            {cardDef.suit === 'triangle' && (
              <polygon
                points="0,-19 18,13 -18,13"
                fill="none"
                stroke="#000000"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeOpacity={isGhost ? 0.5 : 0.85}
              />
            )}
            <text
              x={0}
              y={cardDef.suit === 'triangle' ? 4.5 : 1}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#000000"
              fillOpacity={isGhost ? 0.5 : 1}
              fontSize={14}
              fontWeight={800}
              fontFamily="Syne, sans-serif"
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
