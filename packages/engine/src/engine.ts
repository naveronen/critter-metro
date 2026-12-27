import {
  DIR_LABELS,
  DIRS,
  EDGE_ANGLES,
  getFeatureOffset,
  getRotatedGroup,
  getValidRotationsForSlot,
  getValidSlotsForTile,
  HEX_R,
  hexToPixel,
  isValidPlacement,
  keyOf,
  parseKey
} from './hex.js';
import {
  getMissionById,
  isMissionCompleted,
  LANDMARK_ICONS,
  MISSION_POOL,
  PASSENGER_ANIMALS,
  PLAYERS_CATALOG,
  START_TILE,
  TILE_TEMPLATES
} from './tiles.js';
import type {
  AnimalType,
  ConductorOption,
  GameState,
  PlayerState,
  TileInstance,
  TileSelection,
  TrackEndpoint
} from './types.js';

export type RngFn = () => number;

function shuffle<T>(arr: ReadonlyArray<T>, rng: RngFn = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildDeck(rng: RngFn = Math.random): TileInstance[] {
  const deck: TileInstance[] = [];
  let uid = 1;
  for (const tpl of TILE_TEMPLATES) {
    const { count, ...rest } = tpl;
    for (let i = 0; i < count; i++) {
      deck.push({ ...rest, uid: uid++ });
    }
  }
  return shuffle(deck, rng);
}

export function createLobbyState(): GameState {
  return {
    phase: 'lobby',
    lobbyPlayers: [],
    players: [],
    currentPlayer: 0,
    totalTurns: 0,
    turnsLeft: 0,
    deck: [],
    market: [],
    board: {},
    selection: { source: 'hand', idx: 0 },
    preview: null,
    lastPlacedKey: null,
    trains: [],
    parkAnims: [],
    landmarkAnims: [],
    completedFeatureKeys: [],
    celebrations: [],
    popups: [],
    toast: null,
    nextEventSeq: 1
  };
}

export function joinLobby(state: GameState, clientId: string, rawName: string, preferredAnimal?: AnimalType): GameState {
  const name = (rawName || '').trim().slice(0, 14) || `Player ${state.lobbyPlayers.length + 1}`;
  // Reconnect existing player in active game or lobby
  const existingActive = state.players.find(p => p.clientId === clientId);
  if (existingActive) {
    existingActive.connected = true;
    return state;
  }
  const existingLobby = state.lobbyPlayers.find(p => p.clientId === clientId);
  if (existingLobby) {
    existingLobby.name = name;
    existingLobby.connected = true;
    return state;
  }
  if (state.phase !== 'lobby' || state.lobbyPlayers.length >= 4) return state;

  const takenAnimals = new Set(state.lobbyPlayers.map(p => p.animal));
  const slot =
    (preferredAnimal && !takenAnimals.has(preferredAnimal)
      ? PLAYERS_CATALOG.find(c => c.animal === preferredAnimal)
      : undefined) ||
    PLAYERS_CATALOG.find(c => !takenAnimals.has(c.animal)) ||
    PLAYERS_CATALOG[state.lobbyPlayers.length % PLAYERS_CATALOG.length];

  state.lobbyPlayers.push({
    clientId,
    name,
    animal: slot.animal,
    color: slot.color,
    soft: slot.soft,
    isBot: false,
    connected: true
  });
  return state;
}

export function setClientConnected(state: GameState, clientId: string, connected: boolean): GameState {
  const lp = state.lobbyPlayers.find(p => p.clientId === clientId);
  if (lp) lp.connected = connected;
  const ap = state.players.find(p => p.clientId === clientId);
  if (ap) ap.connected = connected;
  return state;
}

export function addBotToLobby(state: GameState): GameState {
  if (state.phase !== 'lobby' || state.lobbyPlayers.length >= 4) return state;
  const takenAnimals = new Set(state.lobbyPlayers.map(p => p.animal));
  const slot = PLAYERS_CATALOG.find(c => !takenAnimals.has(c.animal)) || PLAYERS_CATALOG[state.lobbyPlayers.length];
  state.lobbyPlayers.push({
    clientId: `bot-${Date.now()}-${state.lobbyPlayers.length}`,
    name: `${slot.name} Bot`,
    animal: slot.animal,
    color: slot.color,
    soft: slot.soft,
    isBot: true,
    connected: true
  });
  return state;
}

export function removeFromLobby(state: GameState, clientId: string): GameState {
  if (state.phase !== 'lobby') return state;
  state.lobbyPlayers = state.lobbyPlayers.filter(p => p.clientId !== clientId);
  return state;
}

export function startGame(state: GameState, rng: RngFn = Math.random): GameState {
  const roster = [...state.lobbyPlayers];
  // If only 1 human joined, auto-add a friendly Bot opponent so you can always play!
  if (roster.length === 1) {
    const taken = new Set(roster.map(p => p.animal));
    const slot = PLAYERS_CATALOG.find(c => !taken.has(c.animal)) || PLAYERS_CATALOG[1];
    roster.push({
      clientId: 'bot-auto-1',
      name: `${slot.name} Bot`,
      animal: slot.animal,
      color: slot.color,
      soft: slot.soft,
      isBot: true,
      connected: true
    });
  }
  if (roster.length < 2) return state;

  const deck = buildDeck(rng);
  const missionsDeck = shuffle(MISSION_POOL, rng);

  const players: PlayerState[] = roster.map((lp, i) => ({
    id: i,
    clientId: lp.clientId,
    name: lp.name,
    animal: lp.animal,
    color: lp.color,
    soft: lp.soft,
    isBot: lp.isBot,
    connected: lp.connected,
    score: 0,
    conductors: 6,
    hand: [deck.pop()!, deck.pop()!, deck.pop()!],
    missionIds: [
      missionsDeck[(i * 2) % missionsDeck.length].id,
      missionsDeck[(i * 2 + 1) % missionsDeck.length].id
    ],
    stats: {
      loopsCompleted: 0,
      longestLine: 0,
      parksCompleted: 0,
      linesCompleted: 0,
      landmarksCompleted: 0,
      conductorsPlaced: 0
    }
  }));

  const market = [deck.pop()!, deck.pop()!, deck.pop()!];
  const rawTurns = Math.floor(deck.length / 1.2);
  const totalTurns = Math.max(players.length * 6, Math.floor(rawTurns / players.length) * players.length);

  state.phase = 'place';
  state.players = players;
  state.currentPlayer = 0;
  state.totalTurns = totalTurns;
  state.turnsLeft = totalTurns;
  state.deck = deck;
  state.market = market;
  state.board = {
    [keyOf(0, 0)]: {
      q: 0,
      r: 0,
      tile: { ...START_TILE, uid: 0 },
      rot: 0,
      conductors: []
    }
  };
  state.preview = null;
  state.lastPlacedKey = null;
  state.trains = [];
  state.parkAnims = [];
  state.landmarkAnims = [];
  state.completedFeatureKeys = [];
  state.celebrations = [];
  state.popups = [];

  ensurePlayerHasPlayableTile(state, players[0], rng);
  state.selection = findFirstPlayableSelection(state, players[0]) || { source: 'hand', idx: 0 };
  pushToast(state, `Game started! ${totalTurns} turns to build your critter city!`);
  return state;
}

export function getSelectedTile(state: GameState): TileInstance | null {
  const p = state.players[state.currentPlayer];
  if (!p) return null;
  return state.selection.source === 'hand'
    ? (p.hand[state.selection.idx] ?? null)
    : (state.market[state.selection.idx] ?? null);
}

export function findFirstPlayableSelection(state: GameState, player: PlayerState): TileSelection | null {
  for (let i = 0; i < player.hand.length; i++) {
    if (getValidSlotsForTile(state.board, player.hand[i]).size > 0) return { source: 'hand', idx: i };
  }
  for (let i = 0; i < state.market.length; i++) {
    if (getValidSlotsForTile(state.board, state.market[i]).size > 0) return { source: 'market', idx: i };
  }
  return null;
}

export function ensurePlayerHasPlayableTile(state: GameState, player: PlayerState, rng: RngFn = Math.random): boolean {
  if (findFirstPlayableSelection(state, player) !== null) return true;
  if (state.deck.length === 0 || player.hand.length === 0) return false;
  const playableIdx = state.deck.findIndex(t => getValidSlotsForTile(state.board, t).size > 0);
  if (playableIdx === -1) return false;
  const swappedIn = state.deck.splice(playableIdx, 1)[0];
  const deadTile = player.hand[0];
  player.hand[0] = swappedIn;
  state.deck.unshift(deadTile);
  state.deck = shuffle(state.deck, rng);
  pushToast(state, `🔄 Auto-swapped an unplaceable tile for ${player.name}!`);
  return true;
}

function pushToast(state: GameState, text: string) {
  state.toast = { seq: state.nextEventSeq++, text };
}

export function selectTile(state: GameState, source: 'hand' | 'market', idx: number): GameState {
  if (state.phase !== 'place') return state;
  const p = state.players[state.currentPlayer];
  const list = source === 'hand' ? p.hand : state.market;
  if (idx < 0 || idx >= list.length) return state;
  state.selection = { source, idx };
  state.preview = null;
  return state;
}

export function setPreview(state: GameState, q: number, r: number, rot?: number): GameState {
  if (state.phase !== 'place') return state;
  const tile = getSelectedTile(state);
  if (!tile) return state;
  const validRots = getValidRotationsForSlot(state.board, tile, q, r);
  if (validRots.length === 0) return state;

  if (rot !== undefined && validRots.includes(rot)) {
    state.preview = { q, r, rot };
  } else if (state.preview && state.preview.q === q && state.preview.r === r) {
    const curIdx = validRots.indexOf(state.preview.rot);
    state.preview = { q, r, rot: validRots[(curIdx + 1) % validRots.length] };
  } else {
    state.preview = { q, r, rot: validRots[0] };
  }
  return state;
}

export function rotatePreview(state: GameState, delta = 1): GameState {
  if (state.phase !== 'place' || !state.preview) return state;
  const tile = getSelectedTile(state);
  if (!tile) return state;
  const validRots = getValidRotationsForSlot(state.board, tile, state.preview.q, state.preview.r);
  if (validRots.length <= 1) return state;
  const idx = validRots.indexOf(state.preview.rot);
  state.preview.rot = validRots[(idx + delta + validRots.length) % validRots.length];
  return state;
}

export interface TrackTraceResult {
  type: 'track';
  canonicalId: string;
  complete: boolean;
  isLoop: boolean;
  tileCount: number;
  conductors: Array<{ playerId: number; featureType: 'track'; groupIdx: number; cellKey: string }>;
  nodes: Array<{ key: string; groupIdx: number; group: TrackEndpoint[] }>;
}

export function traceTrack(state: GameState, startKey: string, startGroupIdx: number): TrackTraceResult {
  const visited = new Set<string>([`${startKey}:${startGroupIdx}`]);
  const queue = [{ key: startKey, groupIdx: startGroupIdx }];
  const tilesSet = new Set<string>();
  const conductors: TrackTraceResult['conductors'] = [];
  let openEnds = 0;
  let stationEnds = 0;
  const nodes: TrackTraceResult['nodes'] = [];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const cell = state.board[cur.key];
    tilesSet.add(cur.key);
    const group = getRotatedGroup(cell.tile.trackGroups[cur.groupIdx], cell.rot);
    nodes.push({ key: cur.key, groupIdx: cur.groupIdx, group });

    for (const c of cell.conductors) {
      if (c.featureType === 'track' && c.groupIdx === cur.groupIdx) {
        conductors.push({ playerId: c.playerId, featureType: 'track', groupIdx: c.groupIdx, cellKey: cur.key });
      }
    }
    for (const ep of group) {
      if (ep === 'center') {
        stationEnds++;
        continue;
      }
      const nk = keyOf(cell.q + DIRS[ep].dq, cell.r + DIRS[ep].dr);
      const nb = state.board[nk];
      if (!nb) {
        openEnds++;
      } else {
        const oppDir = (ep + 3) % 6;
        const nbGroupIdx = nb.tile.trackGroups.findIndex(g => getRotatedGroup(g, nb.rot).includes(oppDir));
        if (nbGroupIdx !== -1) {
          const id = `${nk}:${nbGroupIdx}`;
          if (!visited.has(id)) {
            visited.add(id);
            queue.push({ key: nk, groupIdx: nbGroupIdx });
          }
        }
      }
    }
  }

  const complete = openEnds === 0;
  return {
    type: 'track',
    canonicalId: 'track:' + [...visited].sort().join('|'),
    complete,
    isLoop: complete && stationEnds === 0,
    tileCount: tilesSet.size,
    conductors,
    nodes
  };
}

function buildTrainPath(state: GameState, trackInfo: TrackTraceResult): { waypoints: Array<{ x: number; y: number }>; isLoop: boolean } {
  const startNode = trackInfo.nodes.find(n => n.group.includes('center')) || trackInfo.nodes[0];
  const waypoints: Array<{ x: number; y: number }> = [];
  const used = new Set<string>();
  let cur: TrackTraceResult['nodes'][number] | undefined = startNode;
  let incomingEdge: TrackEndpoint = cur.group.includes('center') ? 'center' : cur.group[0];

  for (let guard = 0; guard < 120 && cur; guard++) {
    const id = `${cur.key}:${cur.groupIdx}`;
    if (used.has(id)) break;
    used.add(id);
    const cell = state.board[cur.key];
    const centerPx = hexToPixel(cell.q, cell.r);
    const otherEp: TrackEndpoint = cur.group.find(ep => ep !== incomingEdge) ?? cur.group[0];
    const ptOf = (ep: TrackEndpoint) => {
      if (ep === 'center') return { x: centerPx.x, y: centerPx.y };
      const a = EDGE_ANGLES[ep];
      const midDist = (HEX_R * Math.sqrt(3)) / 2;
      return { x: centerPx.x + Math.cos(a) * midDist, y: centerPx.y + Math.sin(a) * midDist };
    };
    if (waypoints.length === 0) waypoints.push(ptOf(incomingEdge));
    waypoints.push({ x: centerPx.x, y: centerPx.y });
    waypoints.push(ptOf(otherEp));
    if (otherEp === 'center') break;
    const nk = keyOf(cell.q + DIRS[otherEp].dq, cell.r + DIRS[otherEp].dr);
    const oppDir: number = (otherEp + 3) % 6;
    cur = trackInfo.nodes.find(n => n.key === nk && n.group.includes(oppDir));
    incomingEdge = oppDir;
  }
  return { waypoints, isLoop: trackInfo.isLoop };
}

export interface ParkTraceResult {
  type: 'park';
  canonicalId: string;
  complete: boolean;
  tileCount: number;
  conductors: Array<{ playerId: number; featureType: 'park'; groupIdx: number; cellKey: string }>;
  parkNodes: string[];
}

export function tracePark(state: GameState, startKey: string, startGroupIdx: number): ParkTraceResult {
  const visited = new Set<string>([`${startKey}:${startGroupIdx}`]);
  const queue = [{ key: startKey, groupIdx: startGroupIdx }];
  const tilesSet = new Set<string>();
  const conductors: ParkTraceResult['conductors'] = [];
  let openEdges = 0;

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const cell = state.board[cur.key];
    tilesSet.add(cur.key);
    const group = getRotatedGroup(cell.tile.parkGroups[cur.groupIdx], cell.rot) as number[];
    for (const c of cell.conductors) {
      if (c.featureType === 'park' && c.groupIdx === cur.groupIdx) {
        conductors.push({ playerId: c.playerId, featureType: 'park', groupIdx: c.groupIdx, cellKey: cur.key });
      }
    }
    for (const ep of group) {
      const nk = keyOf(cell.q + DIRS[ep].dq, cell.r + DIRS[ep].dr);
      const nb = state.board[nk];
      if (!nb) {
        openEdges++;
      } else {
        const oppDir = (ep + 3) % 6;
        const nbGroupIdx = nb.tile.parkGroups.findIndex(g => (getRotatedGroup(g, nb.rot) as number[]).includes(oppDir));
        if (nbGroupIdx !== -1) {
          const id = `${nk}:${nbGroupIdx}`;
          if (!visited.has(id)) {
            visited.add(id);
            queue.push({ key: nk, groupIdx: nbGroupIdx });
          }
        }
      }
    }
  }
  return {
    type: 'park',
    canonicalId: 'park:' + [...visited].sort().join('|'),
    complete: openEdges === 0,
    tileCount: tilesSet.size,
    conductors,
    parkNodes: [...visited]
  };
}

export interface LandmarkTraceResult {
  type: 'landmark';
  canonicalId: string;
  complete: boolean;
  neighbors: number;
  conductors: Array<{ playerId: number; featureType: 'landmark'; groupIdx: number; cellKey: string }>;
}

export function checkLandmark(state: GameState, cellKey: string): LandmarkTraceResult | null {
  const cell = state.board[cellKey];
  if (!cell || cell.tile.center !== 'landmark') return null;
  let neighbors = 0;
  for (let d = 0; d < 6; d++) {
    if (state.board[keyOf(cell.q + DIRS[d].dq, cell.r + DIRS[d].dr)]) neighbors++;
  }
  const conductors = cell.conductors
    .filter(c => c.featureType === 'landmark')
    .map(c => ({ playerId: c.playerId, featureType: 'landmark' as const, groupIdx: c.groupIdx, cellKey }));
  return { type: 'landmark', canonicalId: 'landmark:' + cellKey, complete: neighbors === 6, neighbors, conductors };
}

export function getConductorOptions(state: GameState, cellKey: string): ConductorOption[] {
  const cell = state.board[cellKey];
  if (!cell) return [];
  const opts: ConductorOption[] = [];
  let pinNum = 1;
  cell.tile.trackGroups.forEach((_, idx) => {
    if (traceTrack(state, cellKey, idx).conductors.length === 0) {
      const { dir } = getFeatureOffset(cell, 'track', idx, HEX_R);
      opts.push({
        pinNum: pinNum++,
        featureType: 'track',
        groupIdx: idx,
        dir,
        label: `🛤️ Metro Line${dir >= 0 ? ` (${DIR_LABELS[dir]})` : ''}`
      });
    }
  });
  cell.tile.parkGroups.forEach((_, idx) => {
    if (tracePark(state, cellKey, idx).conductors.length === 0) {
      const { dir } = getFeatureOffset(cell, 'park', idx, HEX_R);
      opts.push({
        pinNum: pinNum++,
        featureType: 'park',
        groupIdx: idx,
        dir,
        label: `🌳 City Park${dir >= 0 ? ` (${DIR_LABELS[dir]})` : ''}`
      });
    }
  });
  if (cell.tile.center === 'landmark') {
    const icon = cell.tile.landmarkType ? LANDMARK_ICONS[cell.tile.landmarkType] : '🎡';
    opts.push({
      pinNum: pinNum++,
      featureType: 'landmark',
      groupIdx: 0,
      dir: -1,
      label: `${icon} ${cell.tile.name} (Center)`
    });
  }
  return opts;
}

export function confirmPlacement(state: GameState, rng: RngFn = Math.random): GameState {
  if (state.phase !== 'place' || !state.preview) return state;
  const p = state.players[state.currentPlayer];
  const tile = getSelectedTile(state);
  if (!tile) return state;
  const { q, r, rot } = state.preview;
  if (!isValidPlacement(state.board, tile, q, r, rot)) return state;

  const k = keyOf(q, r);
  state.board[k] = { q, r, tile, rot, conductors: [] };
  state.turnsLeft = Math.max(0, state.turnsLeft - 1);

  const { source, idx } = state.selection;
  const replacement = state.deck.length > 0 ? state.deck.pop()! : null;
  if (source === 'hand') {
    if (replacement) p.hand[idx] = replacement;
    else p.hand.splice(idx, 1);
  } else {
    if (replacement) state.market[idx] = replacement;
    else state.market.splice(idx, 1);
  }

  state.preview = null;
  state.lastPlacedKey = k;

  const options = getConductorOptions(state, k);
  if (p.conductors > 0 && options.length > 0) {
    state.phase = 'conductor';
  } else {
    resolveScoringAndAdvance(state, rng);
  }
  return state;
}

export function placeConductor(state: GameState, optionIndex: number | null, rng: RngFn = Math.random): GameState {
  if (state.phase !== 'conductor' || !state.lastPlacedKey) return state;
  const p = state.players[state.currentPlayer];
  const opts = getConductorOptions(state, state.lastPlacedKey);
  if (optionIndex !== null && optionIndex >= 0 && optionIndex < opts.length && p.conductors > 0) {
    const opt = opts[optionIndex];
    state.board[state.lastPlacedKey].conductors.push({
      playerId: p.id,
      featureType: opt.featureType,
      groupIdx: opt.groupIdx
    });
    p.conductors--;
    p.stats.conductorsPlaced++;
  }
  resolveScoringAndAdvance(state, rng);
  return state;
}

function awardFeature(
  state: GameState,
  feature: TrackTraceResult | ParkTraceResult | LandmarkTraceResult,
  pts: number,
  centerKey: string,
  label: string,
  rng: RngFn
) {
  if (state.completedFeatureKeys.includes(feature.canonicalId)) return;
  state.completedFeatureKeys.push(feature.canonicalId);

  const ownerId = feature.conductors[0]?.playerId;
  const ownerColor = ownerId !== undefined ? state.players[ownerId].color : '#34B37E';
  const ownerAnimal: AnimalType =
    ownerId !== undefined
      ? state.players[ownerId].animal
      : PASSENGER_ANIMALS[Math.floor(rng() * PASSENGER_ANIMALS.length)];
  const centerCell = state.board[centerKey];
  const landmarkIcon = centerCell?.tile?.landmarkType ? LANDMARK_ICONS[centerCell.tile.landmarkType] : '🎡';

  let spawnedPassengers: [AnimalType, AnimalType] | null = null;
  if (feature.type === 'track') {
    const pathData = buildTrainPath(state, feature);
    if (pathData.waypoints.length >= 2) {
      spawnedPassengers = [ownerAnimal, PASSENGER_ANIMALS[Math.floor(rng() * PASSENGER_ANIMALS.length)]];
      state.trains.push({
        id: feature.canonicalId,
        waypoints: pathData.waypoints,
        isLoop: pathData.isLoop,
        color: ownerId !== undefined ? state.players[ownerId].color : '#FF8C42',
        passengers: spawnedPassengers,
        speed: 0.42 + rng() * 0.14
      });
    }
  } else if (feature.type === 'park') {
    const spots: Array<{ x: number; y: number }> = [];
    for (const nodeStr of feature.parkNodes) {
      const [tileKey, gIdxStr] = nodeStr.split(':');
      const c = state.board[tileKey];
      if (!c) continue;
      const px = hexToPixel(c.q, c.r);
      for (const dir of getRotatedGroup(c.tile.parkGroups[Number(gIdxStr)], c.rot) as number[]) {
        spots.push({
          x: px.x + Math.cos(EDGE_ANGLES[dir]) * HEX_R * 0.48,
          y: px.y + Math.sin(EDGE_ANGLES[dir]) * HEX_R * 0.48
        });
      }
    }
    if (spots.length > 0) {
      state.parkAnims.push({
        id: feature.canonicalId,
        spots,
        critters: [
          { animal: ownerAnimal, color: ownerColor, speed: 0.45 },
          { animal: PASSENGER_ANIMALS[Math.floor(rng() * PASSENGER_ANIMALS.length)], color: '#FFFFFF', speed: 0.36 }
        ]
      });
    }
  } else if (feature.type === 'landmark' && centerCell) {
    const px = hexToPixel(centerCell.q, centerCell.r);
    state.landmarkAnims.push({
      id: feature.canonicalId,
      x: px.x,
      y: px.y,
      color: ownerId !== undefined ? state.players[ownerId].color : '#F59E0B',
      animal: ownerAnimal,
      icon: landmarkIcon
    });
  }

  if (feature.conductors.length === 0) {
    const others = shuffle(PASSENGER_ANIMALS, rng);
    const subMap = {
      track: 'Critter Express is now running!',
      park: 'Animals are playing in the park!',
      landmark: 'The landmark is sparkling with visitors!'
    };
    state.celebrations.push({
      seq: state.nextEventSeq++,
      kind: feature.type,
      title: `✨ ${label} Completed!`,
      subtitle: subMap[feature.type],
      color: feature.type === 'park' ? '#2EB872' : (feature.type === 'landmark' ? '#F59E0B' : '#FF8C42'),
      mainAnimal: spawnedPassengers ? spawnedPassengers[0] : others[0],
      friends: [others[1], others[2]],
      landmarkIcon
    });
    return;
  }

  const counts = new Map<number, number>();
  for (const c of feature.conductors) counts.set(c.playerId, (counts.get(c.playerId) || 0) + 1);
  const maxC = Math.max(...counts.values());
  const winners = [...counts.entries()].filter(([, v]) => v === maxC).map(([id]) => id);
  const px = hexToPixel(centerCell.q, centerCell.r);

  for (const wid of winners) {
    const wp = state.players[wid];
    wp.score += pts;
    if (feature.type === 'track') {
      wp.stats.linesCompleted++;
      wp.stats.longestLine = Math.max(wp.stats.longestLine, feature.tileCount);
      if (feature.isLoop) wp.stats.loopsCompleted++;
    } else if (feature.type === 'park') {
      wp.stats.parksCompleted++;
    } else if (feature.type === 'landmark') {
      wp.stats.landmarksCompleted++;
    }
    state.popups.push({ seq: state.nextEventSeq++, x: px.x, y: px.y - 10, text: `${wp.name} +${pts}`, color: wp.color });
  }

  const lead = state.players[winners[0]];
  const others = shuffle(PASSENGER_ANIMALS.filter(a => a !== lead.animal), rng);
  state.celebrations.push({
    seq: state.nextEventSeq++,
    kind: feature.type,
    title: `${winners.map(id => state.players[id].name).join(' & ')} completed ${label}!`,
    subtitle: feature.type === 'landmark' ? `+${pts} Points (Includes +6 Full-Enclosure Bonus!)` : `+${pts} Points`,
    color: lead.color,
    mainAnimal: lead.animal,
    friends: [others[0], others[1]],
    landmarkIcon
  });

  for (const c of feature.conductors) {
    const ownerCell = state.board[c.cellKey];
    const idx = ownerCell.conductors.findIndex(
      x => x.playerId === c.playerId && x.featureType === c.featureType && x.groupIdx === c.groupIdx
    );
    if (idx !== -1) {
      ownerCell.conductors.splice(idx, 1);
      state.players[c.playerId].conductors++;
    }
  }
  pushToast(state, `🎉 ${label} completed! +${pts} pts`);
}

function resolveScoringAndAdvance(state: GameState, rng: RngFn) {
  const k = state.lastPlacedKey!;
  const cell = state.board[k];

  cell.tile.trackGroups.forEach((_, idx) => {
    const info = traceTrack(state, k, idx);
    if (info.complete) awardFeature(state, info, info.tileCount * 2 + (info.isLoop ? 3 : 0), k, info.isLoop ? 'Metro Loop' : 'Metro Line', rng);
  });
  cell.tile.parkGroups.forEach((_, idx) => {
    const info = tracePark(state, k, idx);
    if (info.complete) awardFeature(state, info, info.tileCount * 3, k, 'City Park', rng);
  });

  const toCheck = [k];
  for (let d = 0; d < 6; d++) {
    const nk = keyOf(cell.q + DIRS[d].dq, cell.r + DIRS[d].dr);
    if (state.board[nk]) toCheck.push(nk);
  }
  for (const lk of toCheck) {
    const lm = checkLandmark(state, lk);
    if (lm && lm.complete) awardFeature(state, lm, 15, lk, state.board[lk]?.tile?.name || 'City Landmark', rng);
  }

  // Keep event arrays bounded
  if (state.celebrations.length > 8) state.celebrations = state.celebrations.slice(-8);
  if (state.popups.length > 16) state.popups = state.popups.slice(-16);

  advanceToNextPlayer(state, rng);
}

function advanceToNextPlayer(state: GameState, rng: RngFn) {
  if (state.turnsLeft <= 0) {
    finishGame(state);
    return;
  }
  const nextIdx = (state.currentPlayer + 1) % state.players.length;
  const np = state.players[nextIdx];
  ensurePlayerHasPlayableTile(state, np, rng);
  const sel = findFirstPlayableSelection(state, np);
  if (!sel) {
    finishGame(state);
    return;
  }
  state.currentPlayer = nextIdx;
  state.selection = sel;
  state.phase = 'place';
  state.preview = null;
}

export function finishGame(state: GameState): GameState {
  if (state.phase === 'gameover') return state;
  state.phase = 'gameover';
  const scoredPartial = new Set<string>();
  for (const [k, cell] of Object.entries(state.board)) {
    for (const c of cell.conductors) {
      if (c.featureType === 'track') {
        const info = traceTrack(state, k, c.groupIdx);
        if (!scoredPartial.has(info.canonicalId)) {
          scoredPartial.add(info.canonicalId);
          state.players[c.playerId].score += info.tileCount;
        }
      } else if (c.featureType === 'park') {
        const info = tracePark(state, k, c.groupIdx);
        if (!scoredPartial.has(info.canonicalId)) {
          scoredPartial.add(info.canonicalId);
          state.players[c.playerId].score += info.tileCount;
        }
      } else if (c.featureType === 'landmark') {
        const lm = checkLandmark(state, k);
        if (lm) state.players[c.playerId].score += 1 + lm.neighbors;
      }
    }
  }
  for (const p of state.players) {
    for (const mid of p.missionIds) {
      const m = getMissionById(mid);
      if (m && isMissionCompleted(mid, p.stats)) p.score += m.pts;
    }
  }
  return state;
}

export function executeBotTurn(state: GameState, rng: RngFn = Math.random): GameState {
  if (state.phase === 'gameover') return state;
  const p = state.players[state.currentPlayer];
  if (!p || !p.isBot) return state;

  if (state.phase === 'place') {
    const candidates = [
      ...p.hand.map((tile, idx) => ({ source: 'hand' as const, idx, tile })),
      ...state.market.map((tile, idx) => ({ source: 'market' as const, idx, tile }))
    ];
    let best: { source: 'hand' | 'market'; idx: number; q: number; r: number; rot: number; score: number } | null = null;
    for (const cand of candidates) {
      for (const [fk, rots] of getValidSlotsForTile(state.board, cand.tile).entries()) {
        const { q, r } = parseKey(fk);
        for (const rot of rots) {
          const score = rng() + (cand.tile.center === 'station' ? 0.4 : 0) + (cand.tile.center === 'landmark' ? 0.3 : 0);
          if (!best || score > best.score) best = { source: cand.source, idx: cand.idx, q, r, rot, score };
        }
      }
    }
    if (!best) {
      finishGame(state);
      return state;
    }
    state.selection = { source: best.source, idx: best.idx };
    state.preview = { q: best.q, r: best.r, rot: best.rot };
    confirmPlacement(state, rng);
  }

  if (state.phase === 'conductor') {
    const opts = getConductorOptions(state, state.lastPlacedKey!);
    const pick = p.conductors > 1 && opts.length > 0 && rng() < 0.75 ? 0 : null;
    placeConductor(state, pick, rng);
  }
  return state;
}
