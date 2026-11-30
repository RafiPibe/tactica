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
    label: 'Blue',
    hex: '#2BA8FF',
    glow: 'rgba(43, 168, 255, 0.55)',
    softBg: 'rgba(43, 168, 255, 0.14)',
    border: 'rgba(43, 168, 255, 0.45)',
    text: '#7CC8FF',
  },
  green: {
    id: 'green',
    label: 'Green',
    hex: '#2FD3A0',
    glow: 'rgba(47, 211, 160, 0.55)',
    softBg: 'rgba(47, 211, 160, 0.14)',
    border: 'rgba(47, 211, 160, 0.45)',
    text: '#7FE8C6',
  },
  orange: {
    id: 'orange',
    label: 'Orange',
    hex: '#FF8A1F',
    glow: 'rgba(255, 138, 31, 0.55)',
    softBg: 'rgba(255, 138, 31, 0.14)',
    border: 'rgba(255, 138, 31, 0.45)',
    text: '#FFC285',
  },
  pink: {
    id: 'pink',
    label: 'Pink',
    hex: '#FF5FA2',
    glow: 'rgba(255, 95, 162, 0.55)',
    softBg: 'rgba(255, 95, 162, 0.14)',
    border: 'rgba(255, 95, 162, 0.45)',
    text: '#FF9CC6',
  },
  purple: {
    id: 'purple',
    label: 'Purple',
    hex: '#A070FF',
    glow: 'rgba(160, 112, 255, 0.55)',
    softBg: 'rgba(160, 112, 255, 0.14)',
    border: 'rgba(160, 112, 255, 0.45)',
    text: '#C9AEFF',
  },
  red: {
    id: 'red',
    label: 'Red',
    hex: '#F0452F',
    glow: 'rgba(240, 69, 47, 0.55)',
    softBg: 'rgba(240, 69, 47, 0.14)',
    border: 'rgba(240, 69, 47, 0.45)',
    text: '#FF8E80',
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

/** Official Tacta variants (rulebook names: Basic, Limited Space, Sabotage, Team Play). */
export type GameMode = 'classic' | 'limited' | 'sabotage' | 'teams';

export interface RoomSettings {
  mode: GameMode;
  maxPlayers: number;
  tableMode: 'unlimited' | 'bounded';
  /** Quick Round: 'twoSuits' removes one suit, 'quick' plays a single suit. */
  deckMode: 'standard' | 'twoSuits' | 'quick';
  showHintsByDefault: boolean;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  mode: 'classic',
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
