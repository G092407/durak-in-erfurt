import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
const FB = path.resolve('node_modules/firebase');
const N = +(process.argv[2] || 3);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--window-size=1440,900'] });
const pages = [];
const errors = [];
async function newPage(i) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = r.url();
    const m = u.match(/^https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/(.+)$/);
    if (m) return r.respond({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(path.join(FB, m[1])) });
    r.continue();
  });
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[p${i}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[p${i}] PAGEERROR ${e.message}`));
  return p;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const names = ['Anna', 'Bernd', 'Carla', 'Dieter', 'Erik', 'Frieda'];
const base = 'http://127.0.0.1:8080/?emu=1';
const p0 = await newPage(0); pages.push(p0);
await p0.goto(base); try { await p0.waitForSelector('#gate:not(.hidden), #home:not(.hidden)', {timeout: 15000}); } catch (e) { console.log(errors.join('\n')); await p0.screenshot({path:'/tmp/fail.png'}); process.exit(1); }
await p0.type('#gate-code', 'falsch'); await p0.click('#gate-form button'); await sleep(800);
console.log('Falscher Code ->', await p0.$eval('#gate-msg', (e) => e.textContent));
await p0.$eval('#gate-code', (e) => (e.value = '')); await p0.type('#gate-code', 'kneipe'); await p0.click('#gate-form button');
await p0.waitForSelector('#home:not(.hidden)');
await p0.screenshot({ path: '/tmp/shot-home.png' });
await p0.type('#nick', names[0]); await p0.click('#btn-create');
await p0.waitForFunction(() => document.querySelector('#roomcode').textContent.length === 5);
const code = await p0.$eval('#roomcode', (e) => e.textContent);
console.log('Zimmer', code);
for (let i = 1; i < N + 1; i++) {
  const p = await newPage(i); pages.push(p);
  await p.goto(base + '#' + code); await p.waitForSelector('#gate:not(.hidden)');
  await p.type('#gate-code', 'kneipe'); await p.click('#gate-form button'); await p.waitForSelector('#home:not(.hidden)');
  await p.type('#nick', names[i] || 'Gast' + i); await p.click('#btn-join'); await sleep(1200);
}
// letzter ist Zuschauer
const spec = pages.pop();
await spec.evaluate(() => [...document.querySelectorAll('.side .btn')].find((b) => b.textContent.includes('Zuschauen'))?.click());
await sleep(1500);
await p0.screenshot({ path: '/tmp/shot-lobby.png' }); if (process.argv[3]==='lobby') { await browser.close(); process.exit(0); }
console.log('Sitze:', await p0.evaluate(() => JSON.stringify(window.__durak.room().seats)), 'Zuschauer:', await p0.evaluate(() => JSON.stringify(window.__durak.room().specs)));
// Zuschauer darf keine Hand lesen: Versuch
await p0.evaluate(() => [...document.querySelectorAll('#host-block .btn')][0].click());
await sleep(2500);
await p0.screenshot({ path: '/tmp/shot-deal-mid.png' });
await sleep(1500);
await p0.screenshot({ path: '/tmp/shot-game.png' });
await pages[1].screenshot({ path: '/tmp/shot-game-p1.png' });
await spec.screenshot({ path: '/tmp/shot-spec.png' });
console.log('Zuschauer Hand:', await spec.evaluate(() => JSON.stringify(window.__durak.hand())));
// Sicherheits-Prüfungen
const probe = async (page, label) => page.evaluate(async (code) => {
  const N = await import('/js/net.js'); const F = await import('/js/fb.js');
  const room = window.__durak.room(); const other = room.state.order.find((u) => u !== N.uid);
  const tryIt = async (fn) => { try { await fn(); return 'ERLAUBT'; } catch (e) { return 'verweigert'; } };
  return {
    fremdeHand: await tryIt(() => F.get(F.ref(N.db, `hands/${code}/${other}`))),
    alleHaende: await tryIt(() => F.get(F.ref(N.db, `hands/${code}`))),
    deck: await tryIt(() => F.get(F.ref(N.db, `secret/${code}`))),
    stateSchreiben: await tryIt(() => F.set(F.ref(N.db, `rooms/${code}/state/phase`), 'over')),
    zugangscodeLesen: await tryIt(() => F.get(F.ref(N.db, 'config/accessCode'))),
    zimmerListe: await tryIt(() => F.get(F.ref(N.db, 'rooms'))),
    gastgeberUebernehmen: await tryIt(() => F.set(F.ref(N.db, `rooms/${code}/meta/hostUid`), N.uid)),
    eigeneHand: await tryIt(() => F.get(F.ref(N.db, `hands/${code}/${N.uid}`))),
  };
}, code).then((r) => console.log(label, JSON.stringify(r)));
await probe(pages[1], 'Spieler:');
await probe(spec, 'Zuschauer:');
// Bots
const botStep = () => {
  const D = window.__durak; const s = D.state(); const me = D.uid(); const h = D.hand();
  if (!s || s.phase === 'over' || !s.order.includes(me)) return 'idle';
  if (window.__busy && Date.now() - window.__busy < 1500) return 'busy';
  const rank = (c) => parseInt(c.slice(1)); const suit = (c) => c[0];
  const beats = (d, a) => (suit(d) === suit(a) ? rank(d) > rank(a) : suit(d) === s.trump && suit(a) !== s.trump);
  const go = (a) => { window.__busy = Date.now(); D.send(a); return a.type; };
  if (s.phase === 'draw') return s.drawQueue[0] === me ? go({ type: 'draw' }) : 'wait';
  const unb = s.table.filter((p) => !p.d).length;
  if (me === s.defender && !s.taking && unb) {
    const i = s.table.findIndex((p) => !p.d);
    const c = h.find((c) => beats(c, s.table[i].a));
    if (c && Math.random() < 0.85) return go({ type: 'defend', card: c, target: i });
    return go({ type: 'take' });
  }
  // currentAdder
  let adder = null;
  if (!s.table.length) adder = s.attacker; else for (const u of [s.attacker, s.helper]) { if (u && !s.passed[u] && s.counts[u]) { adder = u; break; } }
  if (adder === me) {
    if (!s.table.length) return go({ type: 'attack', cards: [h[0]] });
    const ranks = new Set(s.table.flatMap((p) => [p.a, p.d].filter(Boolean).map(rank)));
    const c = h.find((c) => ranks.has(rank(c)));
    if (c && unb < s.counts[s.defender] && Math.random() < 0.5) return go({ type: 'attack', cards: [c] });
    return go({ type: 'pass' });
  }
  return 'wait';
};
if (process.argv[3] === 'finale') {
  await sleep(1500);
  const st = await p0.evaluate(() => window.__durak.state());
  const A = st.attacker, B = st.defender;
  const put = (path, v) => fetch(`http://127.0.0.1:9000/${path}.json?ns=demo-durak-default-rtdb`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(v) });
  const ns = { ...st, order: [A, B], helper: null, stockCount: 0, counts: { [A]: 1, [B]: 1 }, table: [], phase: 'attack', passed: {}, drawQueue: [], seq: st.seq + 5, turn: A, move: { type: 'draw' } };
  await put(`hands/${code}/${A}`, ['S5']); await put(`hands/${code}/${B}`, ['S9']); await put(`secret/${code}/deck`, []);
  await put(`rooms/${code}/state`, ns);
  await sleep(1500);
  const pageOf = async (u) => { for (const p of pages) if ((await p.evaluate(() => window.__durak.uid())) === u) return p; };
  const ap = await pageOf(A);
  console.log('A', A, 'uids', await Promise.all(pages.map((p) => p.evaluate(() => window.__durak.uid()))));
  await ap.click('#hand [data-key="S5"]'); await sleep(300);
  await ap.evaluate(() => [...document.querySelectorAll('#controls .btn')][0].click());
  for (const t of [700, 1200, 1900, 2800, 4200]) { await sleep(t - (globalThis.__last || 0)); globalThis.__last = t; await ap.screenshot({ path: `/tmp/finale-${t}.png` }); }
  console.log('Status:', await ap.evaluate(() => window.__durak.room().meta.status), JSON.stringify(await ap.evaluate(() => window.__durak.state().finalTable)));
  console.log('Fehler:', errors.slice(0, 15).join('\n'));
  await browser.close(); process.exit(0);
}
if (process.argv[3] === 'multi') {
  await sleep(1500);
  const st = await p0.evaluate(() => window.__durak.state());
  const att = st.attacker;
  const pageOf = async (u) => { for (const p of pages) if ((await p.evaluate(() => window.__durak.uid())) === u) return p; };
  const ap = await pageOf(att);
  const h = ['S5', 'H5', 'D5', 'C9', 'S11', 'H13', 'D2'];
  await fetch(`http://127.0.0.1:9000/hands/${code}/${att}.json?ns=demo-durak-default-rtdb`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(h) });
  await sleep(1500);
  for (const c of ['S5']) { await ap.click(`#hand [data-key="${c}"]`); await sleep(400); }
  await ap.screenshot({ path: '/tmp/shot-multi-sel.png' });
  const btn = await ap.evaluate(() => [...document.querySelectorAll('#controls .btn')].map((b) => b.textContent + (b.disabled ? ' (aus)' : '')));
  console.log('Knöpfe:', btn);
  await ap.evaluate(() => [...document.querySelectorAll('#controls .btn')].find((b) => b.textContent.startsWith('Alle')).click());
  await sleep(2500);
  console.log('Tisch:', JSON.stringify(await p0.evaluate(() => window.__durak.state().table)));
  await ap.screenshot({ path: '/tmp/shot-multi.png' });
  console.log('Fehler:', errors.slice(0, 15).join('\n'));
  await browser.close(); process.exit(0);
}
if (process.argv[3] === 'migrate') {
  for (let k = 0; k < 20; k++) { for (const p of pages) await p.evaluate(botStep).catch(() => {}); await sleep(300); }
  await pages[1].screenshot({ path: '/tmp/shot-layout-p1.png' });
  const hostBefore = await pages[1].evaluate(() => window.__durak.room().meta.hostUid);
  await pages[0].browserContext().close();
  console.log('Gastgeber weg, andere spielen weiter …');
  const t1 = Date.now();
  while (Date.now() - t1 < 330000) {
    for (const p of pages.slice(1)) await p.evaluate(botStep).catch(() => {});
    const h = await pages[1].evaluate(() => window.__durak.room().meta.hostUid);
    if (h !== hostBefore && !globalThis.__logged) { globalThis.__logged = 1; console.log('Gastgeber gewechselt nach', Math.round((Date.now() - t1) / 1000), 's'); }
    const st = await pages[1].evaluate(() => window.__durak.room().meta.status);
    if (st === 'over') break;
    await sleep(300);
  }
  const r = await pages[1].evaluate(() => { const R = window.__durak.room(); return { host: R.meta.hostUid, me: window.__durak.uid(), status: R.meta.status, durak: R.state.durak, forfeit: R.state.forfeit, seats: Object.values(R.seats || {}).filter(Boolean).map((x) => x.name) }; });
  console.log('vorher', hostBefore, 'nachher', JSON.stringify(r));
  await pages[1].screenshot({ path: '/tmp/shot-migrate.png' });
  console.log('Fehler:', errors.slice(0, 15).join('\n'));
  await browser.close(); process.exit(0);
}
let rounds = 0; let t0 = Date.now(); let shotTaken = false;
while (Date.now() - t0 < 200000) {
  for (const p of pages) await p.evaluate(botStep).catch(() => {});
  const s = await p0.evaluate(() => { const x = window.__durak.state(); return x && { phase: x.phase, seq: x.seq, round: x.round, table: x.table.length, durak: x.durak, status: window.__durak.room().meta.status }; });
  if (!shotTaken && s && s.table >= 2) { await p0.screenshot({ path: '/tmp/shot-battle.png' }); await pages[1].screenshot({ path: '/tmp/shot-battle-p1.png' }); shotTaken = true; }
  if (s && s.status === 'over') {
    rounds++;
    console.log('Runde vorbei, Durak:', s.durak, 'seq', s.seq);
    await sleep(800);
    await p0.screenshot({ path: `/tmp/shot-over${rounds}.png` });
    if (rounds >= 2) break;
    await p0.evaluate(() => [...document.querySelectorAll('#host-block .btn')][0].click());
    await sleep(2500);
    await p0.screenshot({ path: '/tmp/shot-round2.png' });
  }
  await sleep(150);
}
console.log('Punkte:', await p0.evaluate(() => JSON.stringify(window.__durak.room().scores)));
console.log('Fehler:', errors.slice(0, 15).join('\n'));
await browser.close();
