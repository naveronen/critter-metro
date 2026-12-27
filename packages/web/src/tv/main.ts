import QRCode from 'qrcode';
import {
  addBotToLobby,
  confirmPlacement,
  createLobbyState,
  executeBotTurn,
  getSelectedTile,
  HEX_R,
  hexToPixel,
  joinLobby,
  placeConductor,
  redrawHand,
  rotatePreview,
  selectTile,
  setClientConnected,
  setPreview,
  startGame,
  TILE_TEMPLATES,
  type GameState,
  type TileInstance
} from '@critter-metro/engine';
import {
  drawAnimal,
  drawCelebrationOverlay,
  drawConductorPins,
  drawHexPath,
  drawLivingWorld,
  drawTile,
  drawVictoryScreen,
  makeConfetti,
  renderMiniTileCanvas,
  THEME,
  type ActiveCelebration,
  type ConfettiPiece,
  type RuntimePopup,
  type RuntimeTrain
} from '../shared/renderer.js';
import type { PhoneAction, WireMessage } from '../shared/protocol.js';
import { ensureAudio, isSoundEnabled, setSoundEnabled, SFX } from '../shared/sfx.js';

const tvCanvas = document.getElementById('tvCanvas') as HTMLCanvasElement;
const tvCtx = tvCanvas.getContext('2d')!;
const qrCanvas = document.getElementById('qrCanvas') as HTMLCanvasElement;

let state: GameState = createLobbyState();
let hoveredConductorIdx = -1;
let ws: WebSocket | null = null;
let botTimer: number | null = null;

// Visual runtime state
const tvCam = { x: 0, y: 0, zoom: 1 };
const trainRuntime = new Map<string, RuntimeTrain>();
const celebrationQueue: ActiveCelebration[] = [];
let activeCelebration: ActiveCelebration | null = null;
const runtimePopups: RuntimePopup[] = [];
let victoryConfetti: ConfettiPiece[] = [];
let victoryTime = 0;
let lastCelebrationSeq = 0;
let lastPopupSeq = 0;
let lastToastSeq = 0;
let toastTimer: number | null = null;

// Pre-rendered mini tile template canvases for the right sidebar (built once!)
const deckTileElements = new Map<string, { item: HTMLElement; badge: HTMLElement }>();

function initDeckSidebar() {
  const grid = document.getElementById('deckBreakdown')!;
  grid.innerHTML = '';
  deckTileElements.clear();
  for (const tpl of TILE_TEMPLATES) {
    const { count, ...rest } = tpl;
    const dummyTile: TileInstance = { ...rest, uid: 0 };
    const item = document.createElement('div');
    item.className = 'deck-tile-item';
    item.title = tpl.name;
    item.appendChild(renderMiniTileCanvas(dummyTile, 54));
    const badge = document.createElement('span');
    badge.className = 'deck-count-badge';
    badge.textContent = `×${count}`;
    item.appendChild(badge);
    grid.appendChild(item);
    deckTileElements.set(tpl.id, { item, badge });
  }
}

function showToast(text: string) {
  const el = document.getElementById('toast')!;
  el.textContent = text;
  el.style.opacity = '1';
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.style.opacity = '0'; }, 2600);
}

function broadcastState() {
  if (ws && ws.readyState === WebSocket.OPEN) {
    const msg: WireMessage = { type: 'state', state, hoveredConductorIdx };
    ws.send(JSON.stringify(msg));
  }
}

function processNewEvents() {
  for (const c of state.celebrations) {
    if (c.seq > lastCelebrationSeq) {
      lastCelebrationSeq = c.seq;
      if (c.kind === 'track') SFX.trainComplete();
      else if (c.kind === 'park') SFX.parkComplete();
      else SFX.landmarkComplete();
      celebrationQueue.push({ ...c, elapsed: 0, duration: 2.6, confetti: makeConfetti(54) });
    }
  }
  for (const pop of state.popups) {
    if (pop.seq > lastPopupSeq) {
      lastPopupSeq = pop.seq;
      runtimePopups.push({ x: pop.x, y: pop.y, text: pop.text, color: pop.color, life: 1.0 });
    }
  }
  if (state.toast && state.toast.seq > lastToastSeq) {
    lastToastSeq = state.toast.seq;
    showToast(state.toast.text);
  }
  if (state.phase === 'gameover' && victoryConfetti.length === 0) {
    victoryConfetti = makeConfetti(75);
    victoryTime = 0;
    SFX.victory();
  }
}

function scheduleBotIfNeeded() {
  if (botTimer) { window.clearTimeout(botTimer); botTimer = null; }
  if (state.phase === 'place' || state.phase === 'conductor') {
    const cur = state.players[state.currentPlayer];
    if (cur && cur.isBot) {
      botTimer = window.setTimeout(() => {
        executeBotTurn(state);
        SFX.place();
        processNewEvents();
        updateTVUI();
        broadcastState();
        scheduleBotIfNeeded();
      }, 750);
    }
  }
}

function handlePhoneAction(clientId: string, action: PhoneAction) {
  ensureAudio();
  if (action.type === 'join') {
    joinLobby(state, clientId, action.name, action.animal);
    SFX.tap();
  } else if (action.type === 'addBot') {
    addBotToLobby(state);
    SFX.tap();
  } else if (action.type === 'startGame') {
    victoryConfetti = [];
    startGame(state);
    SFX.conductor();
  } else if (action.type === 'playAgain') {
    const existingLobby = state.players.map(p => ({
      clientId: p.clientId,
      name: p.name,
      animal: p.animal,
      color: p.color,
      soft: p.soft,
      isBot: p.isBot,
      connected: p.connected
    }));
    state = createLobbyState();
    state.lobbyPlayers = existingLobby;
    victoryConfetti = [];
    startGame(state);
    SFX.conductor();
  } else {
    const active = state.players[state.currentPlayer];
    if (!active || active.isBot || active.clientId !== clientId) return;

    if (action.type === 'selectTile') {
      selectTile(state, action.idx);
      SFX.tap();
    } else if (action.type === 'redrawHand') {
      redrawHand(state);
      SFX.rotate();
    } else if (action.type === 'preview') {
      setPreview(state, action.q, action.r, action.rot);
      SFX.tap();
    } else if (action.type === 'rotate') {
      rotatePreview(state, action.delta ?? 1);
      SFX.rotate();
    } else if (action.type === 'confirmPlace') {
      confirmPlacement(state);
      hoveredConductorIdx = state.phase === 'conductor' ? 0 : -1;
      SFX.place();
    } else if (action.type === 'hoverConductor') {
      hoveredConductorIdx = action.index;
    } else if (action.type === 'placeConductor') {
      hoveredConductorIdx = -1;
      placeConductor(state, action.optionIndex);
      if (action.optionIndex !== null) SFX.conductor();
      else SFX.tap();
    }
  }

  processNewEvents();
  updateTVUI();
  broadcastState();
  scheduleBotIfNeeded();
}

function connectWS() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}/ws?role=tv`);
  ws.onopen = () => broadcastState();
  ws.onmessage = ev => {
    try {
      const msg = JSON.parse(ev.data) as WireMessage;
      if (msg.type === 'action') {
        handlePhoneAction(msg.clientId, msg.action);
      } else if (msg.type === 'clientDisconnected') {
        setClientConnected(state, msg.clientId, false);
        updateTVUI();
        broadcastState();
      }
    } catch {
      // ignore malformed messages
    }
  };
  ws.onclose = () => {
    window.setTimeout(connectWS, 1500);
  };
}

async function loadJoinInfo() {
  try {
    const res = await fetch('/api/info');
    const data = (await res.json()) as { joinUrl: string };
    document.getElementById('joinUrlText')!.textContent = data.joinUrl;
    await QRCode.toCanvas(qrCanvas, data.joinUrl, { width: 240, margin: 1, color: { dark: '#1E293B', light: '#FFFDF9' } });
  } catch {
    const fallback = `${location.origin}/phone.html`;
    document.getElementById('joinUrlText')!.textContent = fallback;
    await QRCode.toCanvas(qrCanvas, fallback, { width: 240, margin: 1 });
  }
}

function updateTVUI() {
  const isLobby = state.phase === 'lobby';
  document.getElementById('lobbyOverlay')!.classList.toggle('hidden', !isLobby);
  document.getElementById('deckSidebar')!.classList.toggle('hidden', isLobby);
  document.getElementById('tvPlayAgainBtn')!.classList.toggle('hidden', state.phase !== 'gameover');

  document.getElementById('turnsLeftCount')!.textContent = isLobby ? '—' : String(state.turnsLeft);

  const cur = state.players[state.currentPlayer];
  const statusEl = document.getElementById('tvStatus')!;
  statusEl.classList.toggle('hidden', isLobby || state.phase === 'gameover');
  if (state.phase === 'place' && cur) statusEl.textContent = `${cur.name}'s turn — placing a tile`;
  else if (state.phase === 'conductor' && cur) statusEl.textContent = `${cur.name} — choosing a conductor`;

  // Lobby Players
  if (isLobby) {
    const lpWrap = document.getElementById('lobbyPlayers')!;
    lpWrap.innerHTML = '';
    if (state.lobbyPlayers.length === 0) {
      lpWrap.innerHTML = `<div style="color:#94A3B8;font-size:16px">Waiting for players to scan the QR code...</div>`;
    } else {
      for (const lp of state.lobbyPlayers) {
        const row = document.createElement('div');
        row.className = 'lobby-player';
        row.style.borderColor = lp.color;
        const left = document.createElement('div');
        left.style.display = 'flex';
        left.style.alignItems = 'center';
        left.style.gap = '12px';
        const av = document.createElement('canvas');
        av.width = 56; av.height = 56; av.style.width = '28px'; av.style.height = '28px';
        const ac = av.getContext('2d')!; ac.scale(2, 2);
        drawAnimal(ac, lp.animal, 14, 15, 11);
        left.appendChild(av);
        const nm = document.createElement('span');
        nm.textContent = lp.name;
        left.appendChild(nm);
        row.appendChild(left);
        const badge = document.createElement('span');
        badge.style.fontSize = '14px';
        badge.style.color = lp.connected ? '#34D399' : '#F87171';
        badge.textContent = lp.isBot ? '🤖 Bot' : lp.connected ? '● Connected' : '○ Reconnecting';
        row.appendChild(badge);
        lpWrap.appendChild(row);
      }
    }
    (document.getElementById('startBtn') as HTMLButtonElement).disabled = state.lobbyPlayers.length === 0;
  }

  // Score Strip (compact single-row for up to 4 players!)
  const strip = document.getElementById('scoreStrip')!;
  strip.innerHTML = '';
  for (const pl of state.players) {
    const active = pl.id === state.currentPlayer && state.phase !== 'gameover';
    const card = document.createElement('div');
    card.className = 'score-card';
    card.style.borderColor = active ? pl.color : '#2A384F';
    card.style.background = active ? pl.soft : '#1E293B';
    const icon = document.createElement('canvas');
    icon.width = 44; icon.height = 44; icon.style.width = '22px'; icon.style.height = '22px';
    const ic = icon.getContext('2d')!; ic.scale(2, 2);
    drawAnimal(ic, pl.animal, 11, 12, 9);
    card.appendChild(icon);
    const info = document.createElement('span');
    info.innerHTML = `<strong>${pl.name}</strong>: <strong>${pl.score}</strong> <span style="margin-left:4px;padding:1px 6px;border-radius:7px;background:#0F172A;font-size:12px">🐾${pl.conductors}/6</span>`;
    card.appendChild(info);
    strip.appendChild(card);
  }

  // Update Right Sidebar Deck Remaining Counts (real mini hex thumbnails!)
  const counts = new Map<string, number>();
  for (const t of state.deck) counts.set(t.id, (counts.get(t.id) || 0) + 1);
  document.getElementById('deckTotalCount')!.textContent = String(state.deck.length);
  for (const tpl of TILE_TEMPLATES) {
    const entry = deckTileElements.get(tpl.id);
    if (!entry) continue;
    const left = counts.get(tpl.id) || 0;
    entry.badge.textContent = `×${left}`;
    entry.item.classList.toggle('empty', left === 0);
  }
}

// Uncapped auto-framing camera: ALWAYS keeps 100% of every placed tile inside the TV screen!
function updateTVAutoCamera(w: number, h: number) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const includeHex = (q: number, r: number) => {
    const px = hexToPixel(q, r);
    minX = Math.min(minX, px.x - HEX_R * 1.15);
    maxX = Math.max(maxX, px.x + HEX_R * 1.15);
    minY = Math.min(minY, px.y - HEX_R * 1.15);
    maxY = Math.max(maxY, px.y + HEX_R * 1.15);
  };

  for (const cell of Object.values(state.board)) includeHex(cell.q, cell.r);
  if (state.preview) includeHex(state.preview.q, state.preview.r);

  if (!Number.isFinite(minX)) {
    minX = -HEX_R * 2; maxX = HEX_R * 2; minY = -HEX_R * 2; maxY = HEX_R * 2;
  }

  const padX = 48;
  const padY = 48;
  const spanX = Math.max(HEX_R * 3.5, maxX - minX);
  const spanY = Math.max(HEX_R * 3.5, maxY - minY);
  const targetZoom = Math.min(
    1.25,
    Math.max(0.14, Math.min((w - padX) / spanX, (h - padY) / spanY))
  );
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  tvCam.zoom += (targetZoom - tvCam.zoom) * 0.12;
  tvCam.x += (-cx * tvCam.zoom - tvCam.x) * 0.12;
  tvCam.y += (-cy * tvCam.zoom - tvCam.y) * 0.12;
}

let lastTime = performance.now();
function renderLoop(now: number) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const dpr = window.devicePixelRatio || 1;
  const rect = tvCanvas.getBoundingClientRect();
  if (tvCanvas.width !== Math.round(rect.width * dpr) || tvCanvas.height !== Math.round(rect.height * dpr)) {
    tvCanvas.width = Math.round(rect.width * dpr);
    tvCanvas.height = Math.round(rect.height * dpr);
  }

  tvCtx.save();
  tvCtx.scale(dpr, dpr);
  tvCtx.fillStyle = THEME.bg;
  tvCtx.fillRect(0, 0, rect.width, rect.height);

  if (state.phase !== 'lobby') {
    updateTVAutoCamera(rect.width, rect.height);
    tvCtx.save();
    tvCtx.translate(rect.width / 2 + tvCam.x, rect.height / 2 + tvCam.y);
    tvCtx.scale(tvCam.zoom, tvCam.zoom);

    for (const cell of Object.values(state.board)) {
      const px = hexToPixel(cell.q, cell.r);
      drawTile(tvCtx, cell.tile, cell.rot, px.x, px.y, HEX_R, 1, cell.conductors, state.players);
    }

    if (state.phase === 'place' && state.preview) {
      const p = state.players[state.currentPlayer];
      const selTile = getSelectedTile(state);
      if (selTile) {
        const px = hexToPixel(state.preview.q, state.preview.r);
        drawTile(tvCtx, selTile, state.preview.rot, px.x, px.y, HEX_R, 0.88);
        drawHexPath(tvCtx, px.x, px.y, HEX_R);
        tvCtx.strokeStyle = p.color; tvCtx.lineWidth = 3.5; tvCtx.stroke();
      }
    }

    drawLivingWorld(tvCtx, state, trainRuntime, dt, now, true);
    drawConductorPins(tvCtx, state, hoveredConductorIdx, now);

    for (let i = runtimePopups.length - 1; i >= 0; i--) {
      const pop = runtimePopups[i];
      pop.y -= dt * 28; pop.life -= dt * 0.55;
      if (pop.life <= 0) { runtimePopups.splice(i, 1); continue; }
      tvCtx.save(); tvCtx.globalAlpha = Math.min(1, pop.life * 1.4);
      tvCtx.font = 'bold 16px sans-serif'; tvCtx.textAlign = 'center';
      tvCtx.fillStyle = '#00000088'; tvCtx.fillText(pop.text, pop.x + 1, pop.y + 1);
      tvCtx.fillStyle = pop.color; tvCtx.fillText(pop.text, pop.x, pop.y);
      tvCtx.restore();
    }
    tvCtx.restore();

    if (state.phase === 'gameover') {
      victoryTime += dt;
      drawVictoryScreen(tvCtx, state, victoryConfetti, rect.width, rect.height, victoryTime, dt);
    } else {
      if (!activeCelebration && celebrationQueue.length > 0) activeCelebration = celebrationQueue.shift()!;
      if (activeCelebration) {
        activeCelebration.elapsed += dt;
        if (activeCelebration.elapsed >= activeCelebration.duration) activeCelebration = null;
        else drawCelebrationOverlay(tvCtx, activeCelebration, rect.width, rect.height, dt);
      }
    }
  }
  tvCtx.restore();
  requestAnimationFrame(renderLoop);
}

// TV Remote / Button Handlers
document.getElementById('startBtn')!.onclick = () => handlePhoneAction('tv-host', { type: 'startGame' });
document.getElementById('addBotBtn')!.onclick = () => handlePhoneAction('tv-host', { type: 'addBot' });
document.getElementById('tvPlayAgainBtn')!.onclick = () => handlePhoneAction('tv-host', { type: 'playAgain' });
document.getElementById('soundBtn')!.onclick = () => {
  setSoundEnabled(!isSoundEnabled());
  document.getElementById('soundBtn')!.textContent = isSoundEnabled() ? '🔊 Sound On' : '🔇 Muted';
  if (isSoundEnabled()) SFX.tap();
};

initDeckSidebar();
loadJoinInfo();
connectWS();
updateTVUI();
requestAnimationFrame(renderLoop);
