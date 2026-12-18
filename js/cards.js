// Karten zeichnen und fliegen lassen.
import { rankOf, suitOf } from './game.js';

const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const LABEL = { 11: 'B', 12: 'D', 13: 'K', 14: 'A' };
const FACE = { 11: '♞', 12: '♛', 13: '♚', 14: null };

export function cardEl(c) {
  const el = document.createElement('div');
  fillFace(el, c);
  return el;
}

function fillFace(el, c) {
  const s = suitOf(c), r = rankOf(c);
  const lab = LABEL[r] || String(r);
  el.className = 'card' + (s === 'H' || s === 'D' ? ' red' : '');
  el.title = cardName(c);
  const mid = FACE[r]
    ? `<div class="face">${lab}<span style="font-size:.6em;margin-left:2px">${SYM[s]}</span></div>`
    : `<div class="pip"${r === 14 ? ' style="font-size:calc(var(--cw)*.75)"' : ''}>${SYM[s]}</div>`;
  el.innerHTML = `<div class="crn tl">${lab}<small>${SYM[s]}</small></div>${mid}<div class="crn br">${lab}<small>${SYM[s]}</small></div>`;
}

export function backEl() {
  const el = document.createElement('div');
  el.className = 'card back';
  return el;
}

const NAMES = { S: 'Pik', H: 'Herz', D: 'Karo', C: 'Kreuz' };
const RN = { 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass' };
export function cardName(c) { return `${NAMES[suitOf(c)]} ${RN[rankOf(c)] || rankOf(c)}`; }

// Fliegende Karten: eine Kopie fliegt vom Start- zum Zielrechteck, das echte Ziel wird solange versteckt.
export class Flight {
  constructor(layer) { this.layer = layer; }

  snapshot() {
    const m = new Map();
    document.querySelectorAll('#battle [data-key], #hand [data-key]').forEach((el) => m.set(el.dataset.key, el.getBoundingClientRect()));
    const st = document.getElementById('stock');
    if (st) m.set('stock', st.getBoundingClientRect());
    return m;
  }

  fly({ from, to, toEl, face, delay = 0, flipTo, flipToBack, small }) {
    if (!from) return;
    if (toEl) to = toEl.getBoundingClientRect();
    if (!to || !to.width) return;
    const ghost = face ? cardEl(face) : backEl();
    const probe = toEl || ghost;
    this.layer.append(ghost);
    const gw = ghost.offsetWidth || 80, gh = ghost.offsetHeight || 114;
        let tx, ty, ts = 1;
    if (toEl) {
      ts = Math.min(to.width / gw, 1.2) || 1;
      tx = to.left + to.width / 2 - (gw * ts) / 2; ty = to.top + to.height / 2 - (gh * ts) / 2;
    } else {
      ts = small ? 0.45 : 1;
      tx = to.left + to.width / 2 - (gw * ts) / 2; ty = to.top + to.height / 2 - (gh * ts) / 2;
    }
    const fs = Math.min(from.width / gw, 1.1) || 1;
    const fx = from.left + from.width / 2 - (gw * fs) / 2, fy = from.top + from.height / 2 - (gh * fs) / 2;
    if (toEl) toEl.classList.add('ghosted');
    const spin = (Math.random() - 0.5) * 24;
    ghost.style.transform = `translate(${fx}px, ${fy}px) scale(${fs})`;
    ghost.style.opacity = '0';
    const dur = 520;
    const anim = ghost.animate([
      { transform: `translate(${fx}px, ${fy}px) scale(${fs}) rotate(0deg)`, opacity: 1 },
      { transform: `translate(${(fx + tx) / 2}px, ${Math.min(fy, ty) - 40}px) scale(${(fs + ts) / 2 * 1.08}) rotate(${spin}deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${tx}px, ${ty}px) scale(${ts}) rotate(0deg)`, opacity: 1 },
    ], { duration: dur, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
    if (flipTo) setTimeout(() => fillFace(ghost, flipTo), delay + dur * 0.55);
    if (flipToBack) setTimeout(() => { ghost.className = 'card back'; ghost.innerHTML = ''; }, delay + dur * 0.5);
    anim.onfinish = () => {
      ghost.remove();
      if (toEl) toEl.classList.remove('ghosted');
    };
    void probe;
  }
}
