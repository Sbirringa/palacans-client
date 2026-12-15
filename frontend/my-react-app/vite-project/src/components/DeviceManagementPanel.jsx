import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import * as apiService from '../apiService';
import { getOrCreateDeviceId } from '../olmService';
import { chiavePrincipalePerBackup, firmaAltroDispositivo, statoQuestoDispositivo, EVENTO_STATO_DISPOSITIVO } from '../utils/chiavePrincipale';
import { codiceApprovazione, firmatoDaPrincipale } from '../utils/approvazioneDispositivi';
import { firmaBustaAltroDispositivo } from '../utils/busta';  // [palacan-dic33b2]
import { bustaPerApprovazione, bustaDiUnMioDispositivo } from '../utils/busta';  // [palacan-dic33b2b]
import { consegnaPrincipaleAlDispositivo } from '../utils/consegnaPrincipale';  // [palacan-f5principale]
import { pubblicaElencoDispositivi } from '../utils/chiavePrincipale';  // [palacan-t22elenco]
import { Smartphone, ShieldCheck, Pencil } from 'lucide-react';  // [palacan-mobile2] [palacan-disp1] Pencil
import { leggiNomiDispositivi, assicuraNomeQuestoDispositivo, rinominaDispositivo, nomeAutomatico, EVENTO_NOMI_DISPOSITIVI } from '../utils/nomiDispositivi';  // [palacan-disp1]
import { chiediTesto } from './DialogoApp';  // [palacan-disp1]
import { EVENTO_DISPOSITIVI_CAMBIATI } from '../utils/statoDispositivo';  // [palacan-disp2]
import { cambiaPannello, creaContatoreTocchi } from '../utils/pannelloDebug';  // [palacan-disp2]
import CampoSegreto from './CampoSegreto';  // [palacan-o1segreti] password, passphrase e codici: mai scritti nella pagina

// [palacan-disp2] 5 tocchi rapidi sul titolo "I miei dispositivi": pannello di diagnostica acceso/spento su questo
// dispositivo (sull'iPhone l'app della Home non ha la barra dell'indirizzo per ?debug=1). Si ricarica per mostrarlo.
const toccaTitolo = creaContatoreTocchi({
  quandoFatto: () => {
    cambiaPannello();
    try { window.location.reload(); } catch (_) { /* prove */ }
  },
});

// [palacan-sync1] Codice breve del dispositivo (es. "3F9A 21C0") dal suo identificativo, diverso per ognuno. Prima era
// l'impronta della chiave d'identita', ma i dispositivi ripristinati dal backup hanno la stessa chiave: 7 codici uguali.
export function codiceDispositivo(deviceId) {
  const testo = String(deviceId || '').replace(/[^0-9a-z]/gi, '').toUpperCase();
  if (!testo) return null;
  const otto = testo.slice(0, 8);
  return otto.length > 4 ? `${otto.slice(0, 4)} ${otto.slice(4)}` : otto;
}

/**
 * Pannello self-service "I miei dispositivi" (Fase 4 multi-device).
 * Componente AUTONOMO - non presuppone nulla sul genitore, riceve solo
 * il token via prop. Nessun collegamento ancora a Dashboard.jsx/
 * AccountMenu: passo separato, dopo aver verificato questo da solo.
 *
 * [palacan-l4c4] Firma incrociata: accanto a ogni dispositivo attivo, "Firmato" oppure "Da approvare". Da un
 * dispositivo che ha la chiave principale si approva un dispositivo nuovo confrontando il codice di 8 cifre che il
 * nuovo mostra (calcolato dalla sua chiave vera) con quello qui (calcolato dalla chiave che consegna il server): se
 * coincidono, il server non ha infilato niente. Su un dispositivo che aspetta l'approvazione, in alto, il suo codice.
 */
export default function DeviceManagementPanel({ token }) {
  const { t } = useTranslation();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [revokingId, setRevokingId] = useState(null);
  const [approvingId, setApprovingId] = useState(null);  // [palacan-l4c4]
  const [stato, setStato] = useState(() => statoQuestoDispositivo());  // [palacan-l4c4]
  const [codici, setCodici] = useState({});  // [palacan-l4c4] id -> codice di confronto
  const [codiceMio, setCodiceMio] = useState(null);  // [palacan-l4c4]
  const [busteViste, setBusteViste] = useState({});  // [palacan-dic33b2b] id -> busta coperta dal codice mostrato
  const [confermaId, setConfermaId] = useState(null);  // [palacan-mobile2] revoca in due passi
  const [passwordRevoca, setPasswordRevoca] = useState('');  // [palacan-r1sessioni] password dell'account per revocare
  const [nomi, setNomi] = useState({});  // [palacan-disp1] nomi cifrati dei dispositivi (device_id -> { nome })

  const io = stato ? stato.io : null;
  const mia = io ? chiavePrincipalePerBackup(io) : null;
  const mioDeviceId = (() => {
    try {
      return getOrCreateDeviceId();
    } catch (e) {
      return null;
    }
  })();

  // [palacan-disp1] questo dispositivo prende un nome automatico al primo accesso; i nomi arrivano cifrati dal backup
  useEffect(() => {
    let vivo = true;
    const carica = () => leggiNomiDispositivi().then((n) => { if (vivo) setNomi(n); }).catch(() => {});
    (async () => {
      if (mioDeviceId) await assicuraNomeQuestoDispositivo(mioDeviceId).catch(() => false);
      carica();
    })();
    window.addEventListener(EVENTO_NOMI_DISPOSITIVI, carica);
    return () => { vivo = false; window.removeEventListener(EVENTO_NOMI_DISPOSITIVI, carica); };
  }, [mioDeviceId]);

  const rinomina = async (d, attuale) => {  // [palacan-disp1]
    const nome = await chiediTesto({
      titolo: t('account.devices_rename_title', 'Nome del dispositivo'),
      etichetta: t('account.devices_rename_label', 'Scegli un nome che riconosci'),
      valore: attuale || '',
      segnaposto: nomeAutomatico(),
      conferma: t('account.devices_rename_save', 'Salva'),
      annulla: t('account.devices_revoke_cancel', 'Annulla'),
    });
    if (nome) await rinominaDispositivo(d.device_id, nome).catch(() => null);
  };

  const loadDevices = useCallback(async (silenzioso = false) => {  // [palacan-disp2] silenzioso: senza "Caricamento..."
    if (!token) return;
    if (silenzioso !== true) setLoading(true);
    setError(null);
    try {
      const list = await apiService.getMyDevices(token);
      setDevices(list);
    } catch (e) {
      console.error('DeviceManagementPanel: errore caricamento dispositivi', e);
      setError(t('account.devices_load_error', 'Errore nel caricamento dei dispositivi.'));
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  // [palacan-disp2] un dispositivo dell'account e' stato revocato (avviso dal canale di presenza): l'elenco si aggiorna da solo
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const aggiorna = () => { loadDevices(true); };
    window.addEventListener(EVENTO_DISPOSITIVI_CAMBIATI, aggiorna);
    return () => window.removeEventListener(EVENTO_DISPOSITIVI_CAMBIATI, aggiorna);
  }, [loadDevices]);

  // [palacan-l4c4] lo stato di questo dispositivo (firmato / da approvare) arriva in sottofondo
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const aggiorna = () => setStato(statoQuestoDispositivo());
    window.addEventListener(EVENTO_STATO_DISPOSITIVO, aggiorna);
    return () => window.removeEventListener(EVENTO_STATO_DISPOSITIVO, aggiorna);
  }, []);

  // [palacan-l4c4] codici di confronto: il mio dalla mia chiave VERA, gli altri dalla chiave che consegna il server
  useEffect(() => {
    let annullato = false;
    (async () => {
      if (stato && stato.stato === 'da_approvare') {
        // [palacan-dic33b2b] il codice copre anche la busta di questo dispositivo
        const c = await codiceApprovazione(stato.io, stato.dispositivo, stato.curva, await bustaPerApprovazione(stato.io));
        if (!annullato) setCodiceMio(c);
      } else if (!annullato) {
        setCodiceMio(null);
      }
      if (!io) return;
      const nuovi = {};
      const buste = {};  // [palacan-dic33b2b]
      for (const d of devices) {
        if (!d || d.revoked_at || !d.identity_key || d.device_id === mioDeviceId) continue;
        // [palacan-dic33b2b] codice con la busta che il server da' per quel dispositivo: si firmera' proprio quella
        buste[d.id] = await bustaDiUnMioDispositivo({ io, token, deviceId: d.device_id, api: apiService });
        nuovi[d.id] = await codiceApprovazione(io, d.device_id, d.identity_key, buste[d.id]);
      }
      if (!annullato) {
        setBusteViste(buste);
        setCodici(nuovi);
      }
    })().catch(() => {});
    return () => {
      annullato = true;
    };
  }, [devices, stato, io, mioDeviceId, token]);

  const handleRevoke = async (deviceRowId) => {
    if (!deviceRowId || revokingId) return;
    setRevokingId(deviceRowId);
    try {
      await apiService.revokeDevice(deviceRowId, token, passwordRevoca);  // [palacan-r1sessioni] R1c: con la password dell'account
      try { pubblicaElencoDispositivi({ io, token, api: apiService }).catch(() => {}); } catch (_) { /* elenco: al prossimo cambio */ }  // [palacan-t22elenco] T2-2 senza il revocato
      await loadDevices();
    } catch (e) {
      console.error('DeviceManagementPanel: errore revoca dispositivo', e);
      const codiceR1 = e && e.data && e.data.detail && e.data.detail.code;  // [palacan-r1sessioni] password sbagliata o mancante
      setError(codiceR1 === 'password_richiesta'
        ? t('account.devices_revoke_wrong_password', 'Password errata: il dispositivo non è stato revocato.')
        : t('account.devices_revoke_error', 'Errore nella revoca del dispositivo.'));
    } finally {
      setRevokingId(null);
      setPasswordRevoca('');  // [palacan-r1sessioni] la password non resta in memoria
    }
  };

  // [palacan-l4c4] approvare = firmare il dispositivo con la chiave principale di questo dispositivo
  const handleApprove = async (d) => {
    if (!d || approvingId || !io) return;
    setApprovingId(d.id);
    try {
      const ok = await firmaAltroDispositivo({ io, token, deviceId: d.device_id, curva: d.identity_key, api: apiService });
      if (!ok) throw new Error('firma non riuscita');
      // [palacan-dic33b2] nello stesso momento la sua busta: senza chiave principale non puo' firmarla da se'
      // [palacan-dic33b2b] proprio la busta coperta dal codice confrontato, mai una riletta dal server
      if (!(await firmaBustaAltroDispositivo({ io, token, deviceId: d.device_id, busta: busteViste[d.id] || null, api: apiService }))) {
        console.warn('DeviceManagementPanel: busta del dispositivo approvato non ancora firmata (si firma quando c\'e\')');
      }
      // [palacan-f5principale] F5a: e la chiave principale, nella stessa busta confrontata (cosi' firma da se' inviti, la sua busta e la v2)
      if (!(await consegnaPrincipaleAlDispositivo({ io, token, deviceId: d.device_id, busta: busteViste[d.id] || null }))) {
        console.warn('DeviceManagementPanel: chiave principale non consegnata al dispositivo approvato (la prendera\' dal backup)');
      }
      try { pubblicaElencoDispositivi({ io, token, api: apiService }).catch(() => {}); } catch (_) { /* elenco: al prossimo cambio */ }  // [palacan-t22elenco] T2-2 con l'approvato
      await loadDevices();
    } catch (e) {
      console.error('DeviceManagementPanel: errore approvazione dispositivo', e);
      setError(t('account.devices_approve_error', 'Errore nell\'approvazione del dispositivo.'));
    } finally {
      setApprovingId(null);
    }
  };

  const formatDate = (iso) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  };

  if (loading) {
    return <div className="device-panel-loading py-6 text-center text-sm text-[#F3F1EC]/60">{t('account.devices_loading', 'Caricamento dispositivi...')}</div>;
  }

  // [palacan-mobile2] prima questo dispositivo, poi gli altri attivi, in fondo i revocati
  const attivi = devices.filter((d) => !d.revoked_at);
  const ordinati = [...devices].sort((a, b) => (
    Number(b.device_id === mioDeviceId) - Number(a.device_id === mioDeviceId)
    || Number(Boolean(a.revoked_at)) - Number(Boolean(b.revoked_at))
  ));

  return (
    <div className="device-management-panel space-y-4">
      <div>
        <h3 className="text-lg font-semibold tracking-tight text-[#F3F1EC]" onClick={toccaTitolo}>{t('account.devices_title', 'I miei dispositivi')}</h3>  {/* [palacan-disp2] 5 tocchi: diagnostica */}
        <p className="mt-0.5 text-sm text-[#F3F1EC]/55">{t('account.devices_count_label', 'Dispositivi collegati')}: {attivi.length}</p>
        <p className="mt-1 text-xs text-[#F3F1EC]/40">{t('account.devices_names_private', 'I nomi restano cifrati sui tuoi dispositivi: il server non li vede.')}</p>  {/* [palacan-disp1] */}
      </div>

      {error && <div role="alert" className="device-panel-error rounded-xl border border-[#FF6E64]/30 bg-[#FF6E64]/10 px-3 py-2 text-sm text-[#FF8F85]">{error}</div>}

      {codiceMio && (
        <div className="device-panel-pending rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <p className="font-medium">{t('account.devices_this_pending_title', 'Questo dispositivo aspetta l\'approvazione')}</p>
          <p className="text-xs opacity-80">
            {t('account.devices_this_pending_body', 'Finché non è approvato non riceve i messaggi nuovi. Su un tuo altro dispositivo apri "I miei dispositivi" e approva questo solo se il codice è uguale a quello qui sotto.')}
          </p>
          <p data-testid="codice-questo-dispositivo" className="mt-1 text-center font-mono text-lg tracking-widest">{codiceMio}</p>
        </div>
      )}

      {devices.length === 0 && !error && (
        <p className="text-sm text-[#F3F1EC]/60">{t('account.devices_empty', 'Nessun dispositivo registrato ancora.')}</p>
      )}

      <ul className="device-list space-y-2">
        {ordinati.map((d) => {
          const questo = d.device_id === mioDeviceId;
          const firmato = mia ? firmatoDaPrincipale(io, mia, d) : null;
          const daApprovare = !d.revoked_at && !questo && mia && !firmato && Boolean(codici[d.id]);
          const impronta = codiceDispositivo(d.device_id);  // [palacan-sync1]
          const inConferma = confermaId === d.id || revokingId === d.id;
          const nome = (d.device_id && nomi[d.device_id] && nomi[d.device_id].nome) || d.display_name || (questo ? nomeAutomatico() : null);  // [palacan-disp1]
          return (
            <li
              key={d.id}
              className={`${d.revoked_at ? 'device-item revoked opacity-55 border-white/5' : questo ? 'device-item border-[#9DB4FF]/35 bg-[#9DB4FF]/[0.06]' : 'device-item border-white/10 bg-white/[0.03]'} rounded-2xl border px-4 py-3`}
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[#F3F1EC]/75" aria-hidden="true">
                  <Smartphone size={17} />
                </div>
                <div className="device-item-info min-w-0 flex-1">
                  <div className="flex items-center gap-1">  {/* [palacan-disp1] nome + matita per rinominare */}
                    <p className="device-item-name min-w-0 truncate text-[15px] font-medium leading-tight text-[#F3F1EC]">
                      {nome || t('account.devices_unnamed', 'Dispositivo senza nome')}
                    </p>
                    {!d.revoked_at && d.device_id && (
                      <button
                        type="button"
                        data-rinomina="si"
                        onClick={() => rinomina(d, nome)}
                        className="shrink-0 rounded-lg p-1.5 text-[#F3F1EC]/45 transition-colors hover:bg-white/[0.06] hover:text-[#F3F1EC]"
                        aria-label={t('account.devices_rename', 'Rinomina')}
                        title={t('account.devices_rename', 'Rinomina')}
                      >
                        <Pencil size={13} />
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {questo && (
                      <span className="device-item-this rounded-full bg-[#9DB4FF]/15 px-2 py-0.5 text-[11px] font-medium text-[#C9D5FF]">
                        {t('account.devices_this_device_badge', 'Questo dispositivo')}
                      </span>
                    )}
                    {!d.revoked_at && !questo && d.collegato === true && (  /* [palacan-disp2] app aperta adesso su quel dispositivo */
                      <span data-collegato="si" className="device-item-connected-badge rounded-full bg-sky-400/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                        {t('account.devices_connected_badge', 'Collegato adesso')}
                      </span>
                    )}
                    {!d.revoked_at && firmato === true && (
                      <span className="device-item-signed-badge inline-flex items-center gap-1 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                        <ShieldCheck size={11} aria-hidden="true" />
                        {t('account.devices_signed_badge', 'Firmato dalla tua chiave principale')}
                      </span>
                    )}
                    {d.revoked_at && (
                      <span className="device-item-revoked-badge rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#F3F1EC]/70">
                        {t('account.devices_revoked', 'Revocato')}{Number.isNaN(Date.parse(d.revoked_at)) ? '' : ` — ${formatDate(d.revoked_at)}`}
                      </span>
                    )}
                    {impronta && (
                      <span className="device-item-key font-mono text-[11px] text-[#F3F1EC]/45" title={t('account.devices_key_label', 'Codice')}>
                        {t('account.devices_key_label', 'Codice')} {impronta}
                      </span>
                    )}
                  </div>
                  {/* [palacan-m2] il server non manda piu' date: si mostrano solo se ci sono */}
                  {d.last_seen_at && (
                    <p className="device-item-dates mt-1 text-xs text-[#F3F1EC]/50">
                      {t('account.devices_last_seen', 'Ultimo utilizzo')}: {formatDate(d.last_seen_at)}
                    </p>
                  )}
                  {daApprovare && (
                    <p className="device-item-pending mt-1.5 text-xs text-amber-800 dark:text-amber-300">
                      {t('account.devices_pending_badge', 'Da approvare: approvalo solo se sul dispositivo nuovo vedi lo stesso codice')}
                      {' '}<span data-testid={`codice-${d.device_id}`} className="font-mono font-semibold">{codici[d.id]}</span>
                    </p>
                  )}
                </div>
              </div>

              {(daApprovare || (!d.revoked_at && !questo)) && (
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  {daApprovare && (
                    <button
                      type="button"
                      className="device-item-approve-btn rounded-full bg-[#F3F1EC] px-3.5 py-1.5 text-[13px] font-medium text-[#07080E] disabled:opacity-50"
                      disabled={approvingId === d.id}
                      onClick={() => handleApprove(d)}
                    >
                      {approvingId === d.id
                        ? t('account.devices_approving', 'Approvazione...')
                        : t('account.devices_approve_action', 'Il codice è uguale: approva')}
                    </button>
                  )}
                  {/* [palacan-mobile2] revoca in due passi (azione distruttiva); mai su questo dispositivo: per lui c'e' "Esci" */}
                  {!d.revoked_at && !questo && !inConferma && (
                    <button
                      type="button"
                      className="device-item-revoke-btn rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#FF8F85] transition-colors hover:bg-[#FF6E64]/10"
                      onClick={() => { setPasswordRevoca(''); setConfermaId(d.id); /* [palacan-r1sessioni] */ }}
                    >
                      {t('account.devices_revoke_action', 'Revoca')}
                    </button>
                  )}
                  {!d.revoked_at && !questo && inConferma && (
                    <div className="device-item-revoke-confirm flex w-full flex-col gap-2 rounded-xl bg-[#FF6E64]/[0.07] p-3 sm:flex-row sm:items-center">
                      <p className="flex-1 text-[13px] text-[#F3F1EC]/80">
                        {d.collegato === true  /* [palacan-disp2] in uso adesso: conferma piu' chiara */
                          ? t('account.devices_revoke_confirm_connected', 'Questo dispositivo è collegato adesso. Se lo revochi verrà scollegato subito e per tornare dovrà accedere di nuovo. Revocarlo?')
                          : t('account.devices_revoke_confirm', 'Revocare questo dispositivo? Non riceverà più i messaggi nuovi.')}
                      </p>
                      {/* [palacan-r1sessioni] R1c: serve la password dell'account */}
                      <CampoSegreto
                        autoComplete="current-password"
                        data-revoca-password="si"
                        valore={passwordRevoca}
                        onCambia={setPasswordRevoca /* [palacan-o1segreti] */}
                        placeholder={t('account.devices_revoke_password_label', 'Password dell\'account')}
                        aria-label={t('account.devices_revoke_password_label', 'Password dell\'account')}
                        dimensioneOcchio={26}
                        classeContenitore="w-full sm:w-44"
                        className="w-full rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-[13px] text-[#F3F1EC] placeholder:text-[#F3F1EC]/35"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="rounded-full px-3 py-1.5 text-[13px] font-medium text-[#F3F1EC]/70 hover:bg-white/5 disabled:opacity-40"
                          disabled={revokingId === d.id}
                          onClick={() => setConfermaId(null)}
                        >
                          {t('account.devices_revoke_cancel', 'Annulla')}
                        </button>
                        <button
                          type="button"
                          className="rounded-full bg-[#E5484D] px-3.5 py-1.5 text-[13px] font-semibold text-white disabled:opacity-60"
                          disabled={revokingId === d.id || !passwordRevoca /* [palacan-r1sessioni] senza password non si revoca */}
                          onClick={async () => { await handleRevoke(d.id); setConfermaId(null); }}
                        >
                          {revokingId === d.id
                            ? t('account.devices_revoking', 'Revoca in corso...')
                            : t('account.devices_revoke_confirm_yes', 'Sì, revoca')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
