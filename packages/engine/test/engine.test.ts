import { describe, expect, it } from 'vitest';
import {
  addBotToLobby,
  confirmPlacement,
  createLobbyState,
  executeBotTurn,
  findFirstPlayableSelection,
  getConductorOptions,
  getValidSlotsForTile,
  isValidPlacement,
  joinLobby,
  keyOf,
  placeConductor,
  selectTile,
  setPreview,
  startGame,
  TILE_TEMPLATES
} from '../src/index.js';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Critter Metro Engine', () => {
  it('deals hands + public market and sizes turns so deck has ~20% extra tiles', () => {
    const state = createLobbyState();
    joinLobby(state, 'c1', 'Alice');
    joinLobby(state, 'c2', 'Bob');
    startGame(state, mulberry32(42));

    expect(state.phase).toBe('place');
    expect(state.players).toHaveLength(2);
    expect(state.players[0].hand).toHaveLength(3);
    expect(state.market).toHaveLength(3);
    expect(state.deck.length).toBeGreaterThanOrEqual(Math.floor(state.totalTurns * 1.15));
    expect(state.totalTurns % 2).toBe(0);
  });

  it('scores completed parks at 3 points per tile and spawns living park animation', () => {
    const state = createLobbyState();
    joinLobby(state, 'c1', 'Alice');
    joinLobby(state, 'c2', 'Bob');
    startGame(state, mulberry32(7));

    // Grand Central at (0,0) has a park on edge 3 (South).
    // Place Pocket Park (park on edge 0 = North) at (0,1) with rot=0 to close the 2-tile park!
    const pocketTpl = TILE_TEMPLATES.find(t => t.id === 'park_edge')!;
    const { count, ...rest } = pocketTpl;
    state.players[0].hand[0] = { ...rest, uid: 999 };
    selectTile(state, 'hand', 0);
    expect(isValidPlacement(state.board, state.players[0].hand[0], 0, 1, 0)).toBe(true);

    setPreview(state, 0, 1, 0);
    confirmPlacement(state, mulberry32(7));
    expect(state.phase).toBe('conductor');

    const opts = getConductorOptions(state, keyOf(0, 1));
    const parkOptIdx = opts.findIndex(o => o.featureType === 'park');
    expect(parkOptIdx).toBeGreaterThanOrEqual(0);

    placeConductor(state, parkOptIdx, mulberry32(7));

    // 2 tiles * 3 pts/tile = 6 pts, conductor returned, park animation spawned!
    expect(state.players[0].score).toBe(6);
    expect(state.players[0].conductors).toBe(6);
    expect(state.parkAnims).toHaveLength(1);
  });

  it('scores fully enclosed landmarks at 15 points (including +6 full-enclosure bonus)', () => {
    const state = createLobbyState();
    joinLobby(state, 'c1', 'Alice');
    joinLobby(state, 'c2', 'Bob');
    startGame(state, mulberry32(11));

    const plainTpl = TILE_TEMPLATES.find(t => t.id === 'landmark_plaza')!;
    const { count, ...plainRest } = plainTpl;
    // Surround a Ferris Wheel at (0, -2) with 5 plain tiles first, then place the 6th to complete it
    state.board[keyOf(0, -2)] = {
      q: 0,
      r: -2,
      tile: { ...plainRest, uid: 800 },
      rot: 0,
      conductors: [{ playerId: 0, featureType: 'landmark', groupIdx: 0 }]
    };
    state.players[0].conductors = 5;

    const neighbors = [
      [0, -3],
      [1, -3],
      [1, -2],
      [0, -1],
      [-1, -1]
    ];
    neighbors.forEach(([q, r], i) => {
      state.board[keyOf(q, r)] = {
        q,
        r,
        tile: { ...plainRest, center: 'none', uid: 810 + i },
        rot: 0,
        conductors: []
      };
    });

    // Place the 6th neighbor at (-1, -2)
    state.players[0].hand[0] = { ...plainRest, center: 'none', uid: 899 };
    selectTile(state, 'hand', 0);
    setPreview(state, -1, -2, 0);
    confirmPlacement(state, mulberry32(11));

    expect(state.players[0].score).toBe(15);
    expect(state.players[0].conductors).toBe(6);
    expect(state.landmarkAnims).toHaveLength(1);
  });

  it('auto-refills played public tile without an extra draft phase', () => {
    const state = createLobbyState();
    joinLobby(state, 'c1', 'Alice');
    joinLobby(state, 'c2', 'Bob');
    startGame(state, mulberry32(99));

    const initialDeckLen = state.deck.length;
    const marketTile = state.market[0];
    const slots = getValidSlotsForTile(state.board, marketTile);
    const [fk, rots] = slots.entries().next().value!;
    const [q, r] = fk.split(',').map(Number);

    selectTile(state, 'market', 0);
    setPreview(state, q, r, rots[0]);
    confirmPlacement(state, mulberry32(99));
    if (state.phase === 'conductor') placeConductor(state, null, mulberry32(99));

    expect(state.market).toHaveLength(3);
    expect(state.deck.length).toBe(initialDeckLen - 1);
    expect(state.currentPlayer).toBe(1);
    expect(state.phase).toBe('place');
  });

  it('completes 50 randomized bot-vs-bot games cleanly without crashes or deadlocks', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const rng = mulberry32(seed * 1337);
      const state = createLobbyState();
      addBotToLobby(state);
      addBotToLobby(state);
      if (seed % 3 === 0) addBotToLobby(state);
      startGame(state, rng);

      let guard = 0;
      while (state.phase !== 'gameover' && guard < 120) {
        const cur = state.players[state.currentPlayer];
        expect(findFirstPlayableSelection(state, cur)).not.toBeNull();
        executeBotTurn(state, rng);
        guard++;
      }

      expect(state.phase).toBe('gameover');
      expect(state.turnsLeft).toBe(0);
      for (const p of state.players) {
        expect(p.score).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
