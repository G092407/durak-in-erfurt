// Die Kneipen-Szene: feste Bühne 1600×900, Tisch als echte Perspektiv-Ebene.
// Alles, was auf dem Tisch liegt, wird in Tisch-Koordinaten (PW×PH) gesetzt und per
// Homographie (matrix3d) in die Szene projiziert. Für ein Hintergrundbild müssen nur
// die vier Tischecken (QUAD) angepasst werden.

export const SW = 1600, SH = 900;   // Bühne
export const PW = 1400, PH = 800;   // Tischfläche

// Tischecken in Bühnen-Koordinaten: hinten links, hinten rechts, vorne rechts, vorne links
export let QUAD = [[352, 352], [1248, 352], [1540, 850], [60, 850]];

// 3×3-Homographie, die das Rechteck (0,0)-(w,h) auf das Viereck q abbildet.
function homography(w, h, q) {
  const src = [[0, 0], [w, 0], [w, h], [0, h]];
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gauß-Elimination
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const m = b.map((v, i) => v / A[i][i]);
  return [m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], 1];
}

let H = homography(PW, PH, QUAD);

export function setQuad(q) { QUAD = q; H = homography(PW, PH, QUAD); }

export function planeTransform() {
  const [a, b, c, d, e, f, g, hh, i] = H;
  return `matrix3d(${a},${d},0,${g},${b},${e},0,${hh},0,0,1,0,${c},${f},0,${i})`;
}

// Tisch-Punkt -> Bühnen-Punkt (und lokaler Maßstab, für Größen von 2D-Elementen)
export function project(x, y) {
  const [a, b, c, d, e, f, g, hh, i] = H;
  const w = g * x + hh * y + i;
  const px = (a * x + b * y + c) / w, py = (d * x + e * y + f) / w;
  const w2 = g * (x + 10) + hh * y + i;
  const px2 = (a * (x + 10) + b * y + c) / w2;
  return { x: px, y: py, s: (px2 - px) / 10 };
}

// Bühne an das Fenster anpassen (ganzes Bild sichtbar, ggf. Ränder).
export function fitStage(el) {
  const fit = () => {
    const s = Math.min(window.innerWidth / SW, window.innerHeight / SH);
    el.style.transform = `translate(${(window.innerWidth - SW * s) / 2}px, ${(window.innerHeight - SH * s) / 2}px) scale(${s})`;
    el.dataset.scale = s;
  };
  window.addEventListener('resize', fit);
  fit();
}

// Plätze rund um den Tisch: Weg vom linken vorderen Eck über links, hinten, rechts.
// t in (0,1). Liefert Tisch-Punkt am Rand (etwas nach innen) und die Drehung der Karten.
export function edgeSpot(t) {
  const inset = 120;
  const L = PH - inset, T = PW, R = PH - inset;   // Längen der drei Kanten
  let d = t * (L + T + R);
  if (d < L) return { x: 70, y: PH - inset - d * 0.92, rot: 90, side: 'left' };
  d -= L;
  if (d < T) return { x: Math.max(200, Math.min(PW - 200, d)), y: 70, rot: 180, side: 'back' };
  d -= T;
  return { x: PW - 70, y: inset + d * 0.92 - 40, rot: -90, side: 'right' };
}

export function seatSpots(n) {
  // n Gegner gleichmäßig verteilt, an den Enden etwas Abstand
  if (n === 1) return [edgeSpot(0.5)];
  const out = [];
  for (let k = 0; k < n; k++) out.push(edgeSpot(0.12 + (0.76 * k) / (n - 1)));
  return out;
}
