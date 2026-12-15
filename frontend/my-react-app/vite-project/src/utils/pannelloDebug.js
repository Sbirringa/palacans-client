// src/utils/pannelloDebug.js  [palacan-debug2] [palacan-d1diag]
//
// Il pannello di diagnostica (?debug=1) si accendeva solo con l'indirizzo: l'app aperta dalla Home dell'iPhone non ha la
// barra dell'indirizzo, quindi sull'iPhone non si poteva mai vedere (registro dell'account, notifiche, recapito).
// Ora resta acceso su questo dispositivo finche' non lo si spegne: ?debug=1 lo accende, ?debug=0 lo spegne, e dentro
// l'app 5 tocchi rapidi sul titolo "I miei dispositivi" (menu dell'account) lo accendono o lo spengono [palacan-disp2]. Nessun dato in piu': mostra
// solo le righe di diagnostica (parole fisse e numeri).
// [palacan-d1diag] Come il "registro di debug" di Signal: c'e' anche nell'app pubblica, ma solo se lo accendi tu, e si
// spegne da solo dopo DURATA_PANNELLO_MS (24 ore). Prima restava acceso per sempre: un pannello dimenticato mostrava a
// chiunque guardasse lo schermo le righe di diagnostica. Acceso prima di questa versione (senza scadenza): 24 ore da ora.

const CHIAVE = 'palacan_debug';
const CHIAVE_SCADENZA = 'palacan_debug_scade';  // [palacan-d1diag]
export const DURATA_PANNELLO_MS = 24 * 3600 * 1000;  // [palacan-d1diag]

function accendi(ora) {  // [palacan-d1diag]
  localStorage.setItem(CHIAVE, '1');
  localStorage.setItem(CHIAVE_SCADENZA, String(ora + DURATA_PANNELLO_MS));
}

function spegni() {  // [palacan-d1diag]
  localStorage.removeItem(CHIAVE);
  localStorage.removeItem(CHIAVE_SCADENZA);
}

function accesoAdesso(ora) {  // [palacan-d1diag]
  if (localStorage.getItem(CHIAVE) !== '1') return false;
  const scade = Number(localStorage.getItem(CHIAVE_SCADENZA));
  if (!Number.isFinite(scade) || scade <= 0) {
    localStorage.setItem(CHIAVE_SCADENZA, String(ora + DURATA_PANNELLO_MS));
    return true;
  }
  if (ora >= scade) {
    spegni();
    return false;
  }
  return true;
}

/** Pannello acceso? Legge ?debug=1 / ?debug=0 (e lo ricorda per 24 ore) oppure la scelta fatta prima su questo dispositivo. */
export function pannelloAcceso(search = typeof window !== 'undefined' ? window.location.search : '', ora = Date.now()) {
  try {
    const valore = new URLSearchParams(search || '').get('debug');
    if (valore === '1') {
      accendi(ora);
      return true;
    }
    if (valore === '0') {
      spegni();
      return false;
    }
    return accesoAdesso(ora);
  } catch (_) {
    return false;
  }
}

/** Accende o spegne il pannello su questo dispositivo; restituisce il nuovo stato. Acceso: si spegne da solo dopo 24 ore. */
export function cambiaPannello(ora = Date.now()) {
  try {
    if (localStorage.getItem(CHIAVE) === '1') {
      spegni();
      return false;
    }
    accendi(ora);
    return true;
  } catch (_) {
    return false;
  }
}

/** Contatore di tocchi rapidi: chiama quandoFatto() al tocco numero `tocchi` se tutti arrivano entro `entroMs`. */
export function creaContatoreTocchi({ tocchi = 5, entroMs = 3000, quandoFatto, ora = () => Date.now() } = {}) {
  let istanti = [];
  return function tocca() {
    const adesso = ora();
    istanti = istanti.filter((t) => adesso - t <= entroMs);
    istanti.push(adesso);
    if (istanti.length >= tocchi) {
      istanti = [];
      if (typeof quandoFatto === 'function') quandoFatto();
      return true;
    }
    return false;
  };
}
