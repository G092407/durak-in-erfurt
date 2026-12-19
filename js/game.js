// Durak in Erfurt – reine Spiellogik (ohne Firebase, ohne Oberfläche).
// Karten: Farbe + Wert, z. B. "H14" = Herz-Ass, "S10" = Pik-10.
// Farben: S = Pik, H = Herz, D = Karo, C = Kreuz. Werte 2..14 (11 Bube, 12 Dame, 13 König, 14 Ass).

export const SUITS = ['S', 'H', 'D', 'C'];
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
export const TURN_MS = 5 * 60 * 1000; // 5 Minuten pro Zug
export const DRAW_MS = 30 * 1000; // Aufziehen: nach 30 s automatisch

export const suitOf = (c) => c[0];
export const rankOf = (c) => parseInt(c.slice(1), 10);

export function handSizeFor(n) {
  if (n <= 4) return 7;
  if (n === 5) return 6;
  return 5;
}

export function fullDeck() {
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push(s + r);
  return d;
}

export function shuffle(arr, rand = cryptoRandom) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cryptoRandom() {
  const c = globalThis.crypto;
  if (c && c.getRandomValues) {
    const u = new Uint32Array(1);
    c.getRandomValues(u);
    return u[0] / 4294967296;
  }
  return Math.random();
}

export function beats(def, att, trump) {
  if (suitOf(def) === suitOf(att)) return rankOf(def) > rankOf(att);
  return suitOf(def) === trump && suitOf(att) !== trump;
}

export class RuleError extends Error {}
const fail = (msg) => { throw new RuleError(msg); };

// ---------- Hilfsfunktionen auf dem Zustand ----------

export const isOut = (st, uid) => !!(st.out && st.out[uid]);
export const activePlayers = (st) => st.order.filter((u) => !isOut(st, u));

export function nextActive(st, uid) {
  const n = st.order.length;
  let i = st.order.indexOf(uid);
  for (let k = 1; k <= n; k++) {
    const u = st.order[(i + k) % n];
    if (u !== uid && !isOut(st, u)) return u;
  }
  return null;
}

export function prevInOrder(order, uid) {
  const i = order.indexOf(uid);
  return order[(i - 1 + order.length) % order.length];
}

export const tableOf = (st) => st.table || [];
export const unbeatenCount = (st) => tableOf(st).filter((p) => !p.d).length;
export function ranksOnTable(st) {
  const s = new Set();
  for (const p of tableOf(st)) {
    s.add(rankOf(p.a));
    if (p.d) s.add(rankOf(p.d));
  }
  return s;
}

// Wer darf gerade nachlegen? Erst der Hauptangreifer, danach der andere Nachbar.
export function currentAdder(st) {
  if (tableOf(st).length === 0) return st.attacker;
  for (const u of [st.attacker, st.helper]) {
    if (!u) continue;
    if (st.passed && st.passed[u]) continue;
    if (!st.counts[u]) continue;
    return u;
  }
  return null;
}

// Wer ist "am Zug" (für Zeitlimit und Hervorhebung)?
export function turnHolder(st) {
  if (st.phase === 'draw') return (st.drawQueue || [])[0] || null;
  if (st.phase !== 'attack') return null;
  if (tableOf(st).length === 0) return st.attacker;
  if (!st.taking && unbeatenCount(st) > 0) return st.defender;
  return currentAdder(st);
}

export function canTransfer(st, uid, hand) {
  if (st.phase !== 'attack' || uid !== st.defender || st.taking) return false;
  const t = tableOf(st);
  if (t.length === 0 || t.some((p) => p.d)) return false;
  const r = rankOf(t[0].a);
  const matching = hand.filter((c) => rankOf(c) === r).length;
  if (!matching) return false;
  const nd = nextActive(st, uid);
  return !!nd && st.counts[nd] >= t.length + 1;
}

// ---------- Spielstart ----------

export function newGame({ order, names, lastDurak, round, rand }) {
  const n = order.length;
  if (n < 2 || n > 6) fail('Es werden 2 bis 6 Spieler benötigt.');
  const handSize = handSizeFor(n);
  const deck = shuffle(fullDeck(), rand);
  const hands = {};
  for (const u of order) hands[u] = [];
  for (let k = 0; k < handSize; k++) for (const u of order) hands[u].push(deck.pop());
  // deck[0] liegt unten, offen: der Trumpf. Gezogen wird von hinten (oben).
  const trumpCard = deck[0];
  const trump = suitOf(trumpCard);

  let attacker;
  let belehrt = false;
  let lowestTrump = null;
  if (lastDurak && order.includes(lastDurak)) {
    attacker = prevInOrder(order, lastDurak);
    belehrt = true;
  } else {
    let best = null;
    for (const u of order) for (const c of hands[u]) {
      if (suitOf(c) === trump && (!best || rankOf(c) < best.r)) best = { u, r: rankOf(c), c };
    }
    attacker = best ? best.u : order[Math.floor((rand || cryptoRandom)() * n)];
    lowestTrump = best ? best.c : null;
  }

  const st = {
    phase: 'attack',
    round: round || 1,
    order,
    names,
    handSize,
    trump,
    trumpCard,
    stockCount: deck.length,
    discardCount: 0,
    counts: Object.fromEntries(order.map((u) => [u, hands[u].length])),
    out: {},
    finished: [],
    table: [],
    passed: {},
    taking: false,
    drawQueue: [],
    belehrt,
    lastDurak: lastDurak || null,
    lowestTrump,
    seq: 1,
    move: { type: 'deal' },
  };
  setRoles(st, attacker);
  return { state: st, hands, deck };
}

function setRoles(st, attacker) {
  if (isOut(st, attacker)) attacker = nextActive(st, attacker);
  st.attacker = attacker;
  st.defender = nextActive(st, attacker);
  const h = nextActive(st, st.defender);
  st.helper = h && h !== attacker ? h : null;
  st.table = [];
  st.passed = {};
  st.taking = false;
  st.phase = 'attack';
  st.firstDefender = st.defender;
  st.transferred = false;
}

// ---------- Züge ----------
// applyAction verändert nichts am Eingang, sondern liefert neue Objekte zurück.

export function applyAction(state, handsIn, deckIn, action) {
  const st = structuredClone(state);
  const hands = structuredClone(handsIn);
  for (const u of st.order) if (!hands[u]) hands[u] = [];
  let deck = (deckIn || []).slice();
  st.table = st.table || [];
  st.passed = st.passed || {};
  st.out = st.out || {};
  st.finished = st.finished || [];
  st.drawQueue = st.drawQueue || [];
  const { uid, type } = action;
  const hand = hands[uid];

  if (st.phase === 'over') fail('Die Runde ist schon vorbei.');
  if (type !== 'timeout' && type !== 'forfeit' && !st.order.includes(uid)) fail('Du spielst nicht mit.');

  const takeFromHand = (cards) => {
    if (!Array.isArray(cards) || cards.length === 0) fail('Keine Karte gewählt.');
    if (new Set(cards).size !== cards.length) fail('Doppelte Karte.');
    for (const c of cards) if (!hand.includes(c)) fail('Diese Karte hast du nicht.');
    hands[uid] = hand.filter((c) => !cards.includes(c));
  };

  st.move = { type, uid, cards: action.cards || (action.card ? [action.card] : []), target: action.target ?? null };
  st.belehrt = false;

  switch (type) {
    case 'attack': {
      if (st.phase !== 'attack') fail('Gerade wird nicht angegriffen.');
      const cards = action.cards;
      const t = st.table;
      if (t.length === 0) {
        if (uid !== st.attacker) fail('Du bist nicht der Angreifer.');
        const r = rankOf(cards[0]);
        if (!cards.every((c) => rankOf(c) === r)) fail('Zum Anfang nur Karten mit gleichem Wert.');
      } else {
        if (uid !== currentAdder(st)) fail('Du darfst gerade nicht nachlegen.');
        const ranks = ranksOnTable(st);
        if (!cards.every((c) => ranks.has(rankOf(c)))) fail('Nachlegen nur mit Werten, die schon auf dem Tisch liegen.');
      }
      if (unbeatenCount(st) + cards.length > st.counts[st.defender]) fail('So viele Karten kann der Verteidiger nicht schlagen.');
      takeFromHand(cards);
      for (const c of cards) t.push({ a: c, d: null });
      st.passed = {};
      break;
    }
    case 'defend': {
      if (st.phase !== 'attack' || uid !== st.defender) fail('Du bist nicht der Verteidiger.');
      if (st.taking) fail('Du nimmst bereits auf.');
      const pair = st.table[action.target];
      if (!pair || pair.d) fail('Diese Karte ist schon geschlagen.');
      if (!beats(action.card, pair.a, st.trump)) fail('Diese Karte sticht nicht.');
      takeFromHand([action.card]);
      pair.d = action.card;
      st.passed = {};
      break;
    }
    case 'transfer': {
      if (!canTransfer(st, uid, hand)) fail('Weiterschieben geht gerade nicht.');
      const r = rankOf(st.table[0].a);
      const cards = action.cards;
      if (!cards.every((c) => rankOf(c) === r)) fail('Zum Weiterschieben brauchst du den gleichen Wert.');
      const nd = nextActive(st, uid);
      if (st.counts[nd] < st.table.length + cards.length) fail('Der Nachbar hat nicht genug Karten.');
      takeFromHand(cards);
      for (const c of cards) st.table.push({ a: c, d: null });
      st.attacker = uid;
      st.defender = nd;
      const h = nextActive(st, nd);
      st.helper = h && h !== uid ? h : null;
      st.passed = {};
      st.transferred = true;
      st.move.newDefender = nd;
      break;
    }
    case 'take': {
      if (st.phase !== 'attack' || uid !== st.defender) fail('Du bist nicht der Verteidiger.');
      if (st.table.length === 0) fail('Es liegt nichts zum Aufnehmen.');
      if (st.taking) fail('Du nimmst bereits auf.');
      st.taking = true;
      st.passed = {};
      break;
    }
    case 'pass': {
      if (st.phase !== 'attack' || st.table.length === 0) fail('Jetzt kannst du nicht aussetzen.');
      if (uid !== currentAdder(st)) fail('Du bist gerade nicht dran.');
      st.passed[uid] = true;
      break;
    }
    case 'draw': {
      if (st.phase !== 'draw' || st.drawQueue[0] !== uid) fail('Du bist noch nicht mit Aufziehen dran.');
      deck = drawFor(st, hands, deck, uid);
      st.drawQueue.shift();
      deck = autoSkipDraws(st, hands, deck);
      syncCounts(st, hands);
      st.seq = (st.seq || 0) + 1;
      return { state: st, hands, deck };
    }
    case 'timeout': {
      return applyTimeout(state, handsIn, deckIn);
    }
    case 'forfeit': {
      st.phase = 'over';
      st.durak = action.uid;
      st.forfeit = true;
      st.finished = [];
      st.move = { type: 'forfeit', uid: action.uid };
      return { state: finalize(st, hands), hands, deck };
    }
    default:
      fail('Unbekannter Zug.');
  }

  st.stockCount = deck.length;
  syncCounts(st, hands);
  markOuts(st);
  advance(st, hands);
  if (st.phase === 'draw') deck = autoSkipDraws(st, hands, deck);
  st.stockCount = deck.length;
  syncCounts(st, hands);
  st.seq = (st.seq || 0) + 1;
  return { state: st, hands, deck };
}

function syncCounts(st, hands) {
  for (const u of st.order) st.counts[u] = (hands[u] || []).length;
}

function markOuts(st) {
  if (st.stockCount > 0) return;
  for (const u of st.order) {
    if (!isOut(st, u) && st.counts[u] === 0) {
      st.out[u] = true;
      st.finished.push(u);
    }
  }
}

function checkGameOver(st) {
  if (st.stockCount > 0) return false;
  const left = activePlayers(st);
  if (left.length > 1) return false;
  st.phase = 'over';
  if (left.length === 1) {
    st.durak = left[0];
  } else {
    // Alle gleichzeitig ohne Karten: Wer zuletzt noch Karten hatte (der Verteidiger), ist der Durak.
    const last = st.defender && st.finished.includes(st.defender) ? st.defender : st.finished[st.finished.length - 1];
    st.durak = last;
    st.finished = st.finished.filter((u) => u !== last);
  }
  return true;
}

// Prüft nach jedem Zug, ob der Angriff vorbei ist.
function advance(st, hands) {
  if (st.phase === 'draw') return;
  if (checkGameOver(st)) { finalize(st, hands); return; }
  const t = st.table;
  if (t.length === 0) return;
  // Angreifer ohne Karten setzen automatisch aus.
  const unb = unbeatenCount(st);
  const adder = currentAdder(st);
  const defCards = st.counts[st.defender];
  if (st.taking) {
    if (!adder || unb >= defCards) endBout(st, hands, true);
  } else if (unb === 0) {
    if (!adder || defCards === 0) endBout(st, hands, false);
  }
}

function endBout(st, hands, took) {
  const cards = [];
  for (const p of st.table) { cards.push(p.a); if (p.d) cards.push(p.d); }
  const def = st.defender;
  if (took) {
    hands[def] = hands[def].concat(cards);
  } else {
    st.discardCount = (st.discardCount || 0) + cards.length;
  }
  st.lastBout = { took, defender: def, cards, seq: st.seq, pairs: st.table.map((p) => ({ a: p.a, d: p.d || null })) };
  st.table = [];
  st.passed = {};
  st.taking = false;
  syncCounts(st, hands);
  // Wer eben noch Karten auf dem Tisch hatte, aber jetzt keine mehr, ist raus (nur ohne Stapel).
  if (!took) markOuts(st);
  if (checkGameOver(st)) { finalize(st, hands); return; }

  st.nextAttacker = took ? nextActive(st, def) : (isOut(st, def) ? nextActive(st, def) : def);
  // Hausregel: Wurde weitergeschoben und landet der Angriff am Ende NICHT wieder beim zuerst
  // Angegriffenen, ist dieser als Nächster mit Angreifen dran (er wird nicht erneut angegriffen).
  const first = st.firstDefender;
  if (st.transferred && first && first !== def) {
    st.nextAttacker = isOut(st, first) ? nextActive(st, first) : first;
  }

  // Aufziehen: Hauptangreifer, dann die anderen im Uhrzeigersinn, Verteidiger zuletzt.
  const q = [];
  if (st.stockCount > 0) {
    const seen = new Set();
    const push = (u) => { if (u && !seen.has(u) && u !== def && !isOut(st, u)) { seen.add(u); q.push(u); } };
    push(st.attacker);
    push(st.helper);
    const i = st.order.indexOf(st.attacker);
    for (let k = 1; k < st.order.length; k++) push(st.order[(i + k) % st.order.length]);
    if (!isOut(st, def)) q.push(def);
  }
  st.drawQueue = q.filter((u) => st.counts[u] < st.handSize);
  if (st.drawQueue.length) {
    st.phase = 'draw';
  } else {
    startNextBout(st);
  }
}

function drawFor(st, hands, deck, uid) {
  const need = Math.max(0, st.handSize - hands[uid].length);
  const got = [];
  for (let k = 0; k < need && deck.length; k++) got.push(deck.pop());
  hands[uid] = hands[uid].concat(got);
  st.move = { type: 'draw', uid, n: got.length };
  st.stockCount = deck.length;
  return deck;
}

// Spieler, die nichts mehr ziehen müssen oder können, werden übersprungen.
function autoSkipDraws(st, hands, deck) {
  while (st.drawQueue.length) {
    const u = st.drawQueue[0];
    if (deck.length === 0 || hands[u].length >= st.handSize) st.drawQueue.shift();
    else break;
  }
  if (st.drawQueue.length === 0) {
    st.stockCount = deck.length;
    syncCounts(st, hands);
    markOuts(st);
    if (checkGameOver(st)) finalize(st, hands);
    else startNextBout(st);
  }
  return deck;
}

function startNextBout(st) {
  const a = st.nextAttacker;
  st.drawQueue = [];
  setRoles(st, a);
  if (!st.defender) { checkGameOver(st); }
}

// Punkte: Vorletzter 1 Punkt, davor jeweils +1. Durak −1.
export function finalize(st) {
  st.phase = 'over';
  // Die letzten Karten bleiben sichtbar liegen (für den Rauch-Effekt am Ende).
  const t = st.table || [];
  st.finalTable = t.length ? t.map((p) => ({ a: p.a, d: p.d || null })) : ((st.lastBout && st.lastBout.seq === st.seq && st.lastBout.pairs) || []);
  st.table = [];
  st.drawQueue = [];
  const pts = {};
  if (!st.forfeit) {
    const n = st.order.length;
    st.finished.forEach((u, k) => { pts[u] = n - 1 - k; });
  }
  if (st.durak) pts[st.durak] = -1;
  st.points = pts;
  return st;
}

// ---------- Zeitlimit ----------

export function applyTimeout(state, hands, deck) {
  const st = state;
  const who = turnHolder(st);
  if (!who) fail('Niemand ist am Zug.');
  if (st.phase === 'draw') return applyAction(st, hands, deck, { uid: who, type: 'draw' });
  if (tableOf(st).length === 0) {
    // Angreifer spielt automatisch seine niedrigste Karte (möglichst kein Trumpf).
    const h = hands[who].slice().sort((x, y) => sortKey(x, st.trump) - sortKey(y, st.trump));
    return applyAction(st, hands, deck, { uid: who, type: 'attack', cards: [h[0]] });
  }
  if (who === st.defender) return applyAction(st, hands, deck, { uid: who, type: 'take' });
  return applyAction(st, hands, deck, { uid: who, type: 'pass' });
}

export function sortKey(c, trump) {
  return (suitOf(c) === trump ? 100 : 0) + rankOf(c) + SUITS.indexOf(suitOf(c)) * 0.01;
}

export function sortHand(hand, trump) {
  return hand.slice().sort((a, b) => sortKey(a, trump) - sortKey(b, trump));
}
