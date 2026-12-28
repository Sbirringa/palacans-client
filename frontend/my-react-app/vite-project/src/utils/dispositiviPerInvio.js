// src/utils/dispositiviPerInvio.js  [palacan-consumo1]
//
// A quali dispositivi mandare una chiave di chat, senza sprecare chiavi usa e getta (come Matrix: /keys/query per sapere chi
// c'e', /keys/claim solo per aprire una sessione). Prima OGNI invio chiedeva /device-bundles, che consuma una chiave usa e
// getta per ogni dispositivo del destinatario anche se la sessione Olm c'era gia': chi restava offline finiva le sue, e
// chi non gli aveva mai scritto non poteva piu' aprire una sessione con lui.
//   1. dispositiviPerInvio: i dispositivi attivi con le firme (non consuma niente);
//   2. conChiaviUsaEGetta: solo se con uno di quelli AMMESSI manca una sessione, si preleva la sua chiave.
// Se il primo passo non riesce si fa come prima. Le regole sulle firme restano in fiduciaContatti.js.
import * as apiService from '../apiService';

/** Dispositivi di "persona" (con .principale, .elenco, .disattivato). Senza dispositivi o senza risposta: la strada di prima. */
export async function dispositiviPerInvio(persona, token, api = apiService) {
  let noti = null;
  try {
    noti = await api.getDispositiviDi(persona, token);
  } catch {
    noti = null;
  }
  if (Array.isArray(noti) && (noti.disattivato || noti.principale || noti.length > 0)) return noti;
  return api.getDeviceBundles(persona, token);
}

/**
 * Gli stessi dispositivi, con la chiave usa e getta per quelli senza una sessione ("sessioneCon(device_id)" vuota). Vale solo
 * se il server da' la STESSA chiave d'identita' gia' controllata. Nessuno senza sessione: nessuna richiesta.
 */
export async function conChiaviUsaEGetta(persona, token, dispositivi, sessioneCon, api = apiService) {
  const lista = Array.isArray(dispositivi) ? dispositivi : [];
  const manca = (d) => Boolean(d && d.device_id && d.identity_key) && !('one_time_key' in d) && !sessioneCon(d.device_id);
  if (!lista.some(manca)) return lista;
  let prelevati = [];
  try {
    prelevati = await api.getDeviceBundles(persona, token);
  } catch (e) {
    console.warn(`⚠️ chiavi usa e getta di ${persona} non disponibili:`, e && (e.status || e.message));
  }
  const conChiave = new Map((Array.isArray(prelevati) ? prelevati : []).filter((b) => b && b.device_id).map((b) => [String(b.device_id), b]));
  return lista.map((d) => {
    const b = conChiave.get(String(d && d.device_id));
    return b && b.identity_key === d.identity_key && b.one_time_key
      ? { ...d, one_time_key: b.one_time_key, one_time_key_id: b.one_time_key_id || null }
      : d;
  });
}
