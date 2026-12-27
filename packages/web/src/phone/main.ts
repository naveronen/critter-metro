import {
  getConductorOptions,
  getFeatureOffset,
  getMissionById,
  getSelectedTile,
  getValidRotationsForSlot,
  getValidSlotsForTile,
  HEX_R,
  hexToPixel,
  isMissionCompleted,
  parseKey,
  pixelToHex,
  type GameState
} from '@critter-metro/engine';
import {
  drawAnimal,
  drawConductorPins,
  drawHexPath,
  drawLivingWorld,
  drawTile,
  renderMiniTileCanvas,
  THEME,
  type RuntimeTrain
} from '../shared/renderer.js';
import type { PhoneAction, WireMessage } from '../shared/protocol.js';
import { ensureAudio, SFX } from '../shared/sfx.js';

function getOrCreateClientId(): string {
  const key = 'critter_metro_client_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = 'p-' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(key, id);
  }
  return id;
}

const clientId = getOrCreateClientId();
const phoneCanvas = document.getElementById('phoneCanvas') as HTMLCanvasElement;
const phoneCtx = phoneCanvas.getContext('2d')!;

let ws: WebSocket | null = null;
let state: GameState | null = null;
let hoveredConductorIdx = -1;
let joinedName = localStorage.getItem('critter_metro_name') || '';

const phoneCam = { x: 0, y: 0, zoom: 0.72 };
const trainRuntime = new Map<string, RuntimeTrain>();
let isDragging = false;
let didDrag = false;
let dragStart = { x: 0, y: 0 };
let camStart = { x: 0, y: 0 };

if (joinedName) {
  (document.getElementById('nameInput') as HTMLInputElement).value = joinedName;
}

function sendAction(action: PhoneAction) {
  ensureAudio();
  if (ws && ws.readyState === WebSocket.OPEN) {
    const msg: WireMessage = { type: 'action', clientId, action };
    ws.send(JSON.stringify(msg));
  }
}

function connectWS() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}/ws?role=phone&clientId=${encodeURIComponent(clientId)}`);
  ws.onopen = () => {
    document.getElementById('connStatus')!.textContent = 'Connected to TV!';
    if (joinedName) sendAction({ type: 'join', name: joinedName });
  };
  ws.onmessage = ev => {
    try {
      const msg = JSON.parse(ev.data) as WireMessage;
      if (msg.type === 'state') {
        state = msg.state;
        hoveredConductorIdx = msg.hoveredConductorIdx;
        updatePhoneUI();
      }
    } catch {
      // ignore malformed
    }
  };
  ws.onclose = () => {
    document.getElementById('connStatus')!.textContent = 'Reconnecting to TV...';
    window.setTimeout(connectWS, 1500);
  };
}

function getMyPlayer() {
  return state?.players.find(p => p.clientId === clientId) || null;
}

function isMyTurn(): boolean {
  if (!state) return false;
  const active = state.players[state.currentPlayer];
  return Boolean(active && active.clientId === clientId);
}

function updatePhoneUI() {
  if (!state) return;
  const inLobby = state.lobbyPlayers.some(lp => lp.clientId === clientId);
  const me = getMyPlayer();

  const showJoin = state.phase === 'lobby' && !inLobby;
  const showLobby = state.phase === 'lobby' && inLobby;
  const showGame = state.phase !== 'lobby' && me !== null;

  document.getElementById('joinView')!.classList.toggle('hidden', !showJoin);
  document.getElementById('lobbyView')!.classList.toggle('hidden', !showLobby);
  document.getElementById('gameView')!.classList.toggle('hidden', !showGame);

  if (showLobby) {
    document.getElementById('lobbyWelcome')!.textContent = `${state.lobbyPlayers.length} player(s) in lobby. Tap Start when everyone is ready!`;
  }
  if (!showGame || !me) return;

  // Header
  const mc = (document.getElementById('myMascot') as HTMLCanvasElement).getContext('2d')!;
  mc.clearRect(0, 0, 38, 38);
  mc.fillStyle = me.soft; mc.beginPath(); mc.arc(19, 19, 19, 0, Math.PI * 2); mc.fill();
  drawAnimal(mc, me.animal, 19, 21, 13);

  const nameEl = document.getElementById('myName')!;
  nameEl.textContent = me.name;
  nameEl.style.color = me.color;
  document.getElementById('myScore')!.textContent = `${me.score} pts`;
  document.getElementById('myConductors')!.textContent = `🐾 ${me.conductors} / 6`;

  const myTurn = isMyTurn();
  const activePlayer = state.players[state.currentPlayer];
  const banner = document.getElementById('turnBanner')!;
  if (state.phase === 'gameover') banner.textContent = 'Game Over!';
  else if (!myTurn) banner.textContent = `Waiting for ${activePlayer?.name}...`;
  else if (state.phase === 'place') banner.textContent = state.preview ? 'Rotate or tap Place Tile!' : 'Your turn! Tap a glowing hex';
  else banner.textContent = 'Optional: Claim a feature!';

  document.getElementById('placePanel')!.classList.toggle('hidden', state.phase !== 'place');
  document.getElementById('conductorPanel')!.classList.toggle('hidden', !(state.phase === 'conductor' && myTurn));
  document.getElementById('overPanel')!.classList.toggle('hidden', state.phase !== 'gameover');

  // Private 3-Tile Hand
  const handGrid = document.getElementById('handGrid')!;
  handGrid.innerHTML = '';
  me.hand.forEach((tile, idx) => {
    const playable = getValidSlotsForTile(state!.board, tile).size > 0;
    const isSelected = myTurn && state!.selection.idx === idx;
    const btn = document.createElement('button');
    btn.className = `tile-btn${isSelected ? ' selected' : ''}${playable ? '' : ' disabled'}`;
    btn.appendChild(renderMiniTileCanvas(tile, 60));
    const lbl = document.createElement('span');
    lbl.textContent = tile.short;
    btn.appendChild(lbl);
    btn.onclick = () => {
      if (!myTurn || state!.phase !== 'place') return;
      SFX.tap();
      sendAction({ type: 'selectTile', idx });
    };
    handGrid.appendChild(btn);
  });

  (document.getElementById('rotateBtn') as HTMLButtonElement).disabled = !myTurn || !state.preview;
  (document.getElementById('placeBtn') as HTMLButtonElement).disabled = !myTurn || !state.preview;

  const redrawBtn = document.getElementById('redrawBtn') as HTMLButtonElement;
  const left = me.redrawsLeft ?? 0;
  redrawBtn.textContent = left > 0 ? `🎲 New Random Tiles (${left} left)` : '🎲 No Redraws Left';
  redrawBtn.disabled = !myTurn || state.phase !== 'place' || left <= 0 || state.deck.length === 0;

  // Conductors
  if (state.phase === 'conductor' && myTurn && state.lastPlacedKey) {
    const list = document.getElementById('conductorList')!;
    list.innerHTML = '';
    const opts = getConductorOptions(state, state.lastPlacedKey);
    opts.forEach((opt, i) => {
      const b = document.createElement('button');
      b.className = 'cond-btn';
      b.innerHTML = `<span class="badge" style="background:${me.color}">${opt.pinNum}</span><span>${opt.label}</span>`;
      b.onclick = () => { SFX.conductor(); sendAction({ type: 'placeConductor', optionIndex: i }); };
      list.appendChild(b);
    });
    const skip = document.createElement('button');
    skip.className = 'btn secondary';
    skip.textContent = 'Skip (keep conductor)';
    skip.onclick = () => { SFX.tap(); sendAction({ type: 'placeConductor', optionIndex: null }); };
    list.appendChild(skip);
  }

  // Private Secret Missions
  const mBox = document.getElementById('missionsBox')!;
  mBox.innerHTML = '';
  for (const mid of me.missionIds) {
    const m = getMissionById(mid);
    if (!m) continue;
    const done = isMissionCompleted(mid, me.stats);
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'space-between';
    row.style.alignItems = 'center';
    row.style.padding = '8px 10px';
    row.style.borderRadius = '10px';
    row.style.background = '#0F1724';
    row.style.fontSize = '13px';
    row.innerHTML = `<div><div style="font-weight:700">${done ? '✅ ' : ''}${m.title}</div><div class="muted" style="font-size:12px">${m.desc}</div></div><strong style="color:#63B8FF">+${m.pts}</strong>`;
    mBox.appendChild(row);
  }
}

function phoneScreenToWorld(clientX: number, clientY: number) {
  const rect = phoneCanvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - rect.width / 2 - phoneCam.x) / phoneCam.zoom,
    y: (clientY - rect.top - rect.height / 2 - phoneCam.y) / phoneCam.zoom
  };
}

phoneCanvas.addEventListener('pointerdown', e => {
  ensureAudio();
  isDragging = true;
  didDrag = false;
  dragStart = { x: e.clientX, y: e.clientY };
  camStart = { x: phoneCam.x, y: phoneCam.y };
  phoneCanvas.setPointerCapture(e.pointerId);
});

phoneCanvas.addEventListener('pointermove', e => {
  if (!isDragging) return;
  const dx = e.clientX - dragStart.x;
  const dy = e.clientY - dragStart.y;
  if (Math.hypot(dx, dy) > 6) didDrag = true;
  if (didDrag) { phoneCam.x = camStart.x + dx; phoneCam.y = camStart.y + dy; }
});

phoneCanvas.addEventListener('pointerup', e => {
  isDragging = false;
  if (didDrag || !state || !isMyTurn()) return;
  const w = phoneScreenToWorld(e.clientX, e.clientY);

  if (state.phase === 'conductor' && state.lastPlacedKey) {
    const cell = state.board[state.lastPlacedKey];
    if (cell) {
      const px = hexToPixel(cell.q, cell.r);
      const opts = getConductorOptions(state, state.lastPlacedKey);
      for (let i = 0; i < opts.length; i++) {
        const { ox, oy } = getFeatureOffset(cell, opts[i].featureType, opts[i].groupIdx, HEX_R);
        if (Math.hypot(w.x - (px.x + ox), w.y - (px.y + oy)) <= 24) {
          SFX.conductor();
          sendAction({ type: 'placeConductor', optionIndex: i });
          return;
        }
      }
    }
    return;
  }

  if (state.phase !== 'place') return;
  const { q, r } = pixelToHex(w.x, w.y);
  const tile = getSelectedTile(state);
  if (!tile) return;
  const validRots = getValidRotationsForSlot(state.board, tile, q, r);
  if (validRots.length === 0) return;
  SFX.tap();
  sendAction({ type: 'preview', q, r });
});

function renderPhoneMap(now: number) {
  const dpr = window.devicePixelRatio || 1;
  const rect = phoneCanvas.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    if (phoneCanvas.width !== Math.round(rect.width * dpr) || phoneCanvas.height !== Math.round(rect.height * dpr)) {
      phoneCanvas.width = Math.round(rect.width * dpr);
      phoneCanvas.height = Math.round(rect.height * dpr);
    }
    phoneCtx.save();
    phoneCtx.scale(dpr, dpr);
    phoneCtx.fillStyle = THEME.bg;
    phoneCtx.fillRect(0, 0, rect.width, rect.height);

    if (state && state.phase !== 'lobby') {
      phoneCtx.save();
      phoneCtx.translate(rect.width / 2 + phoneCam.x, rect.height / 2 + phoneCam.y);
      phoneCtx.scale(phoneCam.zoom, phoneCam.zoom);

      if (state.phase === 'place' && isMyTurn()) {
        const pulse = 0.72 + 0.28 * Math.sin(now * 0.005);
        for (const fk of getValidSlotsForTile(state.board, getSelectedTile(state)).keys()) {
          const { q, r } = parseKey(fk);
          const px = hexToPixel(q, r);
          drawHexPath(phoneCtx, px.x, px.y, HEX_R - 3);
          phoneCtx.fillStyle = THEME.validFill; phoneCtx.fill();
          phoneCtx.strokeStyle = THEME.validStroke; phoneCtx.globalAlpha = pulse;
          phoneCtx.lineWidth = 2.5; phoneCtx.setLineDash([6, 4]); phoneCtx.stroke(); phoneCtx.setLineDash([]); phoneCtx.globalAlpha = 1;
        }
      }

      for (const cell of Object.values(state.board)) {
        const px = hexToPixel(cell.q, cell.r);
        drawTile(phoneCtx, cell.tile, cell.rot, px.x, px.y, HEX_R, 1, cell.conductors, state.players);
      }

      if (state.phase === 'place' && state.preview) {
        const p = state.players[state.currentPlayer];
        const selTile = getSelectedTile(state);
        if (selTile) {
          const px = hexToPixel(state.preview.q, state.preview.r);
          drawTile(phoneCtx, selTile, state.preview.rot, px.x, px.y, HEX_R, 0.9);
          drawHexPath(phoneCtx, px.x, px.y, HEX_R);
          phoneCtx.strokeStyle = p.color; phoneCtx.lineWidth = 4; phoneCtx.stroke();
        }
      }

      drawLivingWorld(phoneCtx, state, trainRuntime, 0, now, false);
      drawConductorPins(phoneCtx, state, hoveredConductorIdx, now);
      phoneCtx.restore();
    }
    phoneCtx.restore();
  }
  requestAnimationFrame(renderPhoneMap);
}

// Button Bindings
document.getElementById('joinBtn')!.onclick = () => {
  const name = (document.getElementById('nameInput') as HTMLInputElement).value.trim() || 'Player';
  joinedName = name;
  localStorage.setItem('critter_metro_name', name);
  sendAction({ type: 'join', name });
};
document.getElementById('phoneStartBtn')!.onclick = () => sendAction({ type: 'startGame' });
document.getElementById('phoneAddBotBtn')!.onclick = () => sendAction({ type: 'addBot' });
document.getElementById('rotateBtn')!.onclick = () => { SFX.rotate(); sendAction({ type: 'rotate', delta: 1 }); };
document.getElementById('placeBtn')!.onclick = () => { SFX.place(); sendAction({ type: 'confirmPlace' }); };
document.getElementById('redrawBtn')!.onclick = () => { SFX.rotate(); sendAction({ type: 'redrawHand' }); };
document.getElementById('phonePlayAgainBtn')!.onclick = () => sendAction({ type: 'playAgain' });
document.getElementById('zoomInBtn')!.onclick = () => { phoneCam.zoom = Math.min(1.5, phoneCam.zoom * 1.18); };
document.getElementById('zoomOutBtn')!.onclick = () => { phoneCam.zoom = Math.max(0.32, phoneCam.zoom * 0.85); };
document.getElementById('centerBtn')!.onclick = () => { phoneCam.x = 0; phoneCam.y = 0; phoneCam.zoom = 0.72; };

connectWS();
requestAnimationFrame(renderPhoneMap);
