// Verbindung zu Firebase: Anmeldung, Zugangscode, Zimmer, Plätze, Anwesenheit, Züge.
import {
  initializeApp, getAuth, signInAnonymously, onAuthStateChanged, connectAuthEmulator,
  getDatabase, ref, get, set, update, push, onValue, onDisconnect, serverTimestamp,
  runTransaction, query, orderByValue, endAt, connectDatabaseEmulator,
} from './fb.js';
import { firebaseConfig, VERSION } from './config.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_SEATS = 6;
export const MAX_SPECS = 4;
export const RESERVE_MS = 4 * 60 * 1000;
const STALE_MS = 12 * 60 * 60 * 1000;

export let db = null;
export let uid = null;
let offset = 0;
export const serverNow = () => Date.now() + offset;

export async function init() {
  const params = new URLSearchParams(location.search);
  const emu = params.get('emu');
  const cfg = emu ? { ...firebaseConfig, apiKey: 'demo', projectId: 'demo-durak', databaseURL: `http://127.0.0.1:9000?ns=demo-durak-default-rtdb` } : firebaseConfig;
  const app = initializeApp(cfg);
  const auth = getAuth(app);
  db = getDatabase(app);
  if (emu) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectDatabaseEmulator(db, '127.0.0.1', 9000);
  }
  onValue(ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  await new Promise((resolve, reject) => {
    const stop = onAuthStateChanged(auth, async (user) => {
      if (user) { uid = user.uid; stop(); resolve(); }
    });
    signInAnonymously(auth).catch(reject);
  });
  return uid;
}

const r = (p) => ref(db, p);

// ---------- Zugangscode ----------

// Prüft, ob dieser Browser schon mit gültigem Code freigeschaltet ist.
export async function isMember() {
  try {
    await get(r('rooms/AAAAA/meta'));
    return true;
  } catch {
    return false;
  }
}

export async function enterAccessCode(code) {
  try {
    await set(r('members/' + uid), String(code).trim());
    return true;
  } catch {
    return false;
  }
}

// ---------- Zimmer ----------

export function randomCode() {
  const u = new Uint32Array(5);
  crypto.getRandomValues(u);
  return Array.from(u, (x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

export async function createRoom(name) {
  for (let tries = 0; tries < 5; tries++) {
    const code = randomCode();
    try {
      await set(r(`rooms/${code}/meta`), { hostUid: uid, created: serverTimestamp(), status: 'lobby', version: VERSION });
    } catch {
      continue; // Code schon vergeben
    }
    await set(r('roomAges/' + code), serverTimestamp());
    await takeSeat(code, 0, name, null);
    return code;
  }
  throw new Error('Zimmer konnte nicht angelegt werden.');
}

export async function roomExists(code) {
  if (!/^[A-Z0-9]{5}$/.test(code)) return false;
  try {
    const s = await get(r(`rooms/${code}/meta`));
    return s.exists();
  } catch {
    return false;
  }
}

export function watchRoom(code, cb) {
  return onValue(r('rooms/' + code), (s) => cb(s.val()), () => cb(null));
}

export function watchHand(code, cb) {
  return onValue(r(`hands/${code}/${uid}`), (s) => cb(s.val() || []), () => cb([]));
}

// Platz nehmen (Spieler) – gibt einen evtl. alten Platz im selben Schritt frei.
export async function takeSeat(code, i, name, room) {
  const upd = {};
  const mine = room && room.who && room.who[uid];
  if (mine) upd[mine[0] === 'p' ? `seats/${mine.slice(1)}` : `specs/${mine.slice(1)}`] = null;
  upd[`seats/${i}`] = { uid, name };
  upd[`who/${uid}`] = 'p' + i;
  await update(r('rooms/' + code), upd);
  startPresence(code);
}

export async function takeSpec(code, i, name, room) {
  const upd = {};
  const mine = room && room.who && room.who[uid];
  if (mine) upd[mine[0] === 'p' ? `seats/${mine.slice(1)}` : `specs/${mine.slice(1)}`] = null;
  upd[`specs/${i}`] = { uid, name };
  upd[`who/${uid}`] = 's' + i;
  await update(r('rooms/' + code), upd);
  startPresence(code);
}

let presenceRoom = null;
let stopConnected = null;
export function startPresence(code) {
  if (presenceRoom === code) return;
  presenceRoom = code;
  if (stopConnected) stopConnected();
  const pres = r(`rooms/${code}/presence/${uid}`);
  stopConnected = onValue(r('.info/connected'), async (s) => {
    if (s.val() !== true) return;
    await onDisconnect(pres).set({ online: false, lastSeen: serverTimestamp() });
    await set(pres, { online: true, lastSeen: serverTimestamp() });
  });
}

// Kommt der Tab aus dem Hintergrund zurück, melden wir uns sofort wieder als anwesend.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && presenceRoom) {
    set(r(`rooms/${presenceRoom}/presence/${uid}`), { online: true, lastSeen: serverTimestamp() }).catch(() => {});
  }
});

export function stopPresence() {
  if (stopConnected) stopConnected();
  stopConnected = null;
  presenceRoom = null;
}

// Zimmer verlassen. Gastgeber übergibt an jemand anderen oder löscht das Zimmer.
export async function leaveRoom(code, room) {
  const mine = room && room.who && room.who[uid];
  const isHost = room && room.meta && room.meta.hostUid === uid;
  const pres = r(`rooms/${code}/presence/${uid}`);
  stopPresence();
  await onDisconnect(pres).cancel().catch(() => {});
  if (isHost) {
    const others = [];
    for (const [i, s] of Object.entries(room.seats || {})) if (s && s.uid !== uid) others.push(s.uid);
    if (others.length === 0) {
      // Niemand mehr am Tisch: alles löschen (Datensparsamkeit).
      await update(r('/'), { [`rooms/${code}`]: null, [`hands/${code}`]: null, [`secret/${code}`]: null, [`roomAges/${code}`]: null });
      return;
    }
    const online = others.filter((u) => room.presence && room.presence[u] && room.presence[u].online);
    const upd = {};
    if (mine) upd[mine[0] === 'p' ? `seats/${mine.slice(1)}` : `specs/${mine.slice(1)}`] = null;
    upd[`who/${uid}`] = null;
    upd[`presence/${uid}`] = null;
    upd['meta/hostUid'] = (online[0] || others[0]);
    await update(r('rooms/' + code), upd);
    return;
  }
  const upd = {};
  if (mine) upd[mine[0] === 'p' ? `seats/${mine.slice(1)}` : `specs/${mine.slice(1)}`] = null;
  await update(r('rooms/' + code), upd).catch(() => {});
  await set(r(`rooms/${code}/who/${uid}`), null).catch(() => {});
  await set(pres, null).catch(() => {});
}

export async function sendAction(code, action) {
  await push(r(`rooms/${code}/actions`), { ...action, uid, ts: serverTimestamp() });
}

// Gastgeber ist länger als 4 Minuten weg: der erste anwesende Spieler übernimmt.
export async function claimHost(code) {
  try {
    await set(r(`rooms/${code}/meta/hostUid`), uid);
    return true;
  } catch {
    return false;
  }
}

// Alte, verwaiste Zimmer (über 12 Stunden ohne Aktivität) löschen.
export async function cleanupStale() {
  try {
    const q = query(r('roomAges'), orderByValue(), endAt(serverNow() - STALE_MS - 60000));
    const s = await get(q);
    const upd = {};
    s.forEach((c) => {
      const k = c.key;
      upd[`rooms/${k}`] = null; upd[`hands/${k}`] = null; upd[`secret/${k}`] = null; upd[`roomAges/${k}`] = null;
    });
    if (Object.keys(upd).length) await update(r('/'), upd);
  } catch (e) {
    console.warn('Aufräumen nicht möglich', e);
  }
}

export { r as dbRef, get, update, set, onValue, runTransaction, serverTimestamp };
