import {
  EDGE_ANGLES,
  getConductorOptions,
  getFeatureOffset,
  getMissionById,
  getRotatedGroup,
  HEX_R,
  hexToPixel,
  isMissionCompleted,
  LANDMARK_ICONS,
  type AnimalType,
  type CelebrationEvent,
  type GameState,
  type PlacedConductor,
  type PlayerState,
  type TileInstance
} from '@critter-metro/engine';

export interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  shape: 'heart' | 'circle' | 'rect';
}

export interface ActiveCelebration extends CelebrationEvent {
  elapsed: number;
  duration: number;
  confetti: ConfettiPiece[];
}

export interface RuntimeTrain {
  t: number;
  dir: 1 | -1;
}

export interface RuntimePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export const THEME = {
  bg: '#131922',
  tileBase: '#242D3B',
  tileStroke: '#3A475C',
  parkFill: '#2F8F5B',
  parkDark: '#1E6640',
  trackBed: '#8A99B0',
  trackTie: '#6A5640',
  trackRail: '#DCE6F5',
  stationRoof: '#FF8562',
  validFill: 'rgba(90, 180, 255, 0.22)',
  validStroke: '#63B8FF'
};

export function makeConfetti(count = 54): ConfettiPiece[] {
  const palette = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#FF9F1C', '#A78BFA', '#F472B6', '#34D399'];
  return Array.from({ length: count }, (_, i) => ({
    x: Math.random(),
    y: -0.1 - Math.random() * 0.6,
    vx: (Math.random() - 0.5) * 0.14,
    vy: 0.22 + Math.random() * 0.34,
    size: 6 + Math.random() * 7,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 6,
    color: palette[i % palette.length],
    shape: i % 3 === 0 ? 'heart' : i % 2 === 0 ? 'circle' : 'rect'
  }));
}

export function drawHexPath(c: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 * Math.PI) / 180;
    const x = cx + R * Math.cos(a);
    const y = cy + R * Math.sin(a);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
}

export function drawAnimal(c: CanvasRenderingContext2D, type: AnimalType, x: number, y: number, r: number) {
  c.save();
  c.translate(x, y);
  if (type === 'fox') {
    c.fillStyle = '#E85D4A';
    c.beginPath(); c.moveTo(-r * 0.75, -r * 0.2); c.lineTo(-r * 0.85, -r * 1.15); c.lineTo(-r * 0.15, -r * 0.65); c.fill();
    c.beginPath(); c.moveTo(r * 0.75, -r * 0.2); c.lineTo(r * 0.85, -r * 1.15); c.lineTo(r * 0.15, -r * 0.65); c.fill();
    c.beginPath(); c.arc(0, 0, r * 0.85, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FFF7F0';
    c.beginPath(); c.arc(-r * 0.35, r * 0.3, r * 0.38, 0, Math.PI * 2); c.arc(r * 0.35, r * 0.3, r * 0.38, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1E242B';
    c.beginPath(); c.arc(-r * 0.32, -r * 0.08, r * 0.13, 0, Math.PI * 2); c.arc(r * 0.32, -r * 0.08, r * 0.13, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(0, r * 0.28, r * 0.14, 0, Math.PI * 2); c.fill();
  } else if (type === 'bunny') {
    c.fillStyle = '#F3F7FC';
    c.beginPath(); c.ellipse(-r * 0.35, -r * 1.05, r * 0.25, r * 0.6, -0.15, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(r * 0.35, -r * 1.05, r * 0.25, r * 0.6, 0.15, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FFB3C6';
    c.beginPath(); c.ellipse(-r * 0.35, -r * 1.05, r * 0.12, r * 0.38, -0.15, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(r * 0.35, -r * 1.05, r * 0.12, r * 0.38, 0.15, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#F3F7FC';
    c.beginPath(); c.arc(0, 0, r * 0.85, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3B9EEB'; c.lineWidth = Math.max(1.2, r * 0.12); c.stroke();
    c.fillStyle = '#1E242B';
    c.beginPath(); c.arc(-r * 0.3, -r * 0.05, r * 0.13, 0, Math.PI * 2); c.arc(r * 0.3, -r * 0.05, r * 0.13, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FF7FA0';
    c.beginPath(); c.arc(0, r * 0.22, r * 0.14, 0, Math.PI * 2); c.fill();
  } else if (type === 'frog') {
    c.fillStyle = '#34C77B';
    c.beginPath(); c.arc(-r * 0.48, -r * 0.62, r * 0.34, 0, Math.PI * 2); c.arc(r * 0.48, -r * 0.62, r * 0.34, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(0, r * 0.05, r * 0.92, r * 0.76, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FFFFFF';
    c.beginPath(); c.arc(-r * 0.48, -r * 0.62, r * 0.2, 0, Math.PI * 2); c.arc(r * 0.48, -r * 0.62, r * 0.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1E242B';
    c.beginPath(); c.arc(-r * 0.48, -r * 0.62, r * 0.11, 0, Math.PI * 2); c.arc(r * 0.48, -r * 0.62, r * 0.11, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FF9AA2';
    c.beginPath(); c.arc(-r * 0.5, r * 0.15, r * 0.16, 0, Math.PI * 2); c.arc(r * 0.5, r * 0.15, r * 0.16, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#1B5E3A'; c.lineWidth = Math.max(1.2, r * 0.12);
    c.beginPath(); c.arc(0, r * 0.12, r * 0.32, 0.2, Math.PI - 0.2); c.stroke();
  } else if (type === 'bear') {
    c.fillStyle = '#C98438';
    c.beginPath(); c.arc(-r * 0.62, -r * 0.62, r * 0.32, 0, Math.PI * 2); c.arc(r * 0.62, -r * 0.62, r * 0.32, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(0, 0, r * 0.85, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#F4D4A7';
    c.beginPath(); c.ellipse(0, r * 0.24, r * 0.4, r * 0.3, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1E242B';
    c.beginPath(); c.arc(-r * 0.3, -r * 0.1, r * 0.12, 0, Math.PI * 2); c.arc(r * 0.3, -r * 0.1, r * 0.12, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(0, r * 0.16, r * 0.14, 0, Math.PI * 2); c.fill();
  } else if (type === 'cat') {
    c.fillStyle = '#F6B84C';
    c.beginPath(); c.moveTo(-r * 0.7, -r * 0.2); c.lineTo(-r * 0.75, -r * 1.05); c.lineTo(-r * 0.15, -r * 0.65); c.fill();
    c.beginPath(); c.moveTo(r * 0.7, -r * 0.2); c.lineTo(r * 0.75, -r * 1.05); c.lineTo(r * 0.15, -r * 0.65); c.fill();
    c.beginPath(); c.arc(0, 0, r * 0.82, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1E242B';
    c.beginPath(); c.arc(-r * 0.3, -r * 0.05, r * 0.12, 0, Math.PI * 2); c.arc(r * 0.3, -r * 0.05, r * 0.12, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FF7FA0';
    c.beginPath(); c.arc(0, r * 0.18, r * 0.12, 0, Math.PI * 2); c.fill();
  } else {
    c.fillStyle = '#2F3E52';
    c.beginPath(); c.arc(0, 0, r * 0.85, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FFFFFF';
    c.beginPath(); c.arc(-r * 0.24, r * 0.05, r * 0.42, 0, Math.PI * 2); c.arc(r * 0.24, r * 0.05, r * 0.42, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1E242B';
    c.beginPath(); c.arc(-r * 0.28, -r * 0.05, r * 0.11, 0, Math.PI * 2); c.arc(r * 0.28, -r * 0.05, r * 0.11, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FF9F1C';
    c.beginPath(); c.moveTo(-r * 0.18, r * 0.15); c.lineTo(r * 0.18, r * 0.15); c.lineTo(0, r * 0.42); c.fill();
  }
  c.restore();
}

export function drawTile(
  c: CanvasRenderingContext2D,
  tile: TileInstance,
  rot: number,
  cx: number,
  cy: number,
  R: number,
  alpha = 1,
  conductors: PlacedConductor[] = [],
  players: PlayerState[] = []
) {
  c.save();
  c.globalAlpha = alpha;
  c.translate(cx, cy);
  drawHexPath(c, 0, 0, R - 1);
  c.fillStyle = THEME.tileBase;
  c.fill();
  c.save();
  c.clip();

  const midDist = (R * Math.sqrt(3)) / 2;
  const edgePt = (dir: number) => ({ x: Math.cos(EDGE_ANGLES[dir]) * midDist, y: Math.sin(EDGE_ANGLES[dir]) * midDist });

  for (const pg of tile.parkGroups) {
    c.fillStyle = THEME.parkFill;
    for (const dir of getRotatedGroup(pg, rot) as number[]) {
      const a1 = EDGE_ANGLES[dir] - Math.PI / 6;
      const a2 = EDGE_ANGLES[dir] + Math.PI / 6;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a1) * R, Math.sin(a1) * R); c.lineTo(Math.cos(a2) * R, Math.sin(a2) * R); c.closePath(); c.fill();
      c.fillStyle = THEME.parkDark;
      c.beginPath(); c.arc(Math.cos(EDGE_ANGLES[dir]) * R * 0.56, Math.sin(EDGE_ANGLES[dir]) * R * 0.56, R * 0.14, 0, Math.PI * 2); c.fill();
      c.fillStyle = THEME.parkFill;
    }
  }

  // Draw crisp parallel double steel rails + perpendicular ladder cross-ties!
  for (const tg of tile.trackGroups) {
    const rotTg = getRotatedGroup(tg, rot);
    const p1 = rotTg[0] === 'center' ? { x: 0, y: 0 } : edgePt(rotTg[0] as number);
    const p2 = rotTg[1] === 'center' ? { x: 0, y: 0 } : edgePt(rotTg[1] as number);

    // Sample points & unit normals along quadratic Bezier (p1 -> (0,0) -> p2)
    const steps = 16;
    const pts: Array<{ x: number; y: number; nx: number; ny: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const x = mt * mt * p1.x + t * t * p2.x;
      const y = mt * mt * p1.y + t * t * p2.y;
      let dx = 2 * mt * (0 - p1.x) + 2 * t * (p2.x - 0);
      let dy = 2 * mt * (0 - p1.y) + 2 * t * (p2.y - 0);
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      pts.push({ x, y, nx: -dy, ny: dx });
    }

    // Subtle dark track gravel bed
    c.beginPath();
    c.moveTo(p1.x, p1.y);
    c.quadraticCurveTo(0, 0, p2.x, p2.y);
    c.lineWidth = R * 0.26;
    c.strokeStyle = 'rgba(12, 18, 28, 0.55)';
    c.lineCap = 'round';
    c.stroke();

    // Perpendicular cross-tie sleepers
    const tieHalf = R * 0.115;
    c.strokeStyle = '#94A3B8';
    c.lineWidth = Math.max(1.2, R * 0.036);
    c.lineCap = 'round';
    for (let i = 1; i < steps; i += 2) {
      const pt = pts[i];
      c.beginPath();
      c.moveTo(pt.x - pt.nx * tieHalf, pt.y - pt.ny * tieHalf);
      c.lineTo(pt.x + pt.nx * tieHalf, pt.y + pt.ny * tieHalf);
      c.stroke();
    }

    // Two parallel metallic steel rails
    const railOff = R * 0.068;
    c.strokeStyle = '#E2E8F0';
    c.lineWidth = Math.max(1.3, R * 0.038);
    for (const side of [-1, 1]) {
      c.beginPath();
      pts.forEach((pt, i) => {
        const rx = pt.x + pt.nx * railOff * side;
        const ry = pt.y + pt.ny * railOff * side;
        if (i === 0) c.moveTo(rx, ry);
        else c.lineTo(rx, ry);
      });
      c.stroke();
    }
  }

  if (tile.center === 'station') {
    c.fillStyle = THEME.stationRoof;
    c.beginPath(); c.roundRect(-R * 0.28, -R * 0.22, R * 0.56, R * 0.44, R * 0.1); c.fill();
    c.strokeStyle = '#FFFFFF'; c.lineWidth = Math.max(1.5, R * 0.04); c.stroke();
    c.fillStyle = '#FFFFFF'; c.font = `bold ${Math.round(R * 0.24)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('M', 0, 1);
  } else if (tile.center === 'landmark') {
    const plazaColors: Record<string, string> = { ferris: '#F6C445', clock: '#F4A261', zoo: '#8AC926', aquarium: '#38BDF8' };
    c.fillStyle = (tile.landmarkType && plazaColors[tile.landmarkType]) || '#F6C445';
    c.beginPath(); c.arc(0, 0, R * 0.47, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#FFFFFF'; c.lineWidth = Math.max(2, R * 0.055); c.stroke();
    c.font = `${Math.round(R * 0.56)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText((tile.landmarkType && LANDMARK_ICONS[tile.landmarkType]) || '🎡', 0, 2);
  }
  c.restore();

  drawHexPath(c, 0, 0, R - 1);
  c.strokeStyle = THEME.tileStroke; c.lineWidth = 2; c.stroke();

  for (const cond of conductors) {
    const pl = players[cond.playerId];
    if (!pl) continue;
    let ox = R * 0.38;
    let oy = R * 0.30;
    let badgeR = R * 0.24;
    if (cond.featureType === 'track') {
      const ep = (getRotatedGroup(tile.trackGroups[cond.groupIdx], rot).find(e => e !== 'center') as number | undefined) ?? 0;
      ox = Math.cos(EDGE_ANGLES[ep]) * R * 0.42;
      oy = Math.sin(EDGE_ANGLES[ep]) * R * 0.42;
      badgeR = R * 0.28;
    } else if (cond.featureType === 'park') {
      const ep = getRotatedGroup(tile.parkGroups[cond.groupIdx], rot)[0] as number;
      ox = Math.cos(EDGE_ANGLES[ep]) * R * 0.48;
      oy = Math.sin(EDGE_ANGLES[ep]) * R * 0.48;
      badgeR = R * 0.28;
    }
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.32)'; c.shadowBlur = 5; c.shadowOffsetY = 2;
    c.fillStyle = '#FFFDF9'; c.beginPath(); c.arc(ox, oy, badgeR, 0, Math.PI * 2); c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = pl.color; c.lineWidth = Math.max(2.4, R * 0.06); c.stroke();
    drawAnimal(c, pl.animal, ox, oy + badgeR * 0.12, badgeR * 0.76);
    c.restore();
  }
  c.restore();
}

export function renderMiniTileCanvas(tile: TileInstance, size = 56): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size * 2;
  c.height = size * 2;
  c.style.width = `${size}px`;
  c.style.height = `${size}px`;
  const cx = c.getContext('2d')!;
  cx.scale(2, 2);
  drawTile(cx, tile, 0, size / 2, size / 2, size * 0.44, 1);
  return c;
}

export function samplePolyline(pts: Array<{ x: number; y: number }>, t: number) {
  if (pts.length < 2) return { x: pts[0]?.x || 0, y: pts[0]?.y || 0, angle: 0 };
  const segs = pts.length - 1;
  const scaled = Math.max(0, Math.min(segs - 0.0001, t * segs));
  const i = Math.floor(scaled);
  const localT = scaled - i;
  const a = pts[i];
  const b = pts[i + 1];
  return { x: a.x + (b.x - a.x) * localT, y: a.y + (b.y - a.y) * localT, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

export function drawLivingWorld(
  c: CanvasRenderingContext2D,
  state: GameState,
  trainRuntime: Map<string, RuntimeTrain>,
  dt: number,
  now: number,
  advance: boolean
) {
  for (const tr of state.trains) {
    let rt = trainRuntime.get(tr.id);
    if (!rt) { rt = { t: 0, dir: 1 }; trainRuntime.set(tr.id, rt); }
    if (advance) {
      rt.t += dt * (tr.speed / Math.max(1, tr.waypoints.length * 0.35)) * rt.dir;
      if (tr.isLoop) { if (rt.t >= 1) rt.t -= 1; }
      else { if (rt.t >= 1) { rt.t = 1; rt.dir = -1; } else if (rt.t <= 0) { rt.t = 0; rt.dir = 1; } }
    }
    for (let car = 0; car < 2; car++) {
      const offset = car * (0.14 / Math.max(1, tr.waypoints.length * 0.25)) * rt.dir;
      let ct = rt.t - offset;
      ct = tr.isLoop ? (ct + 1) % 1 : Math.max(0, Math.min(1, ct));
      const pos = samplePolyline(tr.waypoints, ct);
      c.save(); c.translate(pos.x, pos.y); c.rotate(pos.angle + (rt.dir < 0 ? Math.PI : 0));
      c.fillStyle = tr.color; c.beginPath(); c.roundRect(-15, -10, 30, 20, 7); c.fill();
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 2; c.stroke();
      if (car === 0) { c.fillStyle = '#FFE57F'; c.beginPath(); c.arc(13, 0, 2.8, 0, Math.PI * 2); c.fill(); }
      c.rotate(-(pos.angle + (rt.dir < 0 ? Math.PI : 0)));
      c.fillStyle = '#FFFDF9'; c.beginPath(); c.arc(0, 0, 10.5, 0, Math.PI * 2); c.fill();
      drawAnimal(c, tr.passengers[car], 0, 1, 8.8);
      c.restore();
    }
  }

  const sec = now * 0.001;
  for (const pa of state.parkAnims) {
    pa.critters.forEach((cr, idx) => {
      const ct = (sec * (cr.speed / Math.max(1, pa.spots.length * 0.6)) + idx * 0.5) % 1;
      let x: number;
      let y: number;
      if (pa.spots.length === 1) {
        const ang = sec * 1.4 + ct * Math.PI * 2;
        x = pa.spots[0].x + Math.cos(ang) * 9;
        y = pa.spots[0].y + Math.sin(ang) * 6;
      } else {
        const pos = samplePolyline([...pa.spots, pa.spots[0]], ct);
        x = pos.x; y = pos.y;
      }
      const hop = Math.abs(Math.sin(now * 0.007 + idx * 4)) * 5;
      c.save(); c.fillStyle = '#FFFDF9'; c.beginPath(); c.arc(x, y - hop, 10, 0, Math.PI * 2); c.fill();
      c.strokeStyle = cr.color; c.lineWidth = 2; c.stroke();
      drawAnimal(c, cr.animal, x, y - hop + 1, 8.2); c.restore();
    });
    const a0 = pa.spots[0];
    c.save(); c.font = '12px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('🦋', a0.x + Math.cos(sec * 2.1) * 18, a0.y + Math.sin(sec * 3.2) * 12 - 10); c.restore();
  }

  for (const la of state.landmarkAnims) {
    const pulse = 1 + 0.1 * Math.sin(now * 0.005);
    c.save();
    c.strokeStyle = 'rgba(255, 215, 79, 0.78)'; c.lineWidth = 3; c.setLineDash([5, 4]);
    c.beginPath(); c.arc(la.x, la.y, HEX_R * 0.44 * pulse, sec, sec + Math.PI * 2); c.stroke(); c.setLineDash([]);
    for (let i = 0; i < 3; i++) {
      const a = sec * 1.4 + (i * Math.PI * 2) / 3;
      c.font = '11px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('✨', la.x + Math.cos(a) * HEX_R * 0.52, la.y + Math.sin(a) * HEX_R * 0.52);
    }
    const cx = la.x + Math.cos(sec * 1.6) * HEX_R * 0.54;
    const cy = la.y + Math.sin(sec * 1.6) * HEX_R * 0.54 - Math.abs(Math.sin(now * 0.008)) * 4;
    c.fillStyle = '#FFFDF9'; c.beginPath(); c.arc(cx, cy, 10.5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = la.color; c.lineWidth = 2.2; c.stroke();
    drawAnimal(c, la.animal, cx, cy + 1, 8.5);
    c.restore();
  }
}

export function drawConductorPins(c: CanvasRenderingContext2D, state: GameState, hoveredIdx: number, now: number) {
  if (state.phase !== 'conductor' || !state.lastPlacedKey) return;
  const cell = state.board[state.lastPlacedKey];
  const p = state.players[state.currentPlayer];
  if (!cell || !p || p.isBot) return;
  const px = hexToPixel(cell.q, cell.r);
  const pulse = 1 + 0.12 * Math.sin(now * 0.009);
  drawHexPath(c, px.x, px.y, HEX_R + 1);
  c.strokeStyle = p.color; c.lineWidth = 3.5; c.stroke();
  getConductorOptions(state, state.lastPlacedKey).forEach((opt, i) => {
    const { ox, oy } = getFeatureOffset(cell, opt.featureType, opt.groupIdx, HEX_R);
    const isHov = hoveredIdx === i;
    const bx = px.x + ox;
    const by = px.y + oy;
    const rad = (isHov ? 16 : 13) * pulse;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = 6;
    c.fillStyle = isHov ? p.color : '#FFFDF9';
    c.beginPath(); c.arc(bx, by, rad, 0, Math.PI * 2); c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = isHov ? '#FFFFFF' : p.color; c.lineWidth = 3; c.stroke();
    c.fillStyle = isHov ? '#FFFFFF' : '#1E293B';
    c.font = `bold ${isHov ? 15 : 13}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(opt.pinNum), bx, by + 0.5);
    c.restore();
  });
}

function drawHeart(c: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  c.save(); c.translate(x, y); c.fillStyle = color; c.beginPath();
  c.moveTo(0, size * 0.35);
  c.bezierCurveTo(-size * 0.6, -size * 0.25, -size * 0.9, size * 0.3, 0, size * 0.95);
  c.bezierCurveTo(size * 0.9, size * 0.3, size * 0.6, -size * 0.25, 0, size * 0.35);
  c.fill(); c.restore();
}

function drawCrown(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.save(); c.translate(x, y); c.fillStyle = '#FFD166'; c.strokeStyle = '#D97706'; c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-s, s * 0.4); c.lineTo(-s * 1.15, -s * 0.55); c.lineTo(-s * 0.4, 0);
  c.lineTo(0, -s * 0.85); c.lineTo(s * 0.4, 0); c.lineTo(s * 1.15, -s * 0.55); c.lineTo(s, s * 0.4);
  c.closePath(); c.fill(); c.stroke(); c.restore();
}

function drawConductorCap(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  c.save(); c.translate(x, y); c.fillStyle = color; c.strokeStyle = '#FFFFFF'; c.lineWidth = 2;
  c.beginPath(); c.roundRect(-s, -s * 0.55, s * 2, s * 0.85, s * 0.35); c.fill(); c.stroke();
  c.fillStyle = '#1E293B'; c.beginPath(); c.roundRect(-s * 0.8, s * 0.15, s * 1.85, s * 0.3, s * 0.15); c.fill();
  c.fillStyle = '#FFE066'; c.beginPath(); c.arc(0, -s * 0.12, s * 0.22, 0, Math.PI * 2); c.fill();
  c.restore();
}

function drawConfetti(c: CanvasRenderingContext2D, confetti: ConfettiPiece[], w: number, h: number, dt: number) {
  for (const cf of confetti) {
    cf.x += cf.vx * dt; cf.y += cf.vy * dt; cf.rot += cf.vrot * dt;
    if (cf.y > 1.08) { cf.y = -0.05; cf.x = Math.random(); }
    const cx = cf.x * w;
    const cy = cf.y * h;
    if (cf.shape === 'heart') drawHeart(c, cx, cy, cf.size, cf.color);
    else {
      c.save(); c.translate(cx, cy); c.rotate(cf.rot); c.fillStyle = cf.color;
      if (cf.shape === 'circle') { c.beginPath(); c.arc(0, 0, cf.size * 0.45, 0, Math.PI * 2); c.fill(); }
      else c.fillRect(-cf.size * 0.5, -cf.size * 0.28, cf.size, cf.size * 0.56);
      c.restore();
    }
  }
}

export function drawCelebrationOverlay(c: CanvasRenderingContext2D, cel: ActiveCelebration, w: number, h: number, dt: number) {
  const progress = cel.elapsed / cel.duration;
  const alpha = Math.min(Math.min(1, cel.elapsed / 0.25), Math.min(1, (cel.duration - cel.elapsed) / 0.35));
  const bounce = Math.abs(Math.sin(cel.elapsed * 7.5));
  const scale = Math.min(1.15, w / 720);

  c.save(); c.globalAlpha = alpha;
  c.fillStyle = 'rgba(14, 20, 32, 0.78)'; c.fillRect(0, 0, w, h);
  drawConfetti(c, cel.confetti, w, h, dt);

  if (cel.kind === 'track') {
    const trainY = h * 0.60;
    c.fillStyle = '#334155'; c.fillRect(0, trainY + 48 * scale, w, 10 * scale);
    c.fillStyle = '#94A3B8'; c.fillRect(0, trainY + 46 * scale, w, 4 * scale);
    const tx = -240 * scale + (w + 480 * scale) * progress;
    c.save(); c.translate(tx, trainY + Math.sin(cel.elapsed * 16) * 3); c.scale(scale, scale);
    c.fillStyle = '#1E293B'; c.fillRect(-175, 16, 20, 8); c.fillRect(-38, 16, 20, 8);
    for (const car of [
      { x: -240, animal: cel.friends[1], isLoco: false },
      { x: -105, animal: cel.friends[0], isLoco: false },
      { x: 38, animal: cel.mainAnimal, isLoco: true }
    ]) {
      c.save(); c.translate(car.x, 0);
      if (car.isLoco) {
        c.fillStyle = '#334155'; c.beginPath(); c.roundRect(22, -74, 24, 34, 6); c.fill();
        for (let pf = 0; pf < 3; pf++) {
          const ph = (cel.elapsed * 2.2 + pf * 0.33) % 1;
          c.globalAlpha = alpha * (1 - ph) * 0.9; c.fillStyle = '#FFFFFF';
          c.beginPath(); c.arc(34 - ph * 55, -86 - ph * 42, 10 + ph * 12, 0, Math.PI * 2); c.fill();
        }
        c.globalAlpha = alpha;
      }
      c.fillStyle = cel.color; c.beginPath(); c.roundRect(-60, -48, car.isLoco ? 132 : 120, 86, 18); c.fill();
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 4; c.stroke();
      c.fillStyle = '#FFF7E8'; c.fillRect(-56, 16, car.isLoco ? 124 : 112, 10);
      c.fillStyle = '#FFFDF9'; c.beginPath(); c.roundRect(-42, -36, 84, 48, 14); c.fill();
      const hb = Math.sin(cel.elapsed * 10 + car.x) * 3;
      drawAnimal(c, car.animal, 0, -6 + hb, 25);
      if (car.isLoco) {
        drawConductorCap(c, 0, -34 + hb, 18, '#1E3A8A');
        c.fillStyle = '#FFE57F'; c.beginPath(); c.arc(70, 6, 8, 0, Math.PI * 2); c.fill();
      }
      for (const wx of [-32, 32]) {
        c.save(); c.translate(wx, 42); c.rotate(cel.elapsed * 10);
        c.fillStyle = '#1E293B'; c.beginPath(); c.arc(0, 0, 15, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#CBD5E1'; c.lineWidth = 3; c.stroke();
        c.beginPath(); c.moveTo(-9, 0); c.lineTo(9, 0); c.moveTo(0, -9); c.lineTo(0, 9); c.stroke();
        c.restore();
      }
      c.restore();
    }
    c.restore();
  } else {
    c.save(); c.translate(w / 2, h * 0.62); c.scale(scale, scale);
    if (cel.kind === 'park') {
      c.fillStyle = '#4ADE80'; c.beginPath(); c.ellipse(0, 72, 260, 75, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 4; c.stroke();
      for (const fx of [-160, -90, 95, 165]) { c.font = '24px sans-serif'; c.textAlign = 'center'; c.fillText('🌸', fx, 54 + Math.sin(cel.elapsed * 5 + fx) * 3); }
    } else if (cel.kind === 'landmark') {
      c.font = '88px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(cel.landmarkIcon || '🎡', 0, -62);
    }
    const fy = 12 - Math.abs(Math.sin(cel.elapsed * 6.5 + 1.2)) * 18;
    for (const [fx, fa] of [[-145, cel.friends[0]], [145, cel.friends[1]]] as const) {
      c.fillStyle = '#FFFDF9'; c.beginPath(); c.arc(fx, fy, 44, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 4; c.stroke();
      drawAnimal(c, fa, fx, fy + 4, 34);
    }
    const hy = -12 - bounce * 26;
    c.fillStyle = '#FFFDF9'; c.beginPath(); c.arc(0, hy, 64, 0, Math.PI * 2); c.fill();
    c.strokeStyle = cel.color; c.lineWidth = 7; c.stroke();
    drawAnimal(c, cel.mainAnimal, 0, hy + 6, 48);
    drawHeart(c, 58, hy - 46 - bounce * 8, 18, '#FF6B8B');
    drawHeart(c, -62, hy - 38 - bounce * 6, 14, '#FF9AA2');
    c.restore();
  }

  const bw = Math.min(w - 32, 540);
  const bx = (w - bw) / 2;
  const by = Math.max(20, h * 0.08);
  c.fillStyle = '#FFFDF9'; c.beginPath(); c.roundRect(bx, by, bw, 78, 22); c.fill();
  c.strokeStyle = cel.color; c.lineWidth = 4; c.stroke();
  c.fillStyle = '#1E293B'; c.font = `bold ${w < 600 ? 17 : 24}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(cel.title, w / 2, by + 29);
  c.fillStyle = cel.color; c.font = `bold ${w < 600 ? 14 : 18}px sans-serif`;
  c.fillText(cel.subtitle, w / 2, by + 57);
  c.restore();
}

export function drawVictoryScreen(
  c: CanvasRenderingContext2D,
  state: GameState,
  confetti: ConfettiPiece[],
  w: number,
  h: number,
  t: number,
  dt: number
) {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  const champ = sorted[0];
  if (!champ) return;
  const bounce = Math.abs(Math.sin(t * 5.2));
  const scale = Math.min(1.15, w / 720);

  c.save();
  c.fillStyle = 'rgba(13, 19, 31, 0.90)';
  c.fillRect(0, 0, w, h);

  const grad = c.createRadialGradient(w / 2, h * 0.34, 20, w / 2, h * 0.34, Math.min(w, h) * 0.6);
  grad.addColorStop(0, 'rgba(255, 226, 125, 0.25)');
  grad.addColorStop(1, 'rgba(255, 226, 125, 0)');
  c.fillStyle = grad; c.fillRect(0, 0, w, h);
  drawConfetti(c, confetti, w, h, dt);

  c.fillStyle = '#FFFDF9';
  c.font = `bold ${w < 600 ? 22 : 32}px sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(`🏆 ${champ.name} Wins Critter Metro! 🏆`, w / 2, 42);

  c.save();
  c.translate(w / 2, h * 0.32);
  c.scale(scale, scale);
  sorted.slice(1).forEach((pl, i) => {
    const sx = i === 0 ? -160 : i === 1 ? 160 : -260;
    const sy = 18 - Math.abs(Math.sin(t * 4.5 + i + 1)) * 12;
    c.fillStyle = '#FFFDF9'; c.beginPath(); c.arc(sx, sy, 38, 0, Math.PI * 2); c.fill();
    c.strokeStyle = pl.color; c.lineWidth = 4; c.stroke();
    drawAnimal(c, pl.animal, sx, sy + 4, 28);
  });
  const hy = -4 - bounce * 18;
  c.fillStyle = '#FFFDF9'; c.beginPath(); c.arc(0, hy, 56, 0, Math.PI * 2); c.fill();
  c.strokeStyle = champ.color; c.lineWidth = 6; c.stroke();
  drawAnimal(c, champ.animal, 0, hy + 5, 42);
  drawCrown(c, 0, hy - 52, 24);
  drawHeart(c, 56, hy - 38 - bounce * 6, 14, '#FF6B8B');
  drawHeart(c, -58, hy - 34 - bounce * 5, 12, '#FFE66D');
  c.restore();

  const cardW = Math.min(w - 48, 600);
  const startX = (w - cardW) / 2;
  let y = h * 0.48;
  const rowH = Math.min(58, (h * 0.38) / sorted.length - 8);

  sorted.forEach((pl, idx) => {
    c.fillStyle = 'rgba(255, 253, 249, 0.96)';
    c.beginPath(); c.roundRect(startX, y, cardW, rowH, 14); c.fill();
    c.strokeStyle = idx === 0 ? '#F59E0B' : pl.color;
    c.lineWidth = idx === 0 ? 3.5 : 2;
    c.stroke();

    drawAnimal(c, pl.animal, startX + 30, y + rowH / 2 + 2, Math.min(18, rowH * 0.34));

    c.fillStyle = '#1E293B';
    c.font = 'bold 16px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(`${idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'} ${pl.name}`, startX + 58, y + rowH * 0.35);

    const mTxt = pl.missionIds
      .map(id => {
        const m = getMissionById(id);
        return m ? `${isMissionCompleted(id, pl.stats) ? '✅' : '❌'} ${m.title}` : '';
      })
      .filter(Boolean)
      .join('  ·  ');
    c.fillStyle = '#64748B';
    c.font = '13px sans-serif';
    c.fillText(mTxt, startX + 58, y + rowH * 0.72);

    c.fillStyle = pl.color;
    c.font = 'bold 20px sans-serif'; c.textAlign = 'right';
    c.fillText(`${pl.score} pts`, startX + cardW - 18, y + rowH / 2);
    y += rowH + 10;
  });
  c.restore();
}
