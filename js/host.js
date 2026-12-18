// Gastgeber-Logik: Der Browser des Gastgebers ist der "Schiedsrichter".
// Er mischt, prüft jeden Zug und schreibt die Handkarten (jeder Spieler darf nur seine eigene lesen).
import * as G from './game.js';
import { db, uid, serverNow, RESERVE_MS, dbRef, get, update, onValue } from './net.js';
import { onChildAdded, ref, set, serverTimestamp } from './fb.js';

let code = null;
let stopActions = null;
let queue = Promise.resolve();
let latestRoom = null;
let ticking = null;

export function hostFor(roomCode, room) {
  latestRoom = room;
  const amHost = room && room.meta && room.meta.hostUid === uid;
  if (amHost && code !== roomCode) start(roomCode);
  if (!amHost && code) stop();
}

function start(roomCode) {
  stop();
  code = roomCode;
  stopActions = onChildAdded(ref(db, `rooms/${code}/actions`), (s) => {
    const id = s.key;
    const a = s.val();
    enqueue(() => processAction(id, a));
  });
  ticking = setInterval(() => enqueue(tick), 2000);
}

export function stop() {
  if (stopActions) stopActions();
  stopActions = null;
  if (ticking) clearInterval(ticking);
  ticking = null;
  code = null;
}

function enqueue(fn) {
  queue = queue.then(fn).catch((e) => console.error('Gastgeber-Fehler', e));
  return queue;
}

const norm = (st) => {
  if (!st) return st;
  st.table = (st.table || []).map((p) => ({ a: p.a, d: p.d || null }));
  st.passed = st.passed || {};
  st.out = st.out || {};
  st.finished = st.finished || [];
  st.drawQueue = st.drawQueue || [];
  st.counts = st.counts || {};
  return st;
};

async function loadGame() {
  const [s, h, d] = await Promise.all([
    get(dbRef(`rooms/${code}/state`)),
    get(dbRef(`hands/${code}`)),
    get(dbRef(`secret/${code}/deck`)),
  ]);
  const hands = h.val() || {};
  for (const k of Object.keys(hands)) hands[k] = hands[k] || [];
  return { state: norm(s.val()), hands, deck: d.val() || [] };
}

function deadlineFor(st) {
  if (st.phase === 'draw') return serverNow() + G.DRAW_MS;
  if (st.phase === 'attack') return serverNow() + G.TURN_MS;
  return null;
}

async function writeGame(res, extra = {}) {
  const st = res.state;
  st.deadline = deadlineFor(st);
  st.turn = G.turnHolder(st);
  const upd = {
    [`rooms/${code}/state`]: st,
    [`secret/${code}/deck`]: res.deck,
    [`roomAges/${code}`]: serverTimestamp(),
    ...extra,
  };
  for (const u of st.order) upd[`hands/${code}/${u}`] = res.hands[u] || [];
  if (st.phase === 'over') {
    const room = latestRoom || {};
    const scores = room.scores || {};
    for (const u of st.order) {
      const old = scores[u] || { points: 0, games: 0 };
      upd[`rooms/${code}/scores/${u}`] = {
        name: (st.names && st.names[u]) || old.name || '?',
        points: (old.points || 0) + ((st.points && st.points[u]) || 0),
        games: (old.games || 0) + 1,
      };
    }
    upd[`rooms/${code}/meta/status`] = 'over';
    upd[`rooms/${code}/meta/lastDurak`] = st.durak || null;
    upd[`secret/${code}/deck`] = null;
  }
  await update(dbRef('/'), upd);
}

async function processAction(id, a) {
  if (!code) return;
  const done = { [`rooms/${code}/actions/${id}`]: null };
  try {
    const g = await loadGame();
    if (!g.state || g.state.phase === 'over') throw new G.RuleError('Gerade läuft keine Runde.');
    const res = G.applyAction(g.state, g.hands, g.deck, { ...a, ts: undefined });
    await writeGame(res, done);
  } catch (e) {
    const msg = e instanceof G.RuleError ? e.message : 'Fehler beim Zug.';
    if (!(e instanceof G.RuleError)) console.error(e);
    await update(dbRef('/'), { ...done, [`rooms/${code}/errors/${a.uid}`]: { msg, ts: serverNow() } });
  }
}

// Neue Runde starten (nur Gastgeber).
export async function startRound(roomCode, room) {
  const seats = room.seats || {};
  const order = [];
  const names = {};
  for (let i = 0; i < 6; i++) if (seats[i]) { order.push(seats[i].uid); names[seats[i].uid] = seats[i].name; }
  if (order.length < 2) throw new Error('Mindestens 2 Spieler nötig.');
  const st0 = room.state;
  const res = G.newGame({ order, names, lastDurak: room.meta.lastDurak || null, round: ((st0 && st0.round) || 0) + 1 });
  const prev = code;
  code = roomCode;
  await update(dbRef('/'), { [`hands/${roomCode}`]: null, [`rooms/${roomCode}/actions`]: null, [`rooms/${roomCode}/errors`]: null });
  await writeGame(res, { [`rooms/${roomCode}/meta/status`]: 'play' });
  code = prev || roomCode;
}

// Alle 2 Sekunden: Zeitlimit prüfen, verlassene Plätze freigeben.
async function tick() {
  if (!code || !latestRoom) return;
  const room = latestRoom;
  const now = serverNow();
  const pres = room.presence || {};
  const gone = (u) => {
    const p = pres[u];
    if (!p) return false; // gerade erst beigetreten
    return p.online === false && now - (p.lastSeen || 0) > RESERVE_MS;
  };
  const st = room.state;
  const playing = st && st.phase !== 'over' && room.meta.status === 'play';

  if (playing) {
    const seated = new Set(Object.values(room.seats || {}).map((s) => s && s.uid));
    // Nur wer seinen Platz verlassen hat, oder wer länger als 4 Minuten weg ist UND gerade dran ist,
    // verliert die Runde. Kurze Aussetzer (z. B. Tab im Hintergrund) schaden niemandem.
    const leaver = st.order.find((u) => u !== uid && !st.out[u] && (!seated.has(u) || (gone(u) && st.turn === u)));
    if (leaver) {
      const g = await loadGame();
      const res = G.applyAction(g.state, g.hands, g.deck, { uid: leaver, type: 'forfeit' });
      await writeGame(res);
      return;
    }
    if (st.deadline && now > st.deadline) {
      const g = await loadGame();
      if (g.state.seq !== st.seq) return;
      try {
        const res = G.applyAction(g.state, g.hands, g.deck, { type: 'timeout' });
        res.state.timedOut = st.turn || null;
        await writeGame(res);
      } catch (e) { console.warn(e); }
      return;
    }
  }

  // Plätze von Leuten freigeben, die länger als 4 Minuten weg sind.
  const upd = {};
  for (const [i, s] of Object.entries(room.seats || {})) {
    if (s && s.uid !== uid && gone(s.uid) && !(playing && st.order.includes(s.uid))) {
      upd[`seats/${i}`] = null; upd[`who/${s.uid}`] = null; upd[`presence/${s.uid}`] = null;
    }
  }
  for (const [i, s] of Object.entries(room.specs || {})) {
    if (s && s.uid !== uid && gone(s.uid)) {
      upd[`specs/${i}`] = null; upd[`who/${s.uid}`] = null; upd[`presence/${s.uid}`] = null;
    }
  }
  if (Object.keys(upd).length) await update(dbRef(`rooms/${code}`), upd);
}
