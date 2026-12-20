// Oberfläche: Bildschirme, Spieltisch, Bedienung per Klick, Kartenflüge.
import * as G from './game.js';
import * as N from './net.js';
import { VERSION } from './config.js';
import { hostFor, startRound } from './host.js';
import { cardEl, backEl, Flight } from './cards.js';
import * as S from './scene.js';
import { drawBackground, chairSVG, mugSVG } from './art.js';
import { BACKGROUND } from './config.js';

const $ = (id) => document.getElementById(id);
const screens = ['gate', 'home', 'privacy', 'game'];
function show(name) { for (const s of screens) $(s).classList.toggle('hidden', s !== name); }

let roomCode = null;
let room = null;
let hand = [];
let stopRoom = null;
let stopHand = null;
let selected = new Set();
let prevView = null;
let lastErrTs = 0;
let lastBannerSeq = null;
let overDelayUntil = 0;
let nickname = localStorage.getItem('durak-nick') || '';

$('version').textContent = 'Version ' + VERSION;

// ---------- Szene aufbauen ----------
let hasImage = false;
S.fitStage($('stage'));
if (BACKGROUND && BACKGROUND.image) {
  S.setQuad(BACKGROUND.quad);
  const img = $('bg-img');
  img.src = BACKGROUND.image;
  img.classList.remove('hidden');
  $('bg').classList.add('hidden');
  $('plane').classList.add('has-image');
  hasImage = true;
} else {
  drawBackground($('bg'));
}
$('plane').style.transform = S.planeTransform();
// Steht der Tisch schräg im Bild, drehen wir die Karten in der Tischmitte zurück, damit sie aufrecht wirken.
{
  const a = S.project(700, 430), b = S.project(800, 430);
  const deg = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  $('plane').style.setProperty('--up', (-deg).toFixed(1) + 'deg');
}

// ---------- Start ----------
(async function boot() {
  try {
    await N.init();
  } catch (e) {
    $('loading').textContent = 'Verbindung fehlgeschlagen. Bitte Seite neu laden.';
    console.error(e);
    return;
  }
  $('loading').classList.add('hidden');
  if (await N.isMember()) enterHome();
  else show('gate');
})();

$('gate-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('gate-msg').textContent = '';
  const ok = await N.enterAccessCode($('gate-code').value);
  if (ok) enterHome();
  else $('gate-msg').textContent = 'Der Code stimmt leider nicht.';
});

function enterHome() {
  $('nick').value = nickname;
  const fromLink = (location.hash || '').replace('#', '').toUpperCase();
  if (/^[A-Z0-9]{5}$/.test(fromLink)) $('join-code').value = fromLink;
  show('home');
  N.cleanupStale();
}

function readNick() {
  const n = $('nick').value.trim().replace(/\s+/g, ' ').slice(0, 16);
  if (!n) { $('home-msg').textContent = 'Bitte gib einen Spitznamen ein.'; return null; }
  nickname = n;
  localStorage.setItem('durak-nick', n);
  return n;
}

$('btn-create').addEventListener('click', async () => {
  const n = readNick(); if (!n) return;
  $('btn-create').disabled = true;
  try {
    const code = await N.createRoom(n);
    openRoom(code);
  } catch (e) {
    $('home-msg').textContent = 'Zimmer konnte nicht eröffnet werden.';
    console.error(e);
  } finally { $('btn-create').disabled = false; }
});

$('btn-join').addEventListener('click', async () => {
  const n = readNick(); if (!n) return;
  const code = $('join-code').value.trim().toUpperCase();
  if (!(await N.roomExists(code))) { $('home-msg').textContent = 'Dieses Zimmer gibt es nicht (mehr).'; return; }
  openRoom(code, true);
});
$('join-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-join').click(); });

$('privacy-link').addEventListener('click', (e) => { e.preventDefault(); show('privacy'); });
$('privacy-close').addEventListener('click', () => show('home'));

// ---------- Zimmer ----------
let autoSeat = false;
function openRoom(code, join) {
  roomCode = code;
  autoSeat = !!join;
  history.replaceState(null, '', '#' + code);
  prevView = null;
  show('game');
  $('roomcode').textContent = code;
  stopRoom = N.watchRoom(code, onRoom);
  stopHand = N.watchHand(code, (h) => { hand = h || []; render(); });
}

async function onRoom(data) {
  if (!data || !data.meta) {
    if (roomCode) { toast('Das Zimmer wurde geschlossen.'); closeRoomView(); }
    return;
  }
  room = data;
  if (room.state) normState(room.state);
  const mine = room.who && room.who[N.uid];
  if (autoSeat && !mine) {
    autoSeat = false;
    await autoJoin();
    return;
  }
  // Ich bin noch eingetragen, aber meine Anwesenheit läuft nicht (Seite neu geladen): wieder starten.
  if (mine) N.startPresence(roomCode);
  hostFor(roomCode, room);
  maybeClaimHost();
  showErrors();
  render();
}

function normState(st) {
  st.table = (st.table || []).map((p) => ({ a: p.a, d: p.d || null }));
  st.passed = st.passed || {}; st.out = st.out || {}; st.finished = st.finished || [];
  st.drawQueue = st.drawQueue || []; st.counts = st.counts || {}; st.names = st.names || {};
}

async function autoJoin() {
  const playing = room.meta.status === 'play';
  const seats = room.seats || {};
  const specs = room.specs || {};
  try {
    if (!playing) {
      for (let i = 0; i < N.MAX_SEATS; i++) if (!seats[i]) { await N.takeSeat(roomCode, i, nickname, room); return; }
    }
    for (let i = 0; i < N.MAX_SPECS; i++) if (!specs[i]) { await N.takeSpec(roomCode, i, nickname, room); return; }
    toast('Das Zimmer ist voll.');
  } catch (e) {
    console.error(e);
    toast('Beitreten hat nicht geklappt.');
  }
}

let claiming = false;
async function maybeClaimHost() {
  if (claiming || !room.meta || room.meta.hostUid === N.uid) return;
  const mine = room.who && room.who[N.uid];
  if (!mine || mine[0] !== 'p') return;
  const host = room.meta.hostUid;
  const p = room.presence && room.presence[host];
  const gone = !p || (p.online === false && N.serverNow() - (p.lastSeen || 0) > N.RESERVE_MS + 2000);
  if (!gone) return;
  // Nur übernehmen, wenn der Gastgeber wirklich gebraucht wird: im Spiel liegen unbearbeitete Züge
  // oder die Zugzeit ist abgelaufen. Außerhalb einer Runde reicht die Abwesenheit.
  if (playing()) {
    const pending = room.actions && Object.keys(room.actions).length > 0;
    const overdue = st().deadline && N.serverNow() > st().deadline + 15000;
    if (!pending && !overdue) return;
  }
  // Der erste anwesende Spieler (nach Platznummer) übernimmt.
  const seats = room.seats || {};
  for (let i = 0; i < N.MAX_SEATS; i++) {
    const s = seats[i];
    if (!s || s.uid === host) continue;
    const ps = room.presence && room.presence[s.uid];
    if (ps && ps.online) {
      if (s.uid === N.uid) { claiming = true; await N.claimHost(roomCode); claiming = false; }
      return;
    }
  }
}
setInterval(() => { if (room) { maybeClaimHost(); updateTimers(); } }, 1000);

function closeRoomView() {
  if (stopRoom) stopRoom(); if (stopHand) stopHand();
  stopRoom = stopHand = null;
  hostFor(null, null);
  roomCode = null; room = null; hand = []; selected.clear();
  for (const id of ['seats', 'fans', 'chairs', 'props', 'battle', 'stock', 'trump-slot', 'discard', 'stock-count']) $(id).innerHTML = '';
  history.replaceState(null, '', location.pathname + location.search);
  enterHome();
}

$('btn-leave').addEventListener('click', async () => {
  if (room && room.meta.status === 'play' && iAmPlayer() && !confirmLeave()) return;
  const code = roomCode, data = room;
  closeRoomView();
  try { await N.leaveRoom(code, data); } catch (e) { console.error(e); }
});
function confirmLeave() {
  return window.confirm('Die Runde läuft noch. Wenn du gehst, bist du der Durak dieser Runde. Wirklich gehen?');
}

$('btn-copy').addEventListener('click', async () => {
  const url = location.origin + location.pathname + '#' + roomCode;
  try { await navigator.clipboard.writeText(url); toast('Link kopiert. Schick ihn deinen Freunden!', true); }
  catch { toast(url, true); }
});

function showErrors() {
  const e = room.errors && room.errors[N.uid];
  if (e && e.ts > lastErrTs) {
    if (lastErrTs) toast(e.msg);
    lastErrTs = e.ts;
  } else if (!lastErrTs) lastErrTs = 1;
}

let toastTimer = null;
function toast(msg, good) {
  const t = $('toast');
  t.textContent = msg;
  t.style.borderColor = good ? '#c9a45c' : '';
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
}

// ---------- Hilfen ----------
const st = () => room && room.state;
const playing = () => room && room.meta.status === 'play' && st() && st().phase !== 'over';
const iAmPlayer = () => !!(st() && st().order.includes(N.uid) && playing());
const nameOf = (u) => {
  const s = st();
  if (s && s.names && s.names[u]) return s.names[u];
  for (const x of Object.values(room.seats || {})) if (x && x.uid === u) return x.name;
  for (const x of Object.values(room.specs || {})) if (x && x.uid === u) return x.name;
  const sc = room.scores && room.scores[u];
  return sc ? sc.name : '?';
};
const online = (u) => { const p = room.presence && room.presence[u]; return !p || p.online !== false; };

function send(action) {
  selected.clear();
  N.sendAction(roomCode, action).catch(() => toast('Zug konnte nicht gesendet werden.'));
}

// ---------- Darstellung ----------
const flight = new Flight($('fly'));

function render() {
  if (!room) return;
  const before = flight.snapshot();
  const s = st();
  const isPlay = playing();
  const viewer = isPlay ? (s.order.includes(N.uid) ? N.uid : s.order[0]) : N.uid;

  renderSide();
  renderSeats(isPlay, viewer);
  renderTable(isPlay);
  renderMe(isPlay);
  if (prevView && s && prevView.phase !== 'over' && s.phase === 'over' && room.meta.status === 'over') {
    overDelayUntil = Date.now() + 3600;
    setTimeout(render, 3700);
  }
  renderOver();

  const view = { seq: s && s.seq, round: s && s.round, phase: s && s.phase, table: s ? (s.phase === 'over' ? (s.finalTable || []) : s.table) : [], hand: hand.slice(), counts: s ? { ...s.counts } : {}, move: s && s.move, lastBout: s && s.lastBout, status: room.meta.status };
  if (prevView && s) animate(prevView, view, before);
  prevView = view;
  maybeBanner();
  updateTimers();
}

function renderSide() {
  renderProps();
  // Zuschauer
  const specs = room.specs || {};
  const list = $('specs'); list.innerHTML = '';
  let cnt = 0;
  for (let i = 0; i < N.MAX_SPECS; i++) {
    const sp = specs[i];
    if (sp) { cnt++; const d = document.createElement('div'); d.className = 'spec'; d.textContent = '👀 ' + sp.name + (sp.uid === N.uid ? ' (du)' : ''); list.append(d); }
  }
  $('spec-count').textContent = `(${cnt}/${N.MAX_SPECS})`;
  const mine = room.who && room.who[N.uid];
  if (mine && mine[0] === 'p' && cnt < N.MAX_SPECS && !playing()) {
    const b = document.createElement('button'); b.className = 'btn small alt'; b.textContent = 'Zuschauen statt mitspielen';
    b.onclick = () => { const i = firstFree(specs, N.MAX_SPECS); if (i >= 0) N.takeSpec(roomCode, i, nickname, room).catch(() => toast('Geht gerade nicht.')); };
    list.append(b);
  }
  if (!mine && cnt < N.MAX_SPECS) {
    const b = document.createElement('button'); b.className = 'btn small alt'; b.textContent = 'Als Zuschauer eintreten';
    b.onclick = () => { const i = firstFree(specs, N.MAX_SPECS); if (i >= 0) N.takeSpec(roomCode, i, nickname, room).catch(() => toast('Geht gerade nicht.')); };
    list.append(b);
  }
  // Gastgeber
  const hb = $('host-block'); hb.innerHTML = '';
  const amHost = room.meta.hostUid === N.uid;
  const label = document.createElement('div'); label.className = 'label'; label.textContent = 'Gastgeber';
  const who = document.createElement('div'); who.textContent = nameOf(room.meta.hostUid) + (amHost ? ' (du)' : '');
  hb.append(label, who);
  if (amHost && !playing()) {
    const n = Object.values(room.seats || {}).filter(Boolean).length;
    const b = document.createElement('button'); b.className = 'btn';
    b.textContent = room.meta.status === 'over' ? 'Nächste Runde' : 'Spiel starten';
    b.disabled = n < 2;
    b.onclick = async () => { b.disabled = true; try { await startRound(roomCode, room); } catch (e) { toast(e.message); b.disabled = false; } };
    hb.append(b);
    if (n < 2) { const t = document.createElement('div'); t.className = 'note'; t.textContent = 'Mindestens 2 Spieler müssen sitzen.'; hb.append(t); }
  }
}

const firstFree = (obj, n) => { for (let i = 0; i < n; i++) if (!obj[i]) return i; return -1; };

// ---------- Plätze rund um den Tisch ----------
// Ich sitze vorne (unten). Der nächste Spieler im Uhrzeigersinn sitzt links, dann hinten, dann rechts.
function outside(spot, d) {
  if (spot.side === 'left') return S.project(-d, spot.y);
  if (spot.side === 'right') return S.project(S.PW + d, spot.y);
  return S.project(spot.x, -d);
}

function renderSeats(isPlay, viewer) {
  const box = $('seats'); box.innerHTML = '';
  const fans = $('fans'); fans.innerHTML = '';
  const chairs = $('chairs'); chairs.innerHTML = '';
  const s = st();
  const drawChair = (spot) => {
    if (hasImage) return;
    const p = outside(spot, spot.side === 'back' ? 40 : 70);
    const c = document.createElement('div'); c.className = 'chair';
    c.innerHTML = chairSVG(spot.side);
    c.style.left = p.x + 'px'; c.style.top = (p.y - (spot.side === 'back' ? 25 : 10)) + 'px';
    c.style.transform = `translate(-50%, -50%) scale(${Math.min(1.1, p.s * (spot.side === 'back' ? 0.95 : 1.25))})`;
    chairs.append(c);
  };
  if (isPlay) {
    const order = s.order;
    const vi = order.indexOf(viewer);
    const spectator = !order.includes(N.uid);
    const total = order.length;
    const others = [];
    for (let k = spectator ? 0 : 1; k < total; k++) others.push(order[(vi + k) % total]);
    const spots = S.seatSpots(others.length);
    others.forEach((u, k) => {
      const spot = spots[k];
      drawChair(spot);
      fans.append(fanEl(u, spot, s));
      box.append(seatEl(u, spot, s));
    });
  } else {
    // Lobby: 6 Plätze, der eigene vorne.
    const seats = room.seats || {};
    const mine = room.who && room.who[N.uid];
    const myIdx = mine && mine[0] === 'p' ? +mine.slice(1) : 0;
    const iSit = mine && mine[0] === 'p';
    const spots = S.seatSpots(iSit ? N.MAX_SEATS - 1 : N.MAX_SEATS);
    let k = 0;
    for (let j = 0; j < N.MAX_SEATS; j++) {
      const i = (myIdx + j) % N.MAX_SEATS;
      if (j === 0 && iSit) continue;
      const spot = spots[k++];
      drawChair(spot);
      const sObj = seats[i];
      const pos = outside(spot, spot.side === 'back' ? 10 : 30);
      const d = document.createElement('div'); d.className = 'seat' + (sObj ? '' : ' free');
      d.style.left = pos.x + 'px'; d.style.top = pos.y + 'px';
      if (sObj && room.meta.lastDurak === sObj.uid) d.append(capEl());
      const plate = document.createElement('div'); plate.className = 'plate';
      if (sObj) {
        const nm = document.createElement('span'); nm.className = 'nm';
        nm.textContent = sObj.name + (online(sObj.uid) ? '' : ' (weg)');
        plate.append(nm);
      } else plate.textContent = 'Freier Stuhl';
      d.append(plate);
      if (!sObj) {
        const b = document.createElement('button'); b.className = 'btn small sitbtn'; b.textContent = 'Hinsetzen';
        b.onclick = () => N.takeSeat(roomCode, i, nickname, room).catch(() => toast('Der Platz ist schon weg.'));
        d.append(document.createElement('br'), b);
      }
      box.append(d);
    }
  }
}

function capEl() { const c = document.createElement('div'); c.className = 'cap'; c.title = 'Durak der letzten Runde'; c.textContent = '🎓'; return c; }

// Verdeckte Karten eines Gegners, als Fächer auf dem Tisch vor seinem Platz.
function fanEl(u, spot, s) {
  const f = document.createElement('div'); f.className = 'fan'; f.dataset.fan = u;
  if (s.turn === u) f.classList.add('turn');
  f.style.left = spot.x + 'px'; f.style.top = spot.y + 'px';
  f.style.transform = `rotate(${spot.rot}deg)`;
  const n = Math.min(s.counts[u] || 0, 14);
  const spread = Math.min(9, 70 / Math.max(n, 1));
  for (let i = 0; i < n; i++) {
    const c = backEl();
    c.style.transform = `rotate(${(i - (n - 1) / 2) * spread}deg)`;
    f.append(c);
  }
  return f;
}

function seatEl(u, spot, s) {
  const pos = outside(spot, spot.side === 'back' ? 10 : 34);
  const d = document.createElement('div');
  d.className = 'seat';
  d.dataset.seat = u;
  if (s.turn === u) d.classList.add('turn');
  if (!online(u)) d.classList.add('offline');
  if (s.out[u]) d.classList.add('out');
  d.style.left = pos.x + 'px'; d.style.top = pos.y + 'px';
  const n = s.counts[u] || 0;
  const plate = document.createElement('div'); plate.className = 'plate';
  const role = document.createElement('span'); role.className = 'role'; role.textContent = roleOf(u, s);
  const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = (s.lastDurak === u ? '🎓 ' : '') + nameOf(u) + (online(u) ? '' : ' (Verbindung weg)');
  const cnt = document.createElement('div'); cnt.className = 'count'; cnt.textContent = s.out[u] ? 'fertig ✓' : `${n} Karten`;
  const tm = document.createElement('div'); tm.className = 'timer'; tm.dataset.timer = u;
  plate.append(role, nm, cnt, tm);
  d.append(plate);
  return d;
}

// Requisiten auf dem Tisch: Bierdeckel, Tafel mit Punktestand.
function renderProps() {
  const props = $('props'); props.innerHTML = '';
  for (const [x, y] of [[90, 90], [1310, 90]]) {
    const c = document.createElement('div'); c.className = 'coaster'; c.style.left = x + 'px'; c.style.top = y + 'px'; props.append(c);
  }
  const slate = document.createElement('div'); slate.className = 'slate';
  slate.style.left = (hasImage && S.QUAD[0][0] > 450 ? 70 : 1000) + 'px'; slate.style.top = (hasImage && S.QUAD[0][0] > 450 ? 560 : 430) + 'px';
  const h = document.createElement('h4'); h.textContent = 'Punkte'; slate.append(h);
  const t = document.createElement('table');
  const sc = Object.entries(room.scores || {}).sort((a, b) => b[1].points - a[1].points).slice(0, 6);
  if (!sc.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.textContent = 'noch nix'; tr.append(td); t.append(tr); }
  for (const [u, v] of sc) {
    const tr = document.createElement('tr');
    const n = document.createElement('td'); n.textContent = v.name;
    const p = document.createElement('td'); p.className = 'p'; p.textContent = v.points;
    tr.append(n, p); t.append(tr);
  }
  slate.append(t);
  props.append(slate);
  // Punktestand zusätzlich gut lesbar in der Infobox
  const tb = $('tb-scores'); tb.innerHTML = '';
  if (!sc.length) tb.textContent = 'noch keine Runde';
  for (const [u, v] of sc) {
    const row = document.createElement('div');
    const a = document.createElement('span'); a.textContent = v.name + (u === N.uid ? ' (du)' : '');
    const b = document.createElement('b'); b.textContent = v.points;
    row.append(a, b); tb.append(row);
  }
  // Krüge (aufrecht, daher flach gezeichnet und auf die Bierdeckel gestellt)
  const mugs = $('mugs');
  if (!mugs.childElementCount) {
    for (const [x, y] of [[90, 90], [1310, 90]]) {
      const p = S.project(x, y);
      const m = document.createElement('div'); m.className = 'mug'; m.innerHTML = mugSVG();
      m.style.left = p.x + 'px'; m.style.top = p.y + 'px'; m.style.transform = `translate(-50%, -92%) scale(${p.s * 1.15})`; m.style.transformOrigin = '50% 92%';
      mugs.append(m);
    }
  }
}

function roleOf(u, s) {
  if (s.phase === 'draw' && s.drawQueue[0] === u) return 'zieht nach';
  if (s.out[u]) return '';
  if (u === s.defender) return s.taking ? 'nimmt auf' : 'Verteidiger';
  if (u === s.attacker) return 'Angreifer';
  if (u === s.helper) return 'Nachleger';
  return '';
}

function renderTable(isPlay) {
  const s = st();
  const stock = $('stock'); stock.innerHTML = '';
  const trumpSlot = $('trump-slot'); trumpSlot.innerHTML = '';
  const discard = $('discard'); discard.innerHTML = '';
  const battle = $('battle'); battle.innerHTML = '';
  $('stock-count').textContent = '';
  stock.classList.remove('can-draw');
  stock.onclick = null;
  battle.classList.remove('can-drop');
  battle.onclick = null;
  if (!s || !isPlay) {
    // Nach der Runde: die zuletzt geworfenen Karten bleiben liegen.
    if (s && s.phase === 'over' && room.meta.status === 'over') {
      for (const p of s.finalTable || []) {
        const pair = document.createElement('div'); pair.className = 'pair';
        const a = cardEl(p.a); a.classList.add('att'); a.dataset.key = p.a; pair.append(a);
        if (p.d) { const d = cardEl(p.d); d.classList.add('def'); d.dataset.key = p.d; pair.append(d); }
        battle.append(pair);
      }
    }
    return;
  }
  if (s.stockCount > 0) {
    const tc = cardEl(s.trumpCard); tc.dataset.key = 'trump';
    trumpSlot.append(tc);
    const layers = Math.min(3, s.stockCount - 1);
    for (let i = 0; i < Math.max(layers, 0); i++) stock.append(backEl());
    if (layers <= 0) stock.append(Object.assign(document.createElement('div'), { className: 'card empty' }));
    $('stock-count').textContent = s.stockCount;
  } else {
    const sym = document.createElement('div'); sym.className = 'card empty';
    sym.innerHTML = `<div class="pip" style="opacity:.75;color:${'HD'.includes(s.trump) ? '#ff9c8f' : '#fff3d6'}">${SUITSYM[s.trump]}</div>`;
    sym.title = 'Trumpf';
    trumpSlot.append(sym);
    $('stock-count').textContent = 'Trumpf';
  }
  if (s.phase === 'draw' && s.drawQueue[0] === N.uid) {
    stock.classList.add('can-draw');
    stock.onclick = () => send({ type: 'draw' });
  }
  const dc = Math.min(5, Math.ceil((s.discardCount || 0) / 4));
  for (let i = 0; i < dc; i++) { const b = backEl(); b.style.transform = `rotate(${(i * 37) % 23 - 11}deg)`; discard.append(b); }

  // Kampffeld
  const me = N.uid;
  const sel = [...selected];
  const defending = me === s.defender && !s.taking && s.phase === 'attack' && sel.length === 1;
  s.table.forEach((p, i) => {
    const pair = document.createElement('div'); pair.className = 'pair';
    const a = cardEl(p.a); a.classList.add('att'); a.dataset.key = p.a;
    pair.append(a);
    if (p.d) { const d = cardEl(p.d); d.classList.add('def'); d.dataset.key = p.d; pair.append(d); }
    if (defending && !p.d && G.beats(sel[0], p.a, s.trump)) {
      pair.classList.add('target');
      a.onclick = (e) => { e.stopPropagation(); send({ type: 'defend', card: sel[0], target: i }); };
    }
    battle.append(pair);
  });
  if (canPlaySelected()) {
    battle.classList.add('can-drop');
    battle.onclick = () => send({ type: 'attack', cards: [...selected] });
  }
}

const SUITSYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANKNAME = { 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass' };

// Darf ich die gewählten Karten als Angriff/Nachlegen spielen?
function canPlaySelected() {
  const s = st();
  if (!s || s.phase !== 'attack' || !selected.size) return false;
  const sel = [...selected];
  if (G.currentAdder(s) !== N.uid) return false;
  if (G.unbeatenCount(s) + sel.length > s.counts[s.defender]) return false;
  if (s.table.length === 0) return sel.every((c) => G.rankOf(c) === G.rankOf(sel[0]));
  const ranks = G.ranksOnTable(s);
  return sel.every((c) => ranks.has(G.rankOf(c)));
}

function playableCards() {
  const s = st();
  const set = new Set();
  if (!s || s.phase !== 'attack') return set;
  const me = N.uid;
  if (G.currentAdder(s) === me) {
    const room = s.counts[s.defender] - G.unbeatenCount(s);
    if (room > 0) {
      const ranks = G.ranksOnTable(s);
      for (const c of hand) if (s.table.length === 0 || ranks.has(G.rankOf(c))) set.add(c);
    }
  }
  if (me === s.defender && !s.taking) {
    for (const c of hand) if (s.table.some((p) => !p.d && G.beats(c, p.a, s.trump))) set.add(c);
    if (G.canTransfer(s, me, hand)) for (const c of hand) if (G.rankOf(c) === G.rankOf(s.table[0].a)) set.add(c);
  }
  return set;
}

function renderMe(isPlay) {
  const s = st();
  const info = $('me-info'); info.innerHTML = '';
  const handBox = $('hand'); handBox.innerHTML = '';
  const ctr = $('controls'); ctr.innerHTML = '';
  const mine = room.who && room.who[N.uid];
  const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = nickname || nameOf(N.uid);
  if (room.meta.lastDurak === N.uid) { nm.textContent += ' 🎓'; nm.title = 'Durak der letzten Runde'; }
  info.append(nm);
  const status = document.createElement('div'); status.className = 'status';
  info.append(status);
  if (!isPlay) {
    if (!mine) status.textContent = 'Du bist nur zu Besuch. Such dir einen Stuhl oder schau zu.';
    else if (mine[0] === 's') status.textContent = 'Du schaust zu. Freie Stühle kannst du zwischen den Runden übernehmen.';
    else status.textContent = room.meta.hostUid === N.uid ? 'Du bist Gastgeber. Starte das Spiel, sobald alle sitzen.' : 'Warte, bis der Gastgeber das Spiel startet.';
    return;
  }
  if (!s.order.includes(N.uid)) {
    status.textContent = 'Du schaust zu. Handkarten der Spieler sind verdeckt.';
    return;
  }
  const tm = document.createElement('div'); tm.className = 'timer'; tm.dataset.timer = N.uid; info.append(tm);
  const role = roleOf(N.uid, s);
  status.textContent = statusText(s, role);

  const sorted = G.sortHand(hand, s.trump);
  for (const c of [...selected]) if (!hand.includes(c)) selected.delete(c);
  const play = playableCards();
  handBox.classList.toggle('active', play.size > 0);
  const n = sorted.length;
  const overlap = n > 12 ? -0.55 : n > 8 ? -0.42 : -0.28;
  sorted.forEach((c, i) => {
    const el = cardEl(c);
    el.dataset.key = c;
    el.style.margin = `0 calc(var(--cw) * ${overlap / 2})`;
    const ang = (i - (n - 1) / 2) * Math.min(3, 30 / Math.max(n, 1));
    el.style.rotate = ang + 'deg';
    if (selected.has(c)) el.classList.add('sel');
    else if (play.has(c) && selected.size && [...selected].some((x) => G.rankOf(x) === G.rankOf(c)) && (G.currentAdder(s) === N.uid || G.canTransfer(s, N.uid, hand))) el.classList.add('same');
    if (play.has(c)) {
      el.classList.add('playable');
      el.onclick = () => toggleSelect(c);
    } else if (play.size) el.classList.add('dim');
    handBox.append(el);
  });

  // Knöpfe
  const me = N.uid;
  const btn = (txt, cls, fn, dis) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.textContent = txt; b.onclick = fn; b.disabled = !!dis; ctr.append(b); return b; };
  if (s.phase === 'attack') {
    if (G.currentAdder(s) === me) {
      btn(s.table.length ? `Nachlegen (${selected.size})` : `Ausspielen (${selected.size})`, '', () => send({ type: 'attack', cards: [...selected] }), !canPlaySelected());
      // Schnellknopf: alle Karten dieses Werts auf einmal (so viele der Verteidiger schlagen kann).
      const selArr = [...selected];
      if (selArr.length && selArr.every((c) => G.rankOf(c) === G.rankOf(selArr[0]))) {
        const r = G.rankOf(selArr[0]);
        const free = s.counts[s.defender] - G.unbeatenCount(s);
        const same = hand.filter((c) => G.rankOf(c) === r && play.has(c)).slice(0, free);
        if (same.length > selArr.length) {
          btn(`Alle ${same.length} × ${RANKNAME[r] || r} ${s.table.length ? 'nachlegen' : 'ausspielen'}`, '', () => send({ type: 'attack', cards: same }));
        }
      }
      if (s.table.length) btn(s.taking ? 'Fertig, nichts mehr' : G.unbeatenCount(s) ? 'Fertig (nichts nachlegen)' : 'Bito! (Fertig)', 'alt', () => send({ type: 'pass' }));
    }
    if (me === s.defender && !s.taking && s.table.length) {
      const sel = [...selected];
      if (G.canTransfer(s, me, hand)) {
        const r = G.rankOf(s.table[0].a);
        const ok = sel.length > 0 && sel.every((c) => G.rankOf(c) === r);
        btn(`Weiterschieben (${ok ? sel.length : 0})`, 'alt', () => send({ type: 'transfer', cards: sel }), !ok);
      }
      btn('Aufnehmen', 'red', () => send({ type: 'take' }));
    }
  }
  const hint = document.createElement('div'); hint.className = 'hint'; hint.textContent = hintText(s);
  ctr.append(hint);
}

function toggleSelect(c) {
  const s = st();
  if (N.uid === s.defender && !s.taking) {
    // Verteidiger: eine Karte zum Schlagen, oder mehrere gleiche zum Weiterschieben.
    const transferRank = G.canTransfer(s, N.uid, hand) ? G.rankOf(s.table[0].a) : null;
    if (selected.has(c)) selected.delete(c);
    else if (transferRank !== null && G.rankOf(c) === transferRank && [...selected].every((x) => G.rankOf(x) === transferRank)) selected.add(c);
    else { selected.clear(); selected.add(c); }
  } else {
    if (selected.has(c)) selected.delete(c);
    else {
      if (s.table.length === 0) for (const x of [...selected]) if (G.rankOf(x) !== G.rankOf(c)) selected.delete(x);
      selected.add(c);
    }
  }
  render();
}

function statusText(s, role) {
  const me = N.uid;
  if (s.out[me]) return 'Du bist raus, glückwunsch! Schau den anderen zu.';
  if (s.phase === 'draw') return s.drawQueue[0] === me ? 'Du bist dran mit Aufziehen: Klick auf den Stapel.' : `${nameOf(s.drawQueue[0])} zieht Karten nach.`;
  const att = nameOf(s.attacker), def = nameOf(s.defender);
  if (me === s.defender) return s.taking ? 'Du nimmst auf. Die Angreifer dürfen noch nachlegen.' : `${att} greift dich an.`;
  if (me === s.attacker || me === s.helper) return `Du greifst ${def} an.`;
  return `${att} greift ${def} an.`;
}

function hintText(s) {
  const me = N.uid;
  if (s.phase === 'draw' && s.drawQueue[0] === me) return 'Klick auf den Stapel';
  if (s.phase !== 'attack') return '';
  if (me === s.defender && !s.taking && G.unbeatenCount(s)) return 'Karte wählen, dann die Angriffskarte anklicken.';
  if (G.currentAdder(s) === me) {
    const sel = [...selected];
    if (sel.length && hand.some((c) => !selected.has(c) && G.rankOf(c) === G.rankOf(sel[0]))) return 'Tipp: Die leuchtenden Karten gleichen Werts kannst du dazunehmen (anklicken).';
    return s.table.length ? 'Passende Karten wählen und nachlegen. Mehrere auf einmal sind erlaubt.' : 'Eine oder mehrere Karten gleichen Werts anklicken, dann ausspielen.';
  }
  if (me === s.helper && s.table.length) return 'Erst legt der Hauptangreifer nach, dann du.';
  return '';
}

function renderOver() {
  const box = $('over');
  const s = st();
  if (!s || s.phase !== 'over' || room.meta.status !== 'over' || Date.now() < overDelayUntil) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  box.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = `${nameOf(s.durak)} ist der Durak!`;
  box.append(h);
  if (s.forfeit) {
    const p = document.createElement('p'); p.textContent = 'Die Verbindung war zu lange weg, die Runde wurde abgebrochen.'; box.append(p);
  }
  const t = document.createElement('table');
  const rows = [...s.finished.map((u, i) => [`${i + 1}.`, u]), ['Durak', s.durak]];
  for (const [pl, u] of rows) {
    const tr = document.createElement('tr');
    if (u === s.durak) tr.className = 'durak';
    const a = document.createElement('td'); a.textContent = pl;
    const b = document.createElement('td'); b.textContent = nameOf(u);
    const c = document.createElement('td'); const pts = (s.points && s.points[u]) || 0; c.textContent = (pts > 0 ? '+' : '') + pts;
    tr.append(a, b, c); t.append(tr);
  }
  box.append(t);
  const n = document.createElement('div'); n.className = 'small';
  n.textContent = room.meta.hostUid === N.uid ? 'Starte rechts die nächste Runde.' : 'Der Gastgeber startet gleich die nächste Runde. Zuschauer können jetzt freie Stühle nehmen.';
  box.append(n);
}

// Hinweis-Banner zu Rundenbeginn ("Der Durak wird belehrt").
function maybeBanner() {
  const s = st();
  if (!s || s.move?.type !== 'deal') return;
  const key = s.round + ':' + s.seq;
  if (lastBannerSeq === key) return;
  lastBannerSeq = key;
  if (!playing()) return;
  const b = $('banner');
  if (s.belehrt && s.lastDurak) {
    b.innerHTML = '🎓 Der Durak wird belehrt! <small></small>';
    b.querySelector('small').textContent = `${nameOf(s.attacker)} greift ${nameOf(s.lastDurak)} an.`;
  } else {
    b.innerHTML = 'Runde ' + s.round + ' <small></small>';
    b.querySelector('small').textContent = s.lowestTrump
      ? `${nameOf(s.attacker)} beginnt mit dem niedrigsten Trumpf.`
      : `${nameOf(s.attacker)} beginnt.`;
  }
  b.classList.remove('hidden');
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(b._t);
  b._t = setTimeout(() => b.classList.add('hidden'), 4200);
}

function updateTimers() {
  const s = st();
  document.querySelectorAll('[data-timer]').forEach((el) => {
    const u = el.dataset.timer;
    if (!s || !playing() || s.turn !== u || !s.deadline) { el.textContent = ''; return; }
    const left = Math.max(0, Math.round((s.deadline - N.serverNow()) / 1000));
    el.textContent = '⏳ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  });
}

// ---------- Animationen ----------
// Rauchwolke, wenn die letzten Karten auf den Tisch knallen.
function smoke(rect) {
  if (!rect || !rect.width) return;
  const layer = $('fly');
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height * 0.75;
  const size = Math.max(130, rect.width * 1.9);
  const N = 26;
  for (let k = 0; k < N; k++) {
    const p = document.createElement('div');
    p.className = 'puff';
    const s0 = size * (0.45 + Math.random() * 0.45);
    p.style.width = p.style.height = s0 + 'px';
    p.style.left = cx - s0 / 2 + 'px'; p.style.top = cy - s0 / 2 + 'px';
    layer.append(p);
    const ang = (k / N) * Math.PI * 2 + Math.random() * 0.5;
    const dist = size * (0.35 + Math.random() * 0.6);
    const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist * 0.4 - size * (0.3 + Math.random() * 0.7);
    const grow = 1.6 + Math.random() * 1.4;
    p.animate([
      { transform: 'translate(0,0) scale(.3)', opacity: 0 },
      { transform: `translate(${dx * 0.4}px, ${dy * 0.2}px) scale(${grow * 0.65})`, opacity: 0.95, offset: 0.15 },
      { transform: `translate(${dx * 0.7}px, ${dy * 0.55}px) scale(${grow * 0.85})`, opacity: 0.7, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${grow})`, opacity: 0 },
    ], { duration: 2400 + Math.random() * 1200, delay: Math.random() * 120, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }).onfinish = () => p.remove();
  }
  // kurzer Staubring am Boden
  const ring = document.createElement('div'); ring.className = 'dustring';
  ring.style.left = cx - size + 'px'; ring.style.top = cy - size * 0.35 + 'px';
  ring.style.width = size * 2 + 'px'; ring.style.height = size * 0.7 + 'px';
  layer.append(ring);
  ring.animate([{ transform: 'scale(.2)', opacity: .8 }, { transform: 'scale(1.4)', opacity: 0 }], { duration: 700, easing: 'ease-out', fill: 'forwards' }).onfinish = () => ring.remove();
}

function seatRect(u) {
  if (u === N.uid && st() && st().order.includes(N.uid)) return $('hand').getBoundingClientRect();
  const el = document.querySelector(`[data-fan="${u}"]`);
  if (el && el.firstElementChild) {
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    for (const c of el.children) { const q = c.getBoundingClientRect(); l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); }
    return { left: l, top: t, width: r - l, height: b - t, right: r, bottom: b };
  }
  const pl = document.querySelector(`[data-seat="${u}"]`);
  return pl ? pl.getBoundingClientRect() : null;
}

function animate(prev, view, before) {
  const s = st();
  const stockRect = $('stock').getBoundingClientRect();
  const discardRect = $('discard').getBoundingClientRect();
  const move = view.move || {};
  const newRound = prev.round !== view.round || (prev.status !== 'play' && view.status === 'play');

  if (newRound && move.type === 'deal') {
    // Austeilen: reihum je eine Karte, wie am echten Tisch.
    const order = s.order;
    const hs = s.handSize;
    let k = 0;
    const myCards = G.sortHand(hand, s.trump);
    for (let r = 0; r < hs; r++) {
      for (const u of order) {
        const delay = k++ * 45;
        if (u === N.uid) {
          const c = myCards[r];
          const el = c && document.querySelector(`#hand [data-key="${c}"]`);
          if (el) flight.fly({ from: stockRect, toEl: el, face: null, delay, flipTo: c });
        } else {
          const to = seatRect(u);
          if (to) flight.fly({ from: stockRect, to, face: null, delay, small: true });
        }
      }
    }
    return;
  }
  if (prev.seq === view.seq) return;

  // 1) Neue Karten auf dem Tisch: von der Hand / vom Platz des Spielers.
  const prevTable = new Set(prev.table.flatMap((p) => [p.a, p.d].filter(Boolean)));
  const nowTable = new Set(view.table.flatMap((p) => [p.a, p.d].filter(Boolean)));
  let i = 0;
  const finale = view.phase === 'over' && prev.phase !== 'over' && view.status === 'over';
  for (const c of nowTable) {
    if (prevTable.has(c)) continue;
    const el = document.querySelector(`#battle [data-key="${c}"]`);
    if (!el) continue;
    const from = before.get(c) || seatRect(move.uid) || stockRect;
    const delay = i++ * 80;
    flight.fly({ from, toEl: el, face: c, delay });
    if (finale) setTimeout(() => { const t = document.querySelector(`#battle [data-key="${c}"]`) || el; smoke(t.getBoundingClientRect()); }, delay + 480);
  }
  if (finale && i === 0) {
    // Letzte Karten lagen schon: Rauch über dem ganzen Stapel.
    document.querySelectorAll('#battle .card').forEach((el, k) => setTimeout(() => smoke(el.getBoundingClientRect()), k * 90));
  }
  // 2) Karten verlassen den Tisch: Ablage (Bito) oder zum Aufnehmenden.
  const lb = view.lastBout;
  i = 0;
  for (const c of prevTable) {
    if (nowTable.has(c)) continue;
    const from = before.get(c);
    if (!from) continue;
    if (lb && lb.took) {
      const handEl = document.querySelector(`#hand [data-key="${c}"]`);
      if (handEl) flight.fly({ from, toEl: handEl, face: c, delay: i++ * 60 });
      else flight.fly({ from, to: seatRect(lb.defender) || discardRect, face: c, delay: i++ * 60, small: true });
    } else {
      flight.fly({ from, to: discardRect, face: c, delay: i++ * 50, flipToBack: true });
    }
  }
  // 3) Aufziehen: neue eigene Karten vom Stapel, Gegner bekommen Rückseiten.
  if (move.type === 'draw' || prev.phase === 'draw') {
    let d = 0;
    for (const c of view.hand) {
      if (prev.hand.includes(c) || prevTable.has(c)) continue;
      const el = document.querySelector(`#hand [data-key="${c}"]`);
      if (el) flight.fly({ from: before.get('stock') || stockRect, toEl: el, face: null, flipTo: c, delay: d++ * 90 });
    }
    for (const u of Object.keys(view.counts)) {
      if (u === N.uid) continue;
      const diff = (view.counts[u] || 0) - (prev.counts[u] || 0);
      if (diff > 0 && !(lb && lb.took && lb.defender === u && prev.table.length)) {
        const to = seatRect(u);
        for (let k = 0; k < diff; k++) if (to) flight.fly({ from: stockRect, to, face: null, delay: k * 90, small: true });
      }
    }
  }
}

// Nur für lokale Tests mit dem Firebase-Emulator (?emu=1).
if (new URLSearchParams(location.search).get('emu')) {
  window.__durak = { state: () => st(), room: () => room, hand: () => hand, send, uid: () => N.uid };
}
