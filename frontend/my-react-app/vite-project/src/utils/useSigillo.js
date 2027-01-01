// src/utils/useSigillo.js  [palacan-reparti1]
//
// Quando chiedere, tenere e dimenticare le meta' del server (utils/sigilloStanze.js) mentre l'app e' aperta. Solo aziende.
//   - all'apertura: prima le meta', poi il resto dell'app legge i suoi archivi (pronto);
//   - mentre il collegamento con il server c'e' non si chiede niente (il database puo' dormire);
//   - 5 minuti senza server: le chat si chiudono; tornata la rete si riaprono da sole;
//   - il server rifiuta (bloccato, licenza scaduta): si chiudono subito;
//   - tolti da un reparto: via subito da memoria e dispositivo.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EVENTO_APERTE, EVENTO_CHIUSE, attivaSigillo, caricaMeta, chiudiTutte, segnaContatto, spegniSigillo, stanzaAperta, troppoSenzaServer, tutteChiuse,
} from './sigilloStanze';

const ATTESA_MS = 8000;
const conLimite = (promessa) => Promise.race([promessa, new Promise((_, ko) => { setTimeout(() => ko(new Error('tempo scaduto')), ATTESA_MS); })]);

export function useSigillo({ username, workspaceId, token, primaVolta, collegato, chiedi, alleAperte, alleChiuse, togli, stanze }) {
  const azienda = Boolean(username && token && workspaceId);
  const [prontoPer, setProntoPer] = useState(null);
  const [chiuse, setChiuse] = useState(false);
  const giu = useRef({});
  giu.current = { collegato, chiedi, alleAperte, alleChiuse, togli, token };
  const inCorso = useRef(null);
  const ultima = useRef(0);

  // subito, mentre si disegna: chi legge gli archivi nello stesso giro sa gia' che l'account e' aziendale
  if (azienda) attivaSigillo(username, workspaceId);

  const verifica = useCallback(() => {
    if (inCorso.current) return inCorso.current;
    ultima.current = Date.now();
    inCorso.current = (async () => {
      try {
        const { distrutte } = await caricaMeta(() => conLimite(giu.current.chiedi(giu.current.token)));
        for (const id of distrutte) await giu.current.togli(id);
        return true;
      } catch (e) {
        if (e?.status === 403) chiudiTutte();
        return false;
      } finally {
        inCorso.current = null;
        setChiuse(tutteChiuse() && typeof navigator !== 'undefined' && navigator.onLine === false);
      }
    })();
    return inCorso.current;
  }, []);

  useEffect(() => {
    if (!azienda) { spegniSigillo(); setProntoPer(null); setChiuse(false); return undefined; }
    if (primaVolta) { setProntoPer(username); return undefined; } // con la password provvisoria il server non le da' ancora
    let fermo = false;
    const aperte = (e) => { giu.current.alleAperte(e?.detail?.stanze || []); };
    const chiudi = () => { giu.current.alleChiuse(); };
    window.addEventListener(EVENTO_APERTE, aperte);
    window.addEventListener(EVENTO_CHIUSE, chiudi);
    verifica().then(() => { if (!fermo) setProntoPer(username); });
    const guarda = async () => {
      if (giu.current.collegato()) { segnaContatto(); if (tutteChiuse()) await verifica(); return; }
      if (tutteChiuse()) { if (document.visibilityState === 'visible') await verifica(); return; }
      if (!troppoSenzaServer()) return;
      if (document.visibilityState === 'visible' && await verifica()) return;
      if (troppoSenzaServer()) chiudiTutte();
      setChiuse(typeof navigator !== 'undefined' && navigator.onLine === false);
    };
    const giro = setInterval(guarda, 30 * 1000);
    const torna = () => { if (document.visibilityState === 'visible') guarda(); };
    const rete = () => { verifica(); };
    document.addEventListener('visibilitychange', torna);
    window.addEventListener('online', rete);
    return () => {
      fermo = true;
      clearInterval(giro);
      document.removeEventListener('visibilitychange', torna);
      window.removeEventListener('online', rete);
      window.removeEventListener(EVENTO_APERTE, aperte);
      window.removeEventListener(EVENTO_CHIUSE, chiudi);
    };
  }, [azienda, username, token, primaVolta, verifica]);  // token: dopo lo sblocco dello schermo la sessione e' nuova

  // una chat nuova nell'elenco: manca la sua meta'
  const mancanti = azienda && prontoPer === username && !primaVolta && (stanze || []).some((s) => s?.id && s.is_corporate !== false && !stanzaAperta(s.id));
  useEffect(() => {
    if (!mancanti) return undefined;
    const attesa = setTimeout(verifica, Math.max(0, 5000 - (Date.now() - ultima.current)));
    return () => clearTimeout(attesa);
  }, [mancanti, stanze, verifica]);

  return { pronto: !azienda || prontoPer === username, chiuse: azienda && chiuse, verifica };
}
