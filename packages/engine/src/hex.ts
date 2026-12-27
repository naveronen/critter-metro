import type { BoardCell, EdgeType, TileInstance, TrackEndpoint } from './types.js';

export const HEX_R = 50;

export const DIRS: ReadonlyArray<{ dq: number; dr: number }> = [
  { dq: 0, dr: -1 },  // 0: N
  { dq: 1, dr: -1 },  // 1: NE
  { dq: 1, dr: 0 },   // 2: SE
  { dq: 0, dr: 1 },   // 3: S
  { dq: -1, dr: 1 },  // 4: SW
  { dq: -1, dr: 0 }   // 5: NW
];

export const EDGE_ANGLES: ReadonlyArray<number> = [-90, -30, 30, 90, 150, 210].map(a => (a * Math.PI) / 180);
export const DIR_LABELS: ReadonlyArray<string> = ['Top ⬆️', 'Top-Right ↗️', 'Bottom-Right ↘️', 'Bottom ⬇️', 'Bottom-Left ↙️', 'Top-Left ↖️'];

export function keyOf(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseKey(k: string): { q: number; r: number } {
  const [q, r] = k.split(',').map(Number);
  return { q, r };
}

export function hexToPixel(q: number, r: number, R = HEX_R): { x: number; y: number } {
  return {
    x: R * 1.5 * q,
    y: R * Math.sqrt(3) * (r + q / 2)
  };
}

export function pixelToHex(x: number, y: number, R = HEX_R): { q: number; r: number } {
  const qf = ((2 / 3) * x) / R;
  const rf = ((-1 / 3) * x + (Math.sqrt(3) / 3) * y) / R;
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);
  const qd = Math.abs(q - qf);
  const rd = Math.abs(r - rf);
  const sd = Math.abs(s - sf);
  if (qd > rd && qd > sd) q = -r - s;
  else if (rd > sd) r = -q - s;
  return { q, r };
}

export function getEdgeType(tile: TileInstance, rot: number, worldDir: number): EdgeType {
  return tile.edges[(worldDir - rot + 6) % 6];
}

export function getRotatedGroup<T extends TrackEndpoint>(group: ReadonlyArray<T>, rot: number): T[] {
  return group.map(ep => (ep === 'center' ? 'center' : (((ep as number) + rot) % 6)) as T);
}

export function isValidPlacement(
  board: Record<string, BoardCell>,
  tile: TileInstance,
  q: number,
  r: number,
  rot: number
): boolean {
  const k = keyOf(q, r);
  if (board[k]) return false;
  let hasNeighbor = false;
  for (let d = 0; d < 6; d++) {
    const nb = board[keyOf(q + DIRS[d].dq, r + DIRS[d].dr)];
    if (nb) {
      hasNeighbor = true;
      if (getEdgeType(tile, rot, d) !== getEdgeType(nb.tile, nb.rot, (d + 3) % 6)) {
        return false;
      }
    }
  }
  return hasNeighbor;
}

export function getValidRotationsForSlot(
  board: Record<string, BoardCell>,
  tile: TileInstance,
  q: number,
  r: number
): number[] {
  const rots: number[] = [];
  for (let rot = 0; rot < 6; rot++) {
    if (isValidPlacement(board, tile, q, r, rot)) rots.push(rot);
  }
  return rots;
}

export function getValidSlotsForTile(
  board: Record<string, BoardCell>,
  tile: TileInstance | null | undefined
): Map<string, number[]> {
  const valid = new Map<string, number[]>();
  if (!tile) return valid;
  const frontier = new Set<string>();
  for (const cell of Object.values(board)) {
    for (let d = 0; d < 6; d++) {
      const nk = keyOf(cell.q + DIRS[d].dq, cell.r + DIRS[d].dr);
      if (!board[nk]) frontier.add(nk);
    }
  }
  for (const fk of frontier) {
    const { q, r } = parseKey(fk);
    const rots = getValidRotationsForSlot(board, tile, q, r);
    if (rots.length > 0) valid.set(fk, rots);
  }
  return valid;
}

export function getFeatureOffset(
  cell: BoardCell,
  featureType: 'track' | 'park' | 'landmark',
  groupIdx: number,
  R = HEX_R
): { ox: number; oy: number; dir: number } {
  if (featureType === 'track') {
    const rotG = getRotatedGroup(cell.tile.trackGroups[groupIdx], cell.rot);
    const ep = (rotG.find(e => e !== 'center') as number | undefined) ?? 0;
    return { ox: Math.cos(EDGE_ANGLES[ep]) * R * 0.44, oy: Math.sin(EDGE_ANGLES[ep]) * R * 0.44, dir: ep };
  }
  if (featureType === 'park') {
    const rotG = getRotatedGroup(cell.tile.parkGroups[groupIdx], cell.rot);
    const ep = rotG[0] as number;
    return { ox: Math.cos(EDGE_ANGLES[ep]) * R * 0.48, oy: Math.sin(EDGE_ANGLES[ep]) * R * 0.48, dir: ep };
  }
  return { ox: R * 0.38, oy: R * 0.30, dir: -1 };
}
