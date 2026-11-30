export type PlayerColor = 'blue' | 'green' | 'orange' | 'pink' | 'purple' | 'red';

export const ALL_COLORS: PlayerColor[] = ['blue', 'green', 'orange', 'pink', 'purple', 'red'];

export interface ColorPaletteEntry {
  id: PlayerColor;
  label: string;
  hex: string;
  glow: string;
  softBg: string;
  border: string;
  text: string;
}

export const COLOR_PALETTE: Record<PlayerColor | 'starter', ColorPaletteEntry | {
  id: 'starter';
  label: string;
  hex: string;
  glow: string;
  softBg: string;
  border: string;
  text: string;
}> = {
  blue: {
    id: 'blue',
    label: 'Cyber Blue',
    hex: '#00d4ff',
    glow: 'rgba(0, 212, 255, 0.55)',
    softBg: 'rgba(0, 212, 255, 0.14)',
    border: 'rgba(0, 212, 255, 0.45)',
    text: '#7ce9ff',
  },
  green: {
    id: 'green',
    label: 'Volt Green',
    hex: '#22ff88',
    glow: 'rgba(34, 255, 136, 0.5)',
    softBg: 'rgba(34, 255, 136, 0.14)',
    border: 'rgba(34, 255, 136, 0.45)',
    text: '#88ffbe',
  },
  orange: {
    id: 'orange',
    label: 'Solar Orange',
    hex: '#ff8a1f',
    glow: 'rgba(255, 138, 31, 0.52)',
    softBg: 'rgba(255, 138, 31, 0.14)',
    border: 'rgba(255, 138, 31, 0.45)',
    text: '#ffc285',
  },
  pink: {
    id: 'pink',
    label: 'Neon Pink',
    hex: '#ff3fa4',
    glow: 'rgba(255, 63, 164, 0.55)',
    softBg: 'rgba(255, 63, 164, 0.14)',
    border: 'rgba(255, 63, 164, 0.45)',
    text: '#ff94cb',
  },
  purple: {
    id: 'purple',
    label: 'Ultra Violet',
    hex: '#b366ff',
    glow: 'rgba(179, 102, 255, 0.55)',
    softBg: 'rgba(179, 102, 255, 0.14)',
    border: 'rgba(179, 102, 255, 0.45)',
    text: '#d8b3ff',
  },
  red: {
    id: 'red',
    label: 'Laser Red',
    hex: '#ff3b4e',
    glow: 'rgba(255, 59, 78, 0.55)',
    softBg: 'rgba(255, 59, 78, 0.14)',
    border: 'rgba(255, 59, 78, 0.45)',
    text: '#ff96a0',
  },
  starter: {
    id: 'starter',
    label: 'Starter',
    hex: '#f8fafc',
    glow: 'rgba(248, 250, 252, 0.35)',
    softBg: 'rgba(248, 250, 252, 0.08)',
    border: 'rgba(248, 250, 252, 0.35)',
    text: '#f8fafc',
  },
};

export type CardSuit = 'circle' | 'square' | 'triangle' | 'starter';
export type ShapeKind = 'square' | 'rectangle' | 'triangle';
export type ShapePlacement = 'corner' | 'edge';

export interface Vec2 {
  x: number;
  y: number;
}

export interface CardShapeDef {
  id: string;
  kind: ShapeKind;
  placement: ShapePlacement;
  /** Local polygon vertices in canonical winding (positive signed area in y-down screen coords). */
  poly: Vec2[];
  /** Local coordinates of scoring dots inside this shape (empty = hollow shape). */
  dots: Vec2[];
}

export interface CardDef {
  id: string;
  name: string;
  suit: CardSuit;
  /** Total dots printed on this card. */
  value: number;
  shapes: CardShapeDef[];
}

export interface BoardCard {
  id: string;
  zIndex: number;
  ownerId: string | null;
  color: PlayerColor | 'starter';
  cardDefId: string;
  x: number;
  y: number;
  rotationDeg: number;
  flipped: boolean;
}

export interface RoomSettings {
  maxPlayers: number;
  tableMode: 'unlimited' | 'bounded';
  deckMode: 'standard' | 'quick';
  showHintsByDefault: boolean;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  maxPlayers: 4,
  tableMode: 'unlimited',
  deckMode: 'standard',
  showHintsByDefault: true,
};

export type MoveIntent =
  | {
      type: 'connect';
      cardChoice: 'top' | 'bottom';
      flipped: boolean;
      sourceShapeId: string;
      targetBoardCardId: string;
      targetShapeId: string;
      variantIndex: number;
    }
  | {
      type: 'isolated';
      cardChoice: 'top' | 'bottom';
      flipped: boolean;
      x: number;
      y: number;
      rotationDeg: number;
    };

export interface LegalPlacement {
  intent: Extract<MoveIntent, { type: 'connect' }>;
  x: number;
  y: number;
  rotationDeg: number;
  flipped: boolean;
  cardDefId: string;
  targetBoardCardId: string;
  targetShapeId: string;
  sourceShapeId: string;
}

export interface DotVisibility {
  boardCardId: string;
  shapeId: string;
  dotIndex: number;
  worldPt: Vec2;
  color: PlayerColor;
  ownerId: string;
  visible: boolean;
}

export interface ScoreSummary {
  byPlayer: Record<string, number>;
  byColor: Record<PlayerColor, number>;
  dots: DotVisibility[];
}

export interface MoveValidationSuccess {
  valid: true;
  placement: {
    x: number;
    y: number;
    rotationDeg: number;
    flipped: boolean;
    cardDefId: string;
  };
}

export interface MoveValidationFailure {
  valid: false;
  error: string;
}

export type MoveValidationResult = MoveValidationSuccess | MoveValidationFailure;
