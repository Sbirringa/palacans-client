// src/admin/OspitiPanel.jsx  [palacan-ospiti2]
//
// Sezione Ospiti: nell'Amministrazione (scheda "Ospiti") e, per chi ha il permesso "Invitare utenti", dalla Dashboard.
//   - le regole della licenza (quante conversazioni con ospiti, durata massima, vita di un link non usato);
//   - "Invita un ospite": una sola durata (minuti, ore o giorni), parte quando l'ospite entra; il link si mostra una
//     volta sola (il segreto e' solo nel link, mai sul server);
//   - l'elenco: in attesa / sospeso / in corso; Sospendi, Riattiva, Elimina il link, Prolunga, Aggiungi un collega,
//     Termina ora (l'ospite esce subito, ai dipendenti resta in sola lettura).
// La logica e' in utils/ospitiApp.js; il server in routes/ospiti.py.

import Nome from '../components/Nome';  // [palacan-nomiaz3]
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Loader2, RefreshCw } from 'lucide-react';
import { T } from './theme';
import * as apiService from '../apiService';
import { creaInvito, aggiungiCollega } from '../utils/ospitiApp';
import { linguaAttiva } from '../components/testiHome';
import { testiOspitiAdmin, testoMinuti } from './testiOspitiAdmin';

const MINUTI_PER = { minuti: 1, ore: 60, giorni: 1440 };
const AGGIORNA_MS = 30000;

const pulsante = `rounded-xl border px-3 py-1.5 text-xs transition-colors duration-150 disabled:opacity-50`;

function SceltaDurata({ t, valore, unita, onValore, onUnita, etichetta }) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        min={1}
        value={valore}
        onChange={(e) => onValore(e.target.value)}
        aria-label={etichetta}
        className={`w-20 rounded-xl border ${T.border} ${T.surface} px-3 py-2 text-sm ${T.text} outline-none`}
      />
      <select
        value={unita}
        onChange={(e) => onUnita(e.target.value)}
        aria-label={etichetta}
        className={`rounded-xl border ${T.border} ${T.surface} px-3 py-2 text-sm ${T.text} outline-none`}
      >
        {Object.keys(MINUTI_PER).map((u) => (
          <option key={u} value={u}>{t.unita[u]}</option>
        ))}
      </select>
    </div>
  );
}

function RigaOspite({ t, voce, authToken, onFatto, avvisa }) {
  const [busy, setBusy] = useState(false);
  const [piu, setPiu] = useState('15');
  const [piuUnita, setPiuUnita] = useState('minuti');
  const [collega, setCollega] = useState('');
  const [conferma, setConferma] = useState(false);

  const esegui = async (azione, messaggio = t.fatto) => {
    setBusy(true);
    try {
      await azione();
      avvisa(messaggio);
      onFatto();
    } catch (e) {
      avvisa(e?.message || t.errore, 'error');
    } finally {
      setBusy(false);
      setConferma(false);
    }
  };

  const tempo = voce.stato === 'in_attesa' || voce.stato === 'sospeso'
    ? t.linkScade(testoMinuti(t, voce.minuti_rimasti))
    : voce.stato === 'attiva' ? t.rimasti(testoMinuti(t, voce.minuti_rimasti)) : '';
  const id = voce.room_id;

  return (
    <div className={`space-y-2 rounded-2xl border ${T.borderSoft} ${T.surface} p-3`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`text-sm font-medium ${T.text}`}>{t.stati[voce.stato] || voce.stato}</span>
        {tempo && <span className={`text-xs ${T.textMuted}`}>{tempo}</span>}
        {voce.creato_da && !voce.mio && <span className={`text-xs ${T.textFaint}`}><Nome di={t.daChi(voce.creato_da)} /></span>}
        {voce.stato === 'attiva' && <span className={`text-xs ${T.textFaint}`}>{t.persone(voce.colleghi || 1)}</span>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {voce.stato === 'in_attesa' && (
          <button type="button" disabled={busy} className={`${pulsante} ${T.border} ${T.textMuted}`}
            onClick={() => esegui(() => apiService.sospendiInvitoOspite(id, authToken))}>{t.sospendi}</button>
        )}
        {voce.stato === 'sospeso' && (
          <button type="button" disabled={busy} className={`${pulsante} ${T.border} ${T.textMuted}`}
            onClick={() => esegui(() => apiService.riattivaInvitoOspite(id, authToken))}>{t.riattiva}</button>
        )}
        {(voce.stato === 'in_attesa' || voce.stato === 'sospeso') && (
          <button type="button" disabled={busy} className={`${pulsante} ${T.dangerSoftBorder} ${T.danger}`}
            onClick={() => esegui(() => apiService.terminaOspite(id, authToken))}>{t.eliminaLink}</button>
        )}
      </div>

      {voce.stato === 'attiva' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <SceltaDurata t={t} valore={piu} unita={piuUnita} onValore={setPiu} onUnita={setPiuUnita} etichetta={t.prolunga} />
            <button type="button" disabled={busy} className={`${pulsante} ${T.border} ${T.textMuted}`}
              onClick={() => esegui(() => apiService.prolungaOspite(id, Math.round(Number(piu) * MINUTI_PER[piuUnita]), authToken))}>
              {t.prolunga}
            </button>
          </div>
          {voce.mio && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={collega}
                onChange={(e) => setCollega(e.target.value)}
                placeholder={t.collegaPlaceholder}
                aria-label={t.aggiungiCollega}
                className={`w-48 rounded-xl border ${T.border} ${T.surface} px-3 py-2 text-sm ${T.text} outline-none`}
              />
              <button type="button" disabled={busy || !collega.trim()} className={`${pulsante} ${T.border} ${T.textMuted}`}
                onClick={() => esegui(async () => {
                  await aggiungiCollega({ roomId: id, username: collega, token: authToken });
                  setCollega('');
                }, t.collegaAggiunto(collega.trim()))}>
                {t.aggiungi}
              </button>
            </div>
          )}
        </div>
      )}

      {(voce.stato === 'attiva' || voce.stato === 'ferma') && (
        conferma ? (
          <div className="space-y-2">
            <p className={`text-xs ${T.textMuted}`}>{t.confermaTermina}</p>
            <div className="flex gap-2">
              <button type="button" disabled={busy} className={`${pulsante} ${T.dangerSoftBorder} ${T.danger}`}
                onClick={() => esegui(() => apiService.terminaOspite(id, authToken))}>{t.conferma}</button>
              <button type="button" disabled={busy} className={`${pulsante} ${T.border} ${T.textMuted}`}
                onClick={() => setConferma(false)}>{t.annulla}</button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={busy} className={`${pulsante} ${T.dangerSoftBorder} ${T.danger}`}
            onClick={() => setConferma(true)}>{t.termina}</button>
        )
      )}
    </div>
  );
}

export default function OspitiPanel({ authToken, showToast = null, senzaTitolo = false }) {  // [palacan-rospiti1] senzaTitolo: dentro un riquadro che ha gia' il titolo
  const { i18n } = useTranslation();
  const t = testiOspitiAdmin(linguaAttiva(i18n));
  const [regole, setRegole] = useState(null);
  const [elenco, setElenco] = useState([]);
  const [carica, setCarica] = useState(true);
  const [valore, setValore] = useState('30');
  const [unita, setUnita] = useState('minuti');
  const [creazione, setCreazione] = useState(false);
  const [link, setLink] = useState('');
  const [messaggio, setMessaggio] = useState(null);
  // [palacan-ospiti3] regole ed elenco si caricano ognuno per conto suo: un errore sull'elenco non deve far dire
  // "la licenza non prevede ospiti" (falso); se le regole non arrivano lo si dice
  const [erroreRegole, setErroreRegole] = useState(false);
  const [erroreElenco, setErroreElenco] = useState(false);

  const avvisa = useCallback((testo, tipo = 'success') => {
    if (showToast) showToast(testo, tipo);
    else setMessaggio({ testo, tipo });
  }, [showToast]);

  const aggiorna = useCallback(async () => {
    if (!authToken) return;
    try {
      const [r, v] = await Promise.allSettled([apiService.getRegoleOspiti(authToken), apiService.getInvitiOspiti(authToken)]);
      if (r.status === 'fulfilled') setRegole(r.value || null);
      setErroreRegole(r.status !== 'fulfilled');
      if (v.status === 'fulfilled') setElenco(Array.isArray(v.value) ? v.value : []);
      setErroreElenco(v.status !== 'fulfilled');
    } finally {
      setCarica(false);
    }
  }, [authToken]);

  useEffect(() => {
    aggiorna();
    const intervallo = window.setInterval(() => { if (document.visibilityState === 'visible') aggiorna(); }, AGGIORNA_MS);  // [palacan-sonno2] solo a scheda visibile
    return () => window.clearInterval(intervallo);
  }, [aggiorna]);

  const crea = async () => {
    const minuti = Math.round(Number(valore) * MINUTI_PER[unita]);
    if (!Number.isFinite(minuti) || minuti < 1) return;
    setCreazione(true);
    setLink('');
    try {
      const r = await creaInvito({ durataMinuti: minuti, token: authToken });
      setLink(r.link);
      aggiorna();
    } catch (e) {
      avvisa(e?.message || t.errore, 'error');
    } finally {
      setCreazione(false);
    }
  };

  const copia = async () => {
    try {
      await navigator.clipboard.writeText(link);
      avvisa(t.copiato);
    } catch (_) {
      avvisa(t.errore, 'error');
    }
  };

  if (carica) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className={`animate-spin ${T.textFaint}`} size={24} />
      </div>
    );
  }

  const massimo = Number(regole?.massimo || 0);

  return (
    <div className="max-w-2xl space-y-5">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          {senzaTitolo ? <span /> : <h2 className={`text-base font-semibold ${T.text}`}>{t.titolo}</h2>}  {/* [palacan-rospiti1] */}
          <button type="button" onClick={aggiorna} className={`rounded-xl p-2 ${T.textFaint} hover:bg-white/5`} aria-label={t.aggiorna} title={t.aggiorna}>
            <RefreshCw size={15} />
          </button>
        </div>
        <p className={`text-sm ${T.textMuted}`}>{t.spiegazione}</p>
        {massimo > 0 ? (
          <>
            <p className={`text-xs ${Number(regole.usati) >= massimo ? 'text-amber-300' : T.textFaint}`}>{t.regole(regole.usati, massimo)}</p>
            <p className={`text-xs ${T.textFaint}`}>
              {t.regoleDurate(testoMinuti(t, regole.max_ospite_minuti), testoMinuti(t, regole.max_invito_minuti))}
            </p>
          </>
        ) : (
          <p className="text-xs text-amber-300">{erroreRegole && !regole ? t.erroreLettura : t.nessunOspite}</p>
        )}
      </div>

      {massimo > 0 && regole?.puo_invitare && (
        <div className={`space-y-3 rounded-2xl border ${T.border} ${T.surface} p-4`}>
          <p className={`text-sm font-medium ${T.text}`}>{t.nuovo}</p>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`text-xs ${T.textMuted}`}>{t.durata}</span>
            <SceltaDurata t={t} valore={valore} unita={unita} onValore={setValore} onUnita={setUnita} etichetta={t.durata} />
            <button type="button" onClick={crea} disabled={creazione || Number(regole.usati) >= massimo}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${T.accentBg} text-[#0B0C11] disabled:opacity-50`}>
              {creazione ? t.creazione : t.crea}
            </button>
          </div>
          {link && (
            <div className={`space-y-2 rounded-xl border ${T.accentSoftBorder} ${T.accentSoftBg} p-3`}>
              <p className={`text-xs ${T.accentText}`}>{t.linkPronto}</p>
              <div className="flex items-center gap-2">
                <code className={`min-w-0 flex-1 truncate text-xs ${T.text}`}>{link}</code>
                <button type="button" onClick={copia} className={`${pulsante} ${T.border} ${T.textMuted} flex items-center gap-1`}>
                  <Copy size={13} /> {t.copia}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {massimo > 0 && regole && !regole.puo_invitare && <p className={`text-xs ${T.textFaint}`}>{t.nessunPermesso}</p>}

      <div className="space-y-2">
        <p className={`text-sm font-medium ${T.text}`}>{t.elenco}</p>
        {elenco.length === 0 ? (
          <p className={`text-sm ${T.textFaint}`}>{erroreElenco ? t.erroreLettura : t.vuoto}</p>
        ) : (
          elenco.map((voce) => (
            <RigaOspite key={voce.room_id} t={t} voce={voce} authToken={authToken} onFatto={aggiorna} avvisa={avvisa} />
          ))
        )}
      </div>

      {messaggio && (
        <p className={`text-xs ${messaggio.tipo === 'error' ? T.danger : T.accentText}`} role="status">{messaggio.testo}</p>
      )}
    </div>
  );
}
