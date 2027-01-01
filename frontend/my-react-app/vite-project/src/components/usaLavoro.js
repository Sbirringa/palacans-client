// src/components/usaLavoro.js  [palacan-lavoro1]
//
// Il lavoro dei reparti per le schermate: legge tutti i reparti, si aggiorna quando il server avvisa, tornando nell'app e
// quando torna la rete, e scrive. Uno solo per tutta l'app (Dashboard.jsx): barra, prima schermata e sezione Lavoro dicono
// sempre lo stesso. Chi non e' in un'azienda non chiede niente.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getRegoleAzienda, getRoomTasks, updateTaskStatus, deleteTask } from '../apiService';
import { ATTESE, aggiornaReparto, eliminaDelTutto, ponteLavoroPronto, scriviFatto } from '../utils/lavoro';
import { attivitaDaiFatti, daVecchia, inRitardo, mia, fineDi, giorniTra } from '../utils/lavoroStato';
import { REGOLE_CAMBIATE } from './RegoleMessaggi';

const MAX_REPARTI = 20;
export const repartiAperti = (stanze) => (Array.isArray(stanze) ? stanze : [])
  .filter((r) => r?.id && r.is_corporate === true && r.room_kind === 'department' && !r.nascosta && !r.storico && !r.chiusa).slice(0, MAX_REPARTI);
const VUOTO = { fatti: [], vecchie: [], membri: [], responsabile: false, illeggibili: 0, pronto: false, letto: false, errore: false };

export function usaLavoro({ attivo, stanze, authToken, io, decifra }) {
  const [tutti, setTutti] = useState({});
  const [regole, setRegole] = useState({ assegnaAltri: true, registroTutti: false });
  const reparti = useMemo(() => (attivo ? repartiAperti(stanze) : []), [attivo, stanze]);
  const quali = reparti.map((r) => String(r.id)).sort().join('|');
  const ora = useRef({}); ora.current = { authToken, io, decifra };
  const metti = useCallback((id, cosa) => setTutti((p) => ({ ...p, [id]: { ...VUOTO, ...p[id], ...(typeof cosa === 'function' ? cosa({ ...VUOTO, ...p[id] }) : cosa) } })), []);

  const leggiUno = useCallback(async (id) => {
    const { authToken: token, io: chi, decifra: apri } = ora.current;
    const [nuovo, prima] = await Promise.allSettled([
      aggiornaReparto({ io: chi, stanza: id, token }),
      getRoomTasks(id, token).then((l) => (l.length && typeof apri === 'function' ? apri(l) : [])),
    ]);
    if (nuovo.status === 'rejected' && [403, 404].includes(nuovo.reason?.status)) { metti(id, { ...VUOTO, letto: true }); return true; }
    metti(id, { letto: true, errore: nuovo.status === 'rejected', ...(nuovo.status === 'fulfilled' ? nuovo.value : {}), ...(prima.status === 'fulfilled' ? { vecchie: prima.value } : {}) });
    return nuovo.status === 'fulfilled' && nuovo.value.pronto && !(prima.status === 'fulfilled' && prima.value.some((a) => a.undecryptable));
  }, [metti]);

  useEffect(() => {
    if (!attivo || !authToken || !io || !quali) return undefined;
    let fermo = false; let attesa = null; let raccolta = null;
    const ids = quali.split('|');
    const leggi = async (giro = 0) => {
      clearTimeout(attesa);
      if (!ponteLavoroPronto()) return;  // le chiavi non sono ancora aperte: App avvisa quando lo sono
      const esiti = await Promise.all(ids.map((id) => (fermo ? true : leggiUno(id))));
      if (!fermo && esiti.some((ok) => !ok)) attesa = setTimeout(() => leggi(giro + 1), ATTESE[giro] || 60000);  // poi una volta al minuto, finche' non e' a posto
    };
    const novita = () => { clearTimeout(raccolta); raccolta = setTimeout(() => leggi(), 250 + Math.random() * 500); };  // non tutti nello stesso istante
    const torna = () => { if (document.visibilityState === 'visible') novita(); };
    leggi();
    window.addEventListener('palacan:lavoro-cambiato', novita);
    window.addEventListener('online', novita);
    document.addEventListener('visibilitychange', torna);
    return () => {
      fermo = true; clearTimeout(attesa); clearTimeout(raccolta);
      window.removeEventListener('palacan:lavoro-cambiato', novita);
      window.removeEventListener('online', novita);
      document.removeEventListener('visibilitychange', torna);
    };
  }, [attivo, authToken, io, quali, leggiUno]);
  useEffect(() => { setTutti({}); }, [io]);  // un altro account: via quello di prima

  useEffect(() => {
    if (!attivo || !authToken) return undefined;
    let via = false;
    const leggi = () => getRegoleAzienda(authToken).then((r) => { if (!via && r) setRegole({ assegnaAltri: r.lavoro_assegna_altri !== false, registroTutti: r.lavoro_registro_tutti === true }); }).catch(() => {});
    leggi();
    window.addEventListener(REGOLE_CAMBIATE, leggi);
    return () => { via = true; window.removeEventListener(REGOLE_CAMBIATE, leggi); };
  }, [attivo, authToken]);

  const attivita = useMemo(() => reparti.flatMap((r) => {
    const s = tutti[String(r.id)];
    return s ? [...attivitaDaiFatti(s.fatti, String(r.id)), ...s.vecchie.map((a) => daVecchia(a, String(r.id))).filter(Boolean)] : [];
  }), [reparti, tutti]);

  // Si vede subito; se il server dice di no si torna com'era
  const scrivi = useCallback(async (stanza, gruppo, t, d = {}) => {
    const { authToken: token, io: chi } = ora.current;
    const finto = gruppo ? { id: `attesa-${Date.now()}-${Math.random()}`, gruppo, da: chi, quando: Date.now(), t, d, sicuro: true } : null;
    if (finto) metti(stanza, (s) => ({ fatti: [...s.fatti, finto] }));
    try {
      const { gruppo: nuovo, ...vista } = await scriviFatto({ io: chi, stanza, token, gruppo, t, d });
      metti(stanza, vista);
      return nuovo;
    } catch (e) {
      if (finto) metti(stanza, (s) => ({ fatti: s.fatti.filter((f) => f !== finto) }));
      throw e;
    }
  }, [metti]);

  const segna = useCallback(async (a, fatta) => {
    if (!a.vecchia) return scrivi(a.stanza, a.id, fatta ? 'fatta' : 'riaperta');
    const cambia = (status) => metti(a.stanza, (s) => ({ vecchie: s.vecchie.map((v) => (v.id === a.vecchia.id ? { ...v, status, updated_at: new Date().toISOString() } : v)) }));
    cambia(fatta ? 'done' : 'open');
    try {
      const { gettoneAttivita } = await import('../utils/gettoniAttivita');
      await updateTaskStatus(a.vecchia.id, fatta ? 'done' : 'open', ora.current.authToken, await gettoneAttivita(a.vecchia, 'stato'));
    } catch (e) { cambia(fatta ? 'open' : 'done'); throw e; }
    return a.id;
  }, [metti, scrivi]);

  const elimina = useCallback(async (a) => {
    const { authToken: token, io: chi } = ora.current;
    if (a.vecchia) {
      const { gettoneAttivita } = await import('../utils/gettoniAttivita');
      await deleteTask(a.vecchia.id, token, await gettoneAttivita(a.vecchia, 'modifica'));
      metti(a.stanza, (s) => ({ vecchie: s.vecchie.filter((v) => v.id !== a.vecchia.id) }));
      return;
    }
    const vista = await eliminaDelTutto({ io: chi, stanza: a.stanza, token, gruppo: a.id });
    if (vista) metti(a.stanza, vista);
  }, [metti]);

  const di = useCallback((stanza) => tutti[stanza] || VUOTO, [tutti]);
  const stati = reparti.map((r) => di(String(r.id)));
  const mieAperte = useMemo(() => attivita.filter((a) => !a.fatta && mia(a, io)), [attivita, io]);
  const adesso = new Date();
  return {
    io, reparti, attivita, mieAperte, regole, di, scrivi, segna, elimina,
    pronto: !reparti.length || stati.every((s) => s.letto),
    attesa: stati.some((s) => s.letto && !s.errore && !s.pronto),
    illeggibili: stati.reduce((n, s) => n + (s.pronto ? s.illeggibili : 0), 0),
    errore: stati.some((s) => s.errore),
    urgenti: mieAperte.filter((a) => a.scade && (inRitardo(a, adesso) || giorniTra(adesso, fineDi(a.scade)) <= 0)).length,
  };
}
