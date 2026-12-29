// scripts/genera-tema-azienda.mjs  [palacan-azienda58]
//
// Dal tema generale (src/styles/palacan-tema.css, scuro) ricava quello delle aziende (src/styles/aziendaTema.css): stesse
// regole, ma i colori fissi diventano le variabili di src/styles/azienda.css (chiaro, scuro, colore dell'azienda).
// Vale solo con <html class="palacan-app az-tema">: l'app personale non cambia. Se cambia il tema generale:
//   node scripts/genera-tema-azienda.mjs            (dalla cartella vite-project; tests/azienda58Tema lo controlla)
import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';

const esa = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const famiglia = ([r, g, b]) => {
  const luce = (r + g + b) / 3;
  const salto = Math.max(r, g, b) - Math.min(r, g, b);
  if (r > 220 && g < 185 && b < 180 && r - g > 65) return 'allarme';
  if (r > 240 && g > 180 && b < 210) return 'ambra';
  if (b > 200 && b - r > 25) return 'accento';
  if (luce > 225) return 'luce';
  if (luce > 105 && salto < 40) return 'tenue';
  if (luce < 72) return 'buio';
  return 'accento';
};
const FONDI = { '#07080e': '--carta', '#0d0f17': '--velo', '#141621': '--rialzo' };

export function traduci(proprieta, valore) {
  const testo = proprieta === 'color' || proprieta === 'caret-color' || proprieta === 'fill';
  const ombra = proprieta === 'box-shadow' || proprieta.startsWith('--tw-shadow');
  const sfumato = /gradient/.test(valore);
  const scelta = (rgb, opaco, originale) => {
    const f = famiglia(rgb);
    if (f === 'allarme') return '--allarme';
    if (f === 'ambra') return sfumato ? '--az' : '--ambra';
    if (f === 'accento') return '--az';
    if (f === 'tenue') return '--mu';
    if (f === 'luce') return !testo && !ombra && opaco && !proprieta.includes('border') ? '--az' : '--ink';
    if (testo) return '--suaz';
    return FONDI[originale] || '--rialzo';
  };
  return valore.replace(/#[0-9a-fA-F]{6}\b|rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/g, (tutto, r, g, b, a) => {
    if (r === undefined) return `var(${scelta(esa(tutto), true, tutto.toLowerCase())})`;
    const rgb = [r, g, b].map(Number);
    if (rgb.every((n) => n < 12)) return ombra ? `rgba(0,24,24,${+(a * 0.26).toFixed(3)})` : tutto;
    return `color-mix(in srgb, var(${scelta(rgb, false, '')}) ${+(a * 100).toFixed(1)}%, transparent)`;
  });
}

export function genera(css) {
  const righe = [];
  const visita = (nodo, rientro) => {
    if (nodo.type === 'atrule') {
      if (nodo.name !== 'media') return;
      const da = righe.length;
      righe.push(`${rientro}@media ${nodo.params} {`);
      nodo.nodes.forEach((n) => visita(n, `${rientro}  `));
      if (righe.length === da + 1) righe.pop(); else righe.push(`${rientro}}`);
      return;
    }
    if (nodo.type !== 'rule') return;
    const selettori = nodo.selectors
      .filter((s) => s.startsWith('html.palacan-app') || s.startsWith('.pa-'))
      .map((s) => (s.startsWith('.pa-') ? `html.palacan-app.az-tema ${s}` : s.replace('html.palacan-app', 'html.palacan-app.az-tema')));
    const voci = nodo.nodes.filter((d) => d.type === 'decl')
      .map((d) => [d, traduci(d.prop, d.value)]).filter(([d, v]) => v !== d.value)
      .map(([d, v]) => `${d.prop}: ${v.replace(/\s+/g, ' ')}${d.important ? ' !important' : ''};`);
    if (selettori.length && voci.length) righe.push(`${rientro}${selettori.join(', ')} { ${voci.join(' ')} }`);
  };
  postcss.parse(css).nodes.forEach((n) => visita(n, ''));
  return `/* GENERATO da scripts/genera-tema-azienda.mjs: non modificare a mano.  [palacan-azienda58] */\n${righe.join('\n')}\n`;
}

if (process.argv[1]?.endsWith('genera-tema-azienda.mjs')) {
  const nuovo = genera(readFileSync('src/styles/palacan-tema.css', 'utf8').replace(/\r\n/g, '\n'));
  writeFileSync('src/styles/aziendaTema.css', nuovo);
  console.log(`aziendaTema.css: ${nuovo.split('\n').length} righe`);
}
