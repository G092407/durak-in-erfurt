// Zufalls-Simulation: viele Spiele mit Bots, prüft Kartenerhalt und Regeln.
import * as G from '../js/game.js';

let seed = 1;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (a) => a[Math.floor(rand() * a.length)];

function legalMoves(st, hands, uid) {
  const h = hands[uid];
  const moves = [];
  if (st.phase === 'draw') { if (st.drawQueue[0] === uid) moves.push({ type: 'draw' }); return moves; }
  if (st.phase !== 'attack') return moves;
  const t = st.table;
  const lim = st.counts[st.defender] - G.unbeatenCount(st);
  if (t.length === 0 && uid === st.attacker) {
    for (const c of h) moves.push({ type: 'attack', cards: [c] });
    const byR = {};
    for (const c of h) (byR[G.rankOf(c)] ||= []).push(c);
    for (const r in byR) if (byR[r].length > 1 && byR[r].length <= lim) moves.push({ type: 'attack', cards: byR[r] });
    return moves;
  }
  if (t.length && uid === G.currentAdder(st)) {
    const ranks = G.ranksOnTable(st);
    if (lim > 0) for (const c of h) if (ranks.has(G.rankOf(c))) moves.push({ type: 'attack', cards: [c] });
    moves.push({ type: 'pass' });
  }
  if (uid === st.defender && !st.taking && t.length) {
    t.forEach((p, i) => { if (!p.d) for (const c of h) if (G.beats(c, p.a, st.trump)) moves.push({ type: 'defend', card: c, target: i }); });
    if (G.canTransfer(st, uid, h)) {
      const r = G.rankOf(t[0].a);
      moves.push({ type: 'transfer', cards: [h.find((c) => G.rankOf(c) === r)] });
    }
    moves.push({ type: 'take' });
  }
  return moves;
}

function total(st, hands, deck) {
  let n = deck.length + (st.discardCount || 0);
  for (const u of st.order) n += hands[u].length;
  for (const p of st.table || []) n += p.d ? 2 : 1;
  return n;
}

let games = 0, transfers = 0, timeouts = 0, defenderDurak = 0;
for (let g = 0; g < 3000; g++) {
  const n = 2 + (g % 5);
  const order = Array.from({ length: n }, (_, i) => 'p' + i);
  let { state, hands, deck } = G.newGame({ order, names: {}, rand, lastDurak: g % 3 ? 'p' + (g % n) : null });
  if (state.belehrt && G.nextActive(state, state.attacker) !== 'p' + (g % n)) throw new Error('Durak wird nicht belehrt');
  if (hands.p0.length !== G.handSizeFor(n)) throw new Error('Handgröße');
  let steps = 0;
  while (state.phase !== 'over') {
    if (++steps > 5000) throw new Error('Endlosschleife');
    if (total(state, hands, deck) !== 52) throw new Error('Karten verloren: ' + total(state, hands, deck));
    if (rand() < 0.02) {
      ({ state, hands, deck } = G.applyAction(state, hands, deck, { type: 'timeout' }));
      timeouts++;
      continue;
    }
    const cands = [];
    for (const u of state.order) for (const m of legalMoves(state, hands, u)) cands.push({ ...m, uid: u });
    if (!cands.length) throw new Error('Kein Zug möglich ' + JSON.stringify(state));
    // Bevorzugt verteidigen, damit Spiele nicht nur aus Aufnehmen bestehen.
    const def = cands.filter((m) => m.type === 'defend');
    const m = def.length && rand() < 0.7 ? pick(def) : pick(cands);
    if (m.type === 'transfer') transfers++;
    const before = state;
    ({ state, hands, deck } = G.applyAction(state, hands, deck, m));
    if (state.phase === 'over' && before.defender === state.durak) defenderDurak++;
  }
  // Punkte prüfen
  const pts = Object.values(state.points).sort((a, b) => b - a);
  if (!state.forfeit && state.finished.length !== n - 1) throw new Error('Platzierung unvollständig ' + JSON.stringify(state.finished));
  if (pts[pts.length - 1] !== -1) throw new Error('Durak −1 fehlt');
  if (n === 4 && pts.join() !== '3,2,1,-1') throw new Error('Punkte falsch ' + pts);
  games++;
}

// Gezielte Tests
function expectFail(fn, msg) { try { fn(); } catch (e) { if (e instanceof G.RuleError) return; throw e; } throw new Error('Erwarteter Fehler: ' + msg); }
{
  // Weiterschieben nur wenn Nachbar genug Karten hat
  const st = { phase: 'attack', order: ['a', 'b', 'c'], trump: 'H', handSize: 7, stockCount: 0, discardCount: 0, out: {}, finished: [],
    counts: { a: 3, b: 3, c: 1 }, table: [], passed: {}, taking: false, attacker: 'a', defender: 'b', helper: 'c', drawQueue: [], seq: 1 };
  let hands = { a: ['S5', 'C5', 'D9'], b: ['H5', 'D5', 'S2'], c: ['C2'] };
  let r = G.applyAction(st, hands, [], { uid: 'a', type: 'attack', cards: ['S5'] });
  if (G.canTransfer(r.state, 'b', r.hands.b)) throw new Error('Transfer trotz zu wenig Karten beim Nachbarn');
  // c darf noch nicht nachlegen (a zuerst)
  expectFail(() => G.applyAction(r.state, r.hands, [], { uid: 'c', type: 'attack', cards: ['C2'] }), 'Reihenfolge Nachlegen');
  // 2 Spieler: zurückschieben auf den Angreifer
  const st2 = { ...st, order: ['a', 'b'], counts: { a: 3, b: 3 }, helper: null, firstDefender: 'b' };
  hands = { a: ['S5', 'C9', 'D9'], b: ['H5', 'D7', 'S2'] };
  r = G.applyAction(st2, hands, [], { uid: 'a', type: 'attack', cards: ['S5'] });
  r = G.applyAction(r.state, r.hands, [], { uid: 'b', type: 'transfer', cards: ['H5'] });
  if (r.state.defender !== 'a' || r.state.attacker !== 'b') throw new Error('Zurückschieben falsch');
  // a schlägt -> b (zuerst Angegriffener) greift als Nächster an, nicht a erneut b
  {
    const r2 = G.applyAction({ ...r.state, stockCount: 0 }, { ...r.hands, a: ['S9', 'H9', 'C2'] }, [], { uid: 'a', type: 'defend', card: 'S9', target: 0 });
    const r3 = G.applyAction(r2.state, r2.hands, [], { uid: 'a', type: 'defend', card: 'H9', target: 1 });
    const r4 = G.applyAction(r3.state, r3.hands, [], { uid: 'b', type: 'pass' });
    if (r4.state.attacker !== 'b' || r4.state.defender !== 'a') throw new Error('Nach Weiterschieben falscher Angreifer: ' + r4.state.attacker);
  }
  // Letzter Stich: Verteidiger schlägt mit letzter Karte, beide leer -> Verteidiger ist Durak
  const st3 = { ...st2, counts: { a: 1, b: 1 } };
  r = G.applyAction(st3, { a: ['S5'], b: ['S9'] }, [], { uid: 'a', type: 'attack', cards: ['S5'] });
  if (r.state.phase !== 'over' || r.state.durak !== 'b') throw new Error('Letzte Karte: Verteidiger muss Durak sein');
}
console.log(`OK: ${games} Spiele, ${transfers} Weiterschiebungen, ${timeouts} Zeitüberschreitungen, Verteidiger-Durak ${defenderDurak}`);
