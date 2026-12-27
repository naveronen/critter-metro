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
  rotatePreview,
  selectTile,
  setClientConnected,
  setPreview,
  startGame,
  TILE_TEMPLATES,
  type GameState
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
    // Turn actions require active player ownership
    const active = state.players[state.currentPlayer];
    if (!active || active.isBot || active.clientId !== clientId) return;

    if (action.type === 'selectTile') {
      selectTile(state, action.source, action.idx);
      SFX.tap();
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
  document.getElementById('gameFooter')!.classList.toggle('hidden', isLobby);
  document.getElementById('tvPlayAgainBtn')!.classList.toggle('hidden', state.phase !== 'gameover');

  document.getElementById('turnsLeftCount')!.textContent = isLobby ? '—' : String(state.turnsLeft);

  const cur = state.players[state.currentPlayer];
  const statusEl = document.getElementById('tvStatus')!;
  if (isLobby) statusEl.textContent = 'Scan the QR code with your phones to join!';
  else if (state.phase === 'place') statusEl.textContent = `${cur.name}'s turn — placing a tile from their phone`;
  else if (state.phase === 'conductor') statusEl.textContent = `${cur.name} — choosing a conductor on their phone`;
  else statusEl.textContent = 'Match Complete!';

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

  // Score Strip (with Conductors Left!)
  const strip = document.getElementById('scoreStrip')!;
  strip.innerHTML = '';
  for (const pl of state.players) {
    const active = pl.id === state.currentPlayer && state.phase !== 'gameover';
    const card = document.createElement('div');
    card.className = 'score-card';
    card.style.borderColor = active ? pl.color : '#2A384F';
    card.style.background = active ? pl.soft : '#1E293B';
    const icon = document.createElement('canvas');
    icon.width = 48; icon.height = 48; icon.style.width = '24px'; icon.style.height = '24px';
    const ic = icon.getContext('2d')!; ic.scale(2, 2);
    drawAnimal(ic, pl.animal, 12, 13, 10);
    card.appendChild(icon);
    const info = document.createElement('span');
    info.innerHTML = `<strong>${pl.name}</strong>: <strong>${pl.score}</strong> pts <span style="margin-left:6px;padding:2px 7px;border-radius:8px;background:#0F172A;font-size:13px">🐾 ${pl.conductors}/6</span>`;
    card.appendChild(info);
    strip.appendChild(card);
  }

  // Public Market Display
  const mStrip = document.getElementById('tvMarketStrip')!;
  mStrip.innerHTML = '';
  for (const tile of state.market) {
    const box = document.createElement('div');
    box.style.padding = '3px';
    box.style.borderRadius = '10px';
    box.style.background = '#233044';
    box.style.border = '1px solid #364966';
    box.appendChild(renderMiniTileCanvas(tile, 42));
    mStrip.appendChild(box);
  }

  // Deck Remaining by Tile Type
  const counts = new Map<string, number>();
  for (const t of state.deck) counts.set(t.id, (counts.get(t.id) || 0) + 1);
  const bd = document.getElementById('deckBreakdown')!;
  bd.innerHTML = '';
  for (const tpl of TILE_TEMPLATES) {
    const left = counts.get(tpl.id) || 0;
    const chip = document.createElement('span');
    chip.className = `chip${left === 0 ? ' empty' : ''}`;
    chip.textContent = `${tpl.icon} ${tpl.short}: ${left}`;
    bd.appendChild(chip);
  }
}

function updateTVAutoCamera(w: number, h: number) {
  let minX = -HEX_R * 2.2;
  let maxX = HEX_R * 2.2;
  let minY = -HEX_R * 2.2;
  let maxY = HEX_R * 2.2;
  for (const cell of Object.values(state.board)) {
    const px = hexToPixel(cell.q, cell.r);
    minX = Math.min(minX, px.x - HEX_R * 1.4); maxX = Math.max(maxX, px.x + HEX_R * 1.4);
    minY = Math.min(minY, px.y - HEX_R * 1.4); maxY = Math.max(maxY, px.y + HEX_R * 1.4);
  }
  if (state.preview) {
    const px = hexToPixel(state.preview.q, state.preview.r);
    minX = Math.min(minX, px.x - HEX_R * 1.4); maxX = Math.max(maxX, px.x + HEX_R * 1.4);
    minY = Math.min(minY, px.y - HEX_R * 1.4); maxY = Math.max(maxY, px.y + HEX_R * 1.4);
  }
  const targetZoom = Math.min(1.25, Math.max(0.45, Math.min((w - 32) / Math.max(1, maxX - minX), (h - 32) / Math.max(1, maxY - minY))));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  tvCam.zoom += (targetZoom - tvCam.zoom) * 0.1;
  tvCam.x += (-cx * tvCam.zoom - tvCam.x) * 0.1;
  tvCam.y += (-cy * tvCam.zoom - tvCam.y) * 0.1;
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

loadJoinInfo();
connectWS();
updateTVUI();
requestAnimationFrame(renderLoop);
