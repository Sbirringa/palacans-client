// src/utils/tinteDaColore.js  [palacan-colori2]
//
// Da un colore qualsiasi a tutte le tinte dell'app aziendale, di giorno e di notte. I conti sono in OKLCH: la luminosita' e'
// quella che vede l'occhio, quindi giallo e blu danno schermate ugualmente leggibili. Dove serve la tinta si scurisce o si
// schiarisce finche' il testo si legge (tests/colori2Azienda): l'amministratore non puo' scegliere un colore sbagliato.
const lineare = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gamma = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const canali = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const inHex = (rgb) => `#${rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

export const eEsadecimale = (c) => /^#[0-9A-Fa-f]{6}$/.test(String(c));

const luce = (hex) => { const [r, g, b] = canali(hex).map(lineare); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrasto = (a, b) => { const [x, y] = [luce(a), luce(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

export function inOklch(hex) {
  const [r, g, b] = canali(hex).map(lineare);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, B), H: Math.atan2(B, A) };
}
function daOklch(L, C, H) {
  // fuori dai colori dello schermo si toglie saturazione, mai luminosita' o tonalita'
  for (let c = C; ; c -= 0.004) {
    const A = Math.max(0, c) * Math.cos(H); const B = Math.max(0, c) * Math.sin(H);
    const [l, m, s] = [L + 0.3963377774 * A + 0.2158037573 * B, L - 0.1055613458 * A - 0.0638541728 * B, L - 0.0894841775 * A - 1.291485548 * B].map((x) => x ** 3);
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c <= 0 || rgb.every((x) => x > -0.0005 && x < 1.0005)) return inHex(rgb.map((x) => gamma(Math.max(0, x))));
  }
}
const stringi = (x, a, b) => Math.min(b, Math.max(a, x));
const finche = (L, passo, C, H, va) => { let hex; for (let x = L; x > 0.05 && x < 0.99; x += passo) { hex = daOklch(x, C, H); if (va(hex)) return hex; } return hex; };

const fatte = new Map();
export function tinteDaColore(colore) {
  const hex = String(colore).toUpperCase();
  if (fatte.has(hex)) return fatte.get(hex);
  const { L, C, H } = inOklch(hex);
  const vicino = H + 0.6;  // la seconda luce: la tonalita' accanto, come nei colori pronti
  const n2 = daOklch(0.27, Math.min(C, 0.018), H);
  const tinte = {
    d: finche(stringi(L, 0.26, 0.45), -0.01, Math.min(C, 0.2), H, (x) => contrasto('#FFFFFF', x) >= 7.2),
    g1: daOklch(stringi(L, 0.5, 0.66), Math.min(C, 0.19), H),
    g2: daOklch(stringi(L - 0.08, 0.42, 0.54), Math.min(C, 0.15), vicino),
    p: finche(stringi(L, 0.8, 0.9), 0.01, Math.min(C, 0.15), H, (x) => contrasto('#101C1B', x) >= 7.2 && contrasto(x, n2) >= 4.6),
    t: finche(0.94, 0.005, Math.min(C, 0.045), H, (x) => contrasto('#566563', x) >= 4.6),
    ts: finche(stringi(L, 0.34, 0.42), -0.01, Math.min(C, 0.13), H, (x) => contrasto('#F4F4F3', x) >= 7),
    n0: daOklch(0.145, Math.min(C, 0.009), H), n1: daOklch(0.185, Math.min(C, 0.012), H), n2,
  };
  if (fatte.size > 60) fatte.clear();  // si scorre il pannello: non si tiene tutto
  fatte.set(hex, tinte);
  return tinte;
}

/* tonalita' (0-360), saturazione e luce (0-1): cosi' ragiona il pannello */
export function daHsv({ h, s, v }) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return inHex([f(5), f(3), f(1)]);
}
export function inHsv(hex) {
  const [r, g, b] = canali(hex); const v = Math.max(r, g, b); const d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: v ? d / v : 0, v };
}
