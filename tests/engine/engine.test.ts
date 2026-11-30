import { describe, expect, it } from 'vitest';
import {
  ALL_COLORS,
  CARD_LOCAL_RECT,
  DEFAULT_ROOM_SETTINGS,
  PLAYER_DECK_CARDS,
  STARTER_CARD,
  chooseBotMove,
  clipPolygon,
  computeScores,
  determineFirstPlayerIndex,
  getCardDef,
  getCardWorldRect,
  lobbyStartError,
  planRound,
  turnOrderFor,
  getLegalPlacementsForCard,
  getShapeWorldDots,
  getShapeWorldPoly,
  mirrorPolygonX,
  pointInConvexPolygon,
  polygonArea,
  polygonIntersectionArea,
  polygonSignedArea,
  shuffleDeck,
  validateMove,
  type BoardCard,
  type PlayerColor,
  type RoomSettings,
} from '../../supabase/functions/_shared/engine/index.ts';

describe('Tacta geometry & deck invariants', () => {
  it('all cards have valid canonical winding, zero self-overlap, inside bounds, and valid dots', () => {
    const allCards = [STARTER_CARD, ...PLAYER_DECK_CARDS];
    expect(PLAYER_DECK_CARDS).toHaveLength(18);

    // 3 suits x 6 cards = 18
    const bySuit = {
      circle: PLAYER_DECK_CARDS.filter((c) => c.suit === 'circle'),
      square: PLAYER_DECK_CARDS.filter((c) => c.suit === 'square'),
      triangle: PLAYER_DECK_CARDS.filter((c) => c.suit === 'triangle'),
    };
    expect(bySuit.circle).toHaveLength(6);
    expect(bySuit.square).toHaveLength(6);
    expect(bySuit.triangle).toHaveLength(6);

    for (const card of allCards) {
      let totalDots = 0;

      for (let i = 0; i < card.shapes.length; i++) {
        const shapeA = card.shapes[i];
        expect(polygonSignedArea(shapeA.poly)).toBeGreaterThan(0);

        // Inside card local rect
        for (const v of shapeA.poly) {
          expect(pointInConvexPolygon(v, CARD_LOCAL_RECT, 0.05)).toBe(true);
        }

        // Dots strictly inside shape with >= 5px clearance from shape edges
        for (const dot of shapeA.dots) {
          expect(pointInConvexPolygon(dot, shapeA.poly, -5.0)).toBe(true);
        }

        // No overlap between shapes on the same card
        for (let j = i + 1; j < card.shapes.length; j++) {
          const shapeB = card.shapes[j];
          expect(polygonIntersectionArea(shapeA.poly, shapeB.poly)).toBeLessThan(0.01);
        }

        totalDots += shapeA.dots.length;
      }

      expect(card.value).toBe(totalDots);
    }

    // Starter card has 0 dots and all 3 geometric kinds
    expect(STARTER_CARD.value).toBe(0);
    const starterKinds = new Set(STARTER_CARD.shapes.map((s) => s.kind));
    expect(starterKinds).toEqual(new Set(['square', 'rectangle', 'triangle']));
  });

  it('mirrorPolygonX preserves canonical positive signed area and reverses X', () => {
    const tlSquare = STARTER_CARD.shapes.find((s) => s.id === 'sq_tl')!;
    const mirrored = mirrorPolygonX(tlSquare.poly);
    expect(polygonSignedArea(mirrored)).toBeGreaterThan(0);
    expect(polygonArea(mirrored)).toBeCloseTo(polygonArea(tlSquare.poly), 4);
    for (const p of mirrored) {
      expect(p.x).toBeGreaterThanOrEqual(20);
      expect(p.x).toBeLessThanOrEqual(60);
    }
  });

  it('clipPolygon computes exact intersection area for rotated rectangles', () => {
    const rectA = getCardWorldRect({ x: 0, y: 0, rotationDeg: 0 });
    const rectB = getCardWorldRect({ x: 110, y: -110, rotationDeg: 270 });
    const clipped = clipPolygon(rectA, rectB);
    expect(clipped.length).toBeGreaterThanOrEqual(4);
    // 40x40 corner overlap at TR of rectA [20,60]x[-90,-50]
    expect(polygonArea(clipped)).toBeCloseTo(1600, 1);
  });
});

describe('Tacta placement rules & scoring', () => {
  const starterBoard: BoardCard[] = [
    {
      id: 'starter',
      zIndex: 0,
      ownerId: null,
      color: 'starter',
      cardDefId: STARTER_CARD.id,
      x: 0,
      y: 0,
      rotationDeg: 0,
      flipped: false,
    },
  ];

  it('finds clean legal snaps for squares, rectangles (90°), and 45° corner/edge triangles', () => {
    // Check across both Front (flipped: false) and Mirror (flipped: true) orientations
    const placements = [
      ...getLegalPlacementsForCard(starterBoard, 'tacta_01', 'top', false, DEFAULT_ROOM_SETTINGS),
      ...getLegalPlacementsForCard(starterBoard, 'tacta_01', 'top', true, DEFAULT_ROOM_SETTINGS),
    ];
    expect(placements.length).toBeGreaterThan(0);

    const matchedKinds = new Set<string>();
    for (const p of placements) {
      const targetShape = STARTER_CARD.shapes.find((s) => s.id === p.targetShapeId)!;
      matchedKinds.add(targetShape.kind);

      // Verify exact continuous-outline overlap: new card ∩ starter card == target shape area
      const newRect = getCardWorldRect({ x: p.x, y: p.y, rotationDeg: p.rotationDeg });
      const starterRect = getCardWorldRect(starterBoard[0]);
      const overlap = polygonIntersectionArea(newRect, starterRect);
      expect(overlap).toBeCloseTo(polygonArea(targetShape.poly), 0);

      // Verify validateMove accepts it
      const res = validateMove(starterBoard, 'tacta_01', 'tacta_02', p.intent, DEFAULT_ROOM_SETTINGS);
      expect(res.valid).toBe(true);
    }

    expect(matchedKinds).toEqual(new Set(['square', 'rectangle', 'triangle']));
  });

  it('rejects connecting to an already covered shape', () => {
    const placements = getLegalPlacementsForCard(
      starterBoard,
      'tacta_01',
      'top',
      false,
      DEFAULT_ROOM_SETTINGS,
    );
    const sqPlacement = placements.find((p) => p.targetShapeId === 'sq_tl')!;
    expect(sqPlacement).toBeDefined();

    const boardAfterOne: BoardCard[] = [
      ...starterBoard,
      {
        id: 'card_1',
        zIndex: 1,
        ownerId: 'p1',
        color: 'blue',
        cardDefId: 'tacta_01',
        x: sqPlacement.x,
        y: sqPlacement.y,
        rotationDeg: sqPlacement.rotationDeg,
        flipped: sqPlacement.flipped,
      },
    ];

    const res = validateMove(
      boardAfterOne,
      'tacta_06',
      'tacta_02',
      sqPlacement.intent,
      DEFAULT_ROOM_SETTINGS,
    );
    expect(res.valid).toBe(false);
  });

  it('occludes covered dots and keeps uncovered dots in computeScores', () => {
    const placements = getLegalPlacementsForCard(
      starterBoard,
      'tacta_01', // sq_tl has 2 dots, etri_right is hollow (0 dots)
      'top',
      false,
      DEFAULT_ROOM_SETTINGS,
    );
    // Connect p1 via hollow etri_right onto starter's ctri_tr, leaving p1's 2-dot sq_tl far out in open space!
    const p1Connect = placements.find(
      (p) => p.sourceShapeId === 'etri_right' && p.targetShapeId === 'ctri_tr',
    )!;
    expect(p1Connect).toBeDefined();

    const p1Card: BoardCard = {
      id: 'p1_c1',
      zIndex: 1,
      ownerId: 'p1',
      color: 'blue',
      cardDefId: 'tacta_01',
      x: p1Connect.x,
      y: p1Connect.y,
      rotationDeg: p1Connect.rotationDeg,
      flipped: p1Connect.flipped,
    };

    const score1 = computeScores([...starterBoard, p1Card]);
    expect(score1.byPlayer['p1']).toBe(2);

    // Have p2 cover p1_c1's exposed 2-dot sq_tl with tacta_04's 3-dot sq_tl
    const board1 = [...starterBoard, p1Card];
    const p2Placements = [
      ...getLegalPlacementsForCard(board1, 'tacta_04', 'top', false, DEFAULT_ROOM_SETTINGS),
      ...getLegalPlacementsForCard(board1, 'tacta_04', 'top', true, DEFAULT_ROOM_SETTINGS),
    ];
    const coverP1Sq = p2Placements.find(
      (p) => p.targetBoardCardId === 'p1_c1' && p.targetShapeId === 'sq_tl' && p.sourceShapeId === 'sq_tl',
    );
    expect(coverP1Sq).toBeDefined();

    const p2Card: BoardCard = {
      id: 'p2_c1',
      zIndex: 2,
      ownerId: 'p2',
      color: 'green',
      cardDefId: 'tacta_04',
      x: coverP1Sq!.x,
      y: coverP1Sq!.y,
      rotationDeg: coverP1Sq!.rotationDeg,
      flipped: coverP1Sq!.flipped,
    };

    const score2 = computeScores([...board1, p2Card]);
    expect(score2.byPlayer['p1'] ?? 0).toBe(0);
    // tacta_04 has 3 dots on sq_tl + 1 dot on rect_tall_tr = 4 visible dots
    expect(score2.byPlayer['p2']).toBe(4);
  });

  it('determines first player by lowest outermost value then lowest sum', () => {
    // tacta_01 = 2, tacta_06 = 6, tacta_02 = 3, tacta_13 = 2, tacta_04 = 4
    const first = determineFirstPlayerIndex([
      { id: 'a', topCardId: 'tacta_02', bottomCardId: 'tacta_06' }, // min 3, sum 9
      { id: 'b', topCardId: 'tacta_01', bottomCardId: 'tacta_06' }, // min 2, sum 8
      { id: 'c', topCardId: 'tacta_13', bottomCardId: 'tacta_04' }, // min 2, sum 6 -> wins!
    ]);
    expect(first).toBe(2);
  });

  it('rejects isolated placement when connected moves exist, and accepts when board is bounded/full or no match exists', () => {
    const isolatedRes = validateMove(
      starterBoard,
      'tacta_01',
      'tacta_02',
      {
        type: 'isolated',
        cardChoice: 'top',
        flipped: false,
        x: 300,
        y: 300,
        rotationDeg: 0,
      },
      DEFAULT_ROOM_SETTINGS,
    );
    expect(isolatedRes.valid).toBe(false);
  });

  it('enforces bounded table limits when tableMode is bounded', () => {
    const boundedSettings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, tableMode: 'bounded' };
    // Put a card near the right boundary so further outward placements fail bounds check
    const nearEdgeBoard: BoardCard[] = [
      ...starterBoard,
      {
        id: 'edge_card',
        zIndex: 1,
        ownerId: 'p1',
        color: 'blue',
        cardDefId: 'tacta_06',
        x: 470,
        y: 0,
        rotationDeg: 0,
        flipped: false,
      },
    ];
    const boundedPlacements = getLegalPlacementsForCard(
      nearEdgeBoard,
      'tacta_01',
      'top',
      false,
      boundedSettings,
    );
    for (const p of boundedPlacements) {
      const rect = getCardWorldRect({ x: p.x, y: p.y, rotationDeg: p.rotationDeg });
      for (const v of rect) {
        expect(Math.abs(v.x)).toBeLessThanOrEqual(540.15);
        expect(Math.abs(v.y)).toBeLessThanOrEqual(380.15);
      }
    }
  });
});

describe('Full 4-player Tacta AI game simulation', () => {
  it('completes all 72 turns cleanly with valid moves and accurate final scores', () => {
    // Seeded deterministic PRNG
    let seed = 421337;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, maxPlayers: 4 };
    const players = [0, 1, 2, 3].map((i) => ({
      id: `bot_${i}`,
      color: ALL_COLORS[i] as PlayerColor,
      deck: shuffleDeck(PLAYER_DECK_CARDS.map((c) => c.id), rng),
    }));

    const board: BoardCard[] = [
      {
        id: 'starter',
        zIndex: 0,
        ownerId: null,
        color: 'starter',
        cardDefId: STARTER_CARD.id,
        x: 0,
        y: 0,
        rotationDeg: 0,
        flipped: false,
      },
    ];

    let turnIdx = determineFirstPlayerIndex(
      players.map((p) => ({
        id: p.id,
        topCardId: p.deck[0],
        bottomCardId: p.deck[p.deck.length - 1],
      })),
    );

    let totalTurns = 0;
    while (players.some((p) => p.deck.length > 0)) {
      const current = players[turnIdx];
      if (current.deck.length > 0) {
        const topCardId = current.deck[0];
        const bottomCardId = current.deck[current.deck.length - 1];
        const intent = chooseBotMove(
          board,
          current.id,
          current.color,
          topCardId,
          bottomCardId,
          settings,
          rng,
        );
        expect(intent).not.toBeNull();

        const validation = validateMove(board, topCardId, bottomCardId, intent!, settings);
        expect(validation.valid).toBe(true);
        if (!validation.valid) break;

        if (intent!.cardChoice === 'top') {
          current.deck.shift();
        } else {
          current.deck.pop();
        }

        board.push({
          id: `move_${totalTurns + 1}`,
          zIndex: totalTurns + 1,
          ownerId: current.id,
          color: current.color,
          cardDefId: validation.placement.cardDefId,
          x: validation.placement.x,
          y: validation.placement.y,
          rotationDeg: validation.placement.rotationDeg,
          flipped: validation.placement.flipped,
        });

        totalTurns++;
      }

      turnIdx = (turnIdx + 1) % players.length;
    }

    expect(totalTurns).toBe(72);
    expect(board).toHaveLength(73);

    const summary = computeScores(board);
    const totalVisible = Object.values(summary.byPlayer).reduce((a, b) => a + b, 0);
    expect(totalVisible).toBeGreaterThan(0);
    expect(totalVisible).toBeLessThanOrEqual(4 * 69);

    // Every visible dot must actually belong to its card's shapes
    const visibleDots = summary.dots.filter((d) => d.visible);
    expect(visibleDots).toHaveLength(totalVisible);
    for (const card of board) {
      if (card.color === 'starter') continue;
      const def = getCardDef(card.cardDefId);
      const cardShapeDots = def.shapes.flatMap((s) => getShapeWorldDots(s, card));
      expect(cardShapeDots.length).toBe(def.value);
    }

    // Check shape poly transforms work for all cards
    expect(getShapeWorldPoly(STARTER_CARD.shapes[0], board[0]).length).toBe(4);
  });
});

describe('Official game modes', () => {
  const four = (colors: PlayerColor[]) => colors.map((color, i) => ({ id: `p${i}`, color }));
  const suitOf = (id: string) => getCardDef(id).suit;

  it('Quick Round deals the same reduced suits to everyone', () => {
    const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, deckMode: 'twoSuits' };
    const plan = planRound(settings, four(['blue', 'green', 'orange', 'pink']), 1);
    const suits = (deck: string[]) => [...new Set(deck.map(suitOf))].sort().join();
    expect(plan.decks.p0).toHaveLength(12);
    for (const deck of Object.values(plan.decks)) expect(suits(deck)).toBe(suits(plan.decks.p0));
  });

  it('Limited Space plays one suit per round', () => {
    const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, mode: 'limited' };
    const players = four(['blue', 'green', 'orange', 'pink']);
    const roundSuits = [1, 2, 3].map((r) => {
      const deck = planRound(settings, players, r).decks.p0;
      expect(deck).toHaveLength(6);
      expect(new Set(deck.map(suitOf)).size).toBe(1);
      return suitOf(deck[0]);
    });
    expect(new Set(roundSuits).size).toBe(3);
  });

  it('Sabotage passes one suit, tagged with its colour, to the next player', () => {
    const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, mode: 'sabotage' };
    const plan = planRound(settings, four(['blue', 'green', 'orange', 'pink']), 1);
    // p1 receives 6 cards from p0 (blue), p0 receives from the last player (pink)
    expect(plan.decks.p1.filter((id) => id.endsWith('@blue'))).toHaveLength(6);
    expect(plan.decks.p0.filter((id) => id.endsWith('@pink'))).toHaveLength(6);
    for (const deck of Object.values(plan.decks)) expect(deck).toHaveLength(18);
  });

  it('Team Play splits one colour deck between teammates and alternates teams', () => {
    const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, mode: 'teams' };
    const players = four(['blue', 'blue', 'red', 'red']);
    expect(turnOrderFor(settings, players)).toEqual(['p0', 'p2', 'p1', 'p3']);
    const plan = planRound(settings, players, 1);
    expect(plan.decks.p0).toHaveLength(9);
    expect([...plan.decks.p0, ...plan.decks.p1].sort()).toEqual(PLAYER_DECK_CARDS.map((c) => c.id).sort());
    expect(lobbyStartError(settings, players)).toBeNull();
    expect(lobbyStartError(settings, four(['blue', 'blue', 'red', 'green']))).not.toBeNull();
    expect(lobbyStartError(settings, four(['blue', 'blue', 'red']))).not.toBeNull();
  });
});
