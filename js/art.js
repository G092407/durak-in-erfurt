// Gezeichnete Kneipe (SVG, 1600×900): Fachwerk, Theke, Wappen, Schild, Lampe, Dielen, Tischkante.
// Wird ersetzt, sobald ein Hintergrundbild (img/kneipe.jpg) vorhanden ist.
import { QUAD } from './scene.js';

const beam = '#4b2e16', beamDark = '#33200e';

function plasterDefs() {
  return `
  <defs>
    <linearGradient id="plaster" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e8dcc2"/><stop offset="1" stop-color="#cdbb97"/>
    </linearGradient>
    <radialGradient id="lampGlow" cx="0.5" cy="0.15" r="0.75">
      <stop offset="0" stop-color="#ffd58a" stop-opacity=".75"/><stop offset=".45" stop-color="#ffc56a" stop-opacity=".18"/><stop offset="1" stop-color="#ffc56a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="panel" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#6a4322"/><stop offset=".5" stop-color="#7d5129"/><stop offset="1" stop-color="#5e3a1c"/>
    </linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3b2512"/><stop offset="1" stop-color="#5a391c"/>
    </linearGradient>
    <linearGradient id="barDark" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#1c120a"/><stop offset="1" stop-color="#3a2613"/>
    </linearGradient>
    <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6b4422"/><stop offset="1" stop-color="#3a220f"/>
    </linearGradient>
    <linearGradient id="enamel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6f0df"/><stop offset="1" stop-color="#e3d6b6"/>
    </linearGradient>
    <linearGradient id="shield" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d42a33"/><stop offset="1" stop-color="#8d1119"/>
    </linearGradient>
    <linearGradient id="carve" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#9a6a37"/><stop offset="1" stop-color="#5a3817"/>
    </linearGradient>
    <linearGradient id="beer" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f3b63c"/><stop offset="1" stop-color="#c77c12"/>
    </linearGradient>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.16  0 0 0 0 0.08  0 0 0 .35 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <filter id="stain"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="3" seed="8"/><feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.36  0 0 0 0 0.22  0 0 0 .28 0"/></filter>
    <filter id="soft"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>`;
}

function wall() {
  const posts = [300, 800, 1300];
  let s = `
  <rect x="0" y="0" width="1600" height="470" fill="url(#plaster)"/>
  <rect x="0" y="0" width="1600" height="470" filter="url(#stain)" opacity=".9"/>`;
  // Fachwerk: Rähm oben, Riegel, Pfosten, Streben
  s += `<g fill="${beam}" stroke="${beamDark}" stroke-width="3">
    <rect x="0" y="0" width="1600" height="26"/>
    <rect x="270" y="150" width="1330" height="22"/>
    ${posts.map((x) => `<rect x="${x - 17}" y="0" width="34" height="470"/>`).join('')}
    <rect x="1555" y="0" width="45" height="470"/>
    <polygon points="317,300 345,300 600,26 572,26"/>
    <polygon points="1283,300 1255,300 1000,26 1028,26"/>
    <polygon points="817,172 845,172 1000,26 972,26" opacity=".0"/>
    <polygon points="1317,300 1345,300 1540,40 1512,40"/>
  </g>`;
  // Lampe (Wandlaterne)
  s += `<ellipse cx="800" cy="210" rx="520" ry="300" fill="url(#lampGlow)"/>
  <g transform="translate(800 40)">
    <rect x="-3" y="-14" width="6" height="40" fill="#222"/>
    <path d="M-34 26 H34 L26 34 H-26 Z" fill="#2a2a2a"/>
    <path d="M-28 34 H28 L22 96 H-22 Z" fill="#ffe2a0" stroke="#2a2a2a" stroke-width="5" opacity=".95"/>
    <line x1="0" y1="34" x2="0" y2="96" stroke="#2a2a2a" stroke-width="3"/>
    <circle cx="0" cy="62" r="13" fill="#fff6d0"/>
    <path d="M-26 96 H26 L18 108 H-18 Z" fill="#2a2a2a"/>
  </g>`;
  // Wappen mit Schnitzrahmen und Band
  s += `<g transform="translate(530 52)">
    <path d="M-20 -6 C-46 -14 -50 22 -28 30 C-56 60 -40 112 -6 128 L60 160 L126 128 C160 112 176 60 148 30 C170 22 166 -14 140 -6 C120 -24 0 -24 -20 -6Z" fill="url(#carve)" stroke="#3a220d" stroke-width="3"/>
    <path d="M0 8 H120 V78 C120 116 92 138 60 150 C28 138 0 116 0 78 Z" fill="url(#shield)" stroke="#e1c27a" stroke-width="3"/>
    <g transform="translate(60 72)" stroke="#f1f1ee" fill="none" stroke-linecap="round">
      <circle r="34" stroke-width="7"/>
      <g stroke-width="6"><line x1="0" y1="-34" x2="0" y2="34"/><line x1="-29.4" y1="-17" x2="29.4" y2="17"/><line x1="-29.4" y1="17" x2="29.4" y2="-17"/></g>
      <circle r="9" fill="#f1f1ee"/>
    </g>
    <path d="M-34 150 Q60 128 154 150 L146 182 Q60 160 -26 182 Z" fill="#d9b779" stroke="#6b4a1d" stroke-width="3"/>
    <text x="60" y="172" text-anchor="middle" font-family="Georgia, serif" font-size="22" font-weight="bold" fill="#4b2e10" letter-spacing="3">ERFURT</text>
  </g>`;
  // Emailleschild Schlunz (eigene Gestaltung)
  s += `<g transform="translate(1000 46) rotate(-1)">
    <rect x="0" y="0" width="250" height="160" rx="10" fill="url(#enamel)" stroke="#3b3b3b" stroke-width="5"/>
    <rect x="10" y="10" width="230" height="140" rx="6" fill="none" stroke="#9b2a1c" stroke-width="2"/>
    ${[18, 232].map((x) => [18, 142].map((y) => `<circle cx="${x}" cy="${y}" r="4" fill="#777"/>`).join('')).join('')}
    <g fill="#6a8d3a"><ellipse cx="36" cy="34" rx="12" ry="7" transform="rotate(-30 36 34)"/><ellipse cx="54" cy="28" rx="11" ry="6" transform="rotate(20 54 28)"/><ellipse cx="44" cy="46" rx="7" ry="10" fill="#8fae4e"/></g>
    <text x="108" y="82" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="40" font-weight="bold" fill="#7a1f14" letter-spacing="1">Schlunz</text>
    <text x="110" y="112" text-anchor="middle" font-family="Georgia, serif" font-size="13" fill="#3a2a1a" letter-spacing="2">ERFURTER BIER</text>
    <text x="110" y="134" text-anchor="middle" font-family="Georgia, serif" font-size="11" fill="#3a2a1a" letter-spacing="3">— FRISCH GEZAPFT —</text>
    <g transform="translate(212 100) scale(.8)"><path d="M-14 -30 H14 L11 26 H-11 Z" fill="url(#beer)" stroke="#8a6a3a" stroke-width="2"/><ellipse cx="0" cy="-31" rx="16" ry="8" fill="#fffaf0"/></g>
  </g>`;
  // Wandvertäfelung
  s += `<rect x="270" y="300" width="1330" height="170" fill="url(#panel)"/>
  <rect x="270" y="300" width="1330" height="14" fill="#3e2611"/>
  <g stroke="#3e2611" stroke-width="4">${Array.from({ length: 27 }, (_, i) => `<line x1="${290 + i * 50}" y1="314" x2="${290 + i * 50}" y2="470"/>`).join('')}</g>
  <rect x="270" y="300" width="1330" height="170" filter="url(#grain)" opacity=".6"/>`;
  return s;
}

function bar() {
  // Durchgang links mit Theke, Zapfhahn, Flaschen, Hocker
  return `<g>
    <rect x="0" y="26" width="283" height="444" fill="url(#barDark)"/>
    <rect x="0" y="60" width="240" height="8" fill="#5a3a1a"/>
    ${Array.from({ length: 9 }, (_, i) => `<rect x="${16 + i * 25}" y="${22 + (i % 2) * 4}" width="10" height="38" rx="3" fill="${['#2f5a2a', '#6b3a1a', '#24402a'][i % 3]}" opacity=".9"/>`).join('')}
    <rect x="0" y="118" width="240" height="8" fill="#5a3a1a"/>
    ${Array.from({ length: 6 }, (_, i) => `<path d="M${22 + i * 34} 116 v-26 q0 -6 6 -6 h10 q6 0 6 6 v26 z" fill="#e7dcc0" opacity=".75"/>`).join('')}
    <polygon points="0,250 250,232 250,262 0,286" fill="#7a4e26"/>
    <polygon points="0,286 250,262 250,470 0,470" fill="#4e3017"/>
    <g stroke="#2e1c0c" stroke-width="3">${[40, 110, 180].map((x) => `<rect x="${x}" y="${300 - x * 0.08}" width="52" height="120" fill="none"/>`).join('')}</g>
    <g transform="translate(150 186)"><rect x="-4" y="0" width="8" height="48" fill="#c79a3d"/><rect x="-22" y="-6" width="44" height="10" rx="4" fill="#d4a94c"/><rect x="-3" y="-34" width="6" height="30" fill="#2a1a0a"/></g>
    <g transform="translate(60 202)"><path d="M-14 0 H14 L11 40 H-11 Z" fill="url(#beer)" opacity=".9"/><ellipse cx="0" cy="0" rx="15" ry="6" fill="#fffaf0"/></g>
    <g stroke="#2b1a0b" stroke-width="10" stroke-linecap="round">
      <line x1="40" y1="350" x2="30" y2="470"/><line x1="96" y1="350" x2="106" y2="470"/>
      <line x1="170" y1="340" x2="162" y2="460"/><line x1="226" y1="340" x2="234" y2="460"/>
    </g>
    <ellipse cx="68" cy="348" rx="40" ry="11" fill="#6a4321"/><ellipse cx="198" cy="338" rx="40" ry="11" fill="#6a4321"/>
    <rect x="270" y="26" width="16" height="444" fill="${beam}"/>
    <rect x="0" y="0" width="283" height="470" fill="#000" opacity=".25"/>
  </g>`;
}

function floor() {
  // Dielen mit Fluchtpunkt in der Bildmitte
  let s = `<rect x="0" y="470" width="1600" height="430" fill="url(#floor)"/>`;
  s += `<g stroke="#24160a" stroke-width="3" opacity=".7">`;
  for (let i = -16; i <= 16; i++) s += `<line x1="${800 + i * 70}" y1="470" x2="${800 + i * 190}" y2="900"/>`;
  s += `</g><rect x="0" y="470" width="1600" height="430" filter="url(#grain)" opacity=".5"/>`;
  s += `<rect x="0" y="462" width="1600" height="14" fill="#2b1a0b"/>`;
  return s;
}

function tableEdge() {
  const [bl, br, fr, fl] = QUAD;
  // Tischkante (Dicke) vorn und seitlich, plus Schatten auf dem Boden
  return `<ellipse cx="800" cy="${fl[1] + 30}" rx="820" ry="60" fill="#000" opacity=".45" filter="url(#soft)"/>
    <polygon points="${fl[0]},${fl[1]} ${fr[0]},${fr[1]} ${fr[0] - 6},${fr[1] + 46} ${fl[0] + 6},${fl[1] + 46}" fill="url(#edge)"/>
    <polygon points="${bl[0]},${bl[1]} ${fl[0]},${fl[1]} ${fl[0] + 6},${fl[1] + 46} ${bl[0] + 2},${bl[1] + 22}" fill="#3e2510"/>
    <polygon points="${br[0]},${br[1]} ${fr[0]},${fr[1]} ${fr[0] - 6},${fr[1] + 46} ${br[0] - 2},${br[1] + 22}" fill="#3e2510"/>`;
}

export function drawBackground(svg) {
  svg.setAttribute('viewBox', '0 0 1600 900');
  svg.innerHTML = plasterDefs() + wall() + bar() + floor() + tableEdge();
}

// Stuhl als Sprite (SVG), Blick von schräg oben. side: back | left | right | front
export function chairSVG(side) {
  const wood = '#6e4522', dark = '#3f2610', light = '#8b5a2e';
  if (side === 'back') {
    return `<svg viewBox="0 0 220 200" width="220" height="200"><g stroke="${dark}" stroke-width="4">
      <rect x="20" y="10" width="14" height="190" fill="${wood}"/><rect x="186" y="10" width="14" height="190" fill="${wood}"/>
      <rect x="20" y="14" width="180" height="26" rx="6" fill="${light}"/><rect x="20" y="70" width="180" height="20" rx="5" fill="${wood}"/>
      <rect x="20" y="122" width="180" height="16" rx="5" fill="${wood}"/></g></svg>`;
  }
  if (side === 'front') {
    return `<svg viewBox="0 0 260 120" width="260" height="120"><g stroke="${dark}" stroke-width="5">
      <rect x="20" y="20" width="220" height="34" rx="10" fill="${light}"/><rect x="26" y="54" width="18" height="70" fill="${wood}"/><rect x="216" y="54" width="18" height="70" fill="${wood}"/></g></svg>`;
  }
  const flip = side === 'right' ? 'scale(-1 1) translate(-200 0)' : '';
  return `<svg viewBox="0 0 200 300" width="200" height="300"><g transform="${flip}" stroke="${dark}" stroke-width="4">
    <polygon points="70,110 190,90 190,120 70,150" fill="${light}"/>
    <rect x="40" y="20" width="16" height="240" fill="${wood}" transform="rotate(-8 48 140)"/>
    <rect x="34" y="40" width="20" height="60" rx="4" fill="${light}" transform="rotate(-8 48 140)"/>
    <rect x="30" y="120" width="20" height="50" rx="4" fill="${wood}" transform="rotate(-8 48 140)"/>
    <polygon points="44,150 160,120 176,140 56,176" fill="${light}"/>
    <line x1="60" y1="176" x2="62" y2="290"/><line x1="170" y1="140" x2="168" y2="270"/></g></svg>`;
}

export function mugSVG(full = true) {
  return `<svg viewBox="0 0 90 120" width="90" height="120">
    <path d="M14 22 H62 L58 112 Q38 118 18 112 Z" fill="${full ? 'url(#beerMug)' : '#e8e0cc'}" stroke="rgba(255,255,255,.55)" stroke-width="3"/>
    <defs><linearGradient id="beerMug" x1="0" x2="1"><stop offset="0" stop-color="#c77c12"/><stop offset=".45" stop-color="#f6c04c"/><stop offset="1" stop-color="#b56e0e"/></linearGradient></defs>
    <path d="M62 38 Q86 40 84 66 Q82 92 59 92" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="8"/>
    <ellipse cx="38" cy="22" rx="27" ry="11" fill="#fffaf0"/>
    <ellipse cx="30" cy="16" rx="14" ry="7" fill="#fff"/>
    <g stroke="rgba(255,255,255,.35)" stroke-width="3">${[24, 36, 48].map((x) => `<line x1="${x}" y1="34" x2="${x - 1}" y2="106"/>`).join('')}</g>
  </svg>`;
}
