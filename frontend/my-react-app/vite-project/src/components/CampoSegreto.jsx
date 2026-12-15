// src/components/CampoSegreto.jsx  [palacan-o1segreti]
//
// Campo per password, passphrase e codici segreti, usato da tutta l'app.
// - Il segreto NON finisce nella pagina. Un campo "controllato" da React (value={...}) copia il valore anche
//   nell'attributo value="..." dell'elemento: lo leggono strumenti di sviluppo, estensioni, regole CSS iniettate
//   (il "keylogger CSS") e l'avviso di Chrome in console lo stampa per intero. Qui React non controlla il campo: il valore
//   vive solo nella proprieta' del campo, e per svuotarlo dopo l'uso si scrive li' (mai nell'attributo).
// - Occhio per vedere quello che si scrive (come Signal e WhatsApp). Parte nascosto e si richiude da solo quando il
//   campo si svuota, quando si disattiva (invio in corso) e quando la scheda va in secondo piano.
// - Mentre si scrive, niente correttore ortografico/automatico: quello "avanzato" del browser puo' mandare il testo
//   scritto ai suoi server, e da visibile un segreto sarebbe testo come un altro.
// - Avviso "Bloc Maiusc attivo" mentre si scrive, letto anche dai lettori di schermo.
// Una stringa in JavaScript non si puo' cancellare dalla memoria: quello che si toglie qui sono le esposizioni vere
// (pagina, attributo, console, estensioni), non la memoria del processo.
import React, { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff } from 'lucide-react';

// Per i segreti che NON sono la password di accesso (passphrase del backup, password di una stanza, password
// temporanea di un dipendente): i gestori di password non devono proporli ne' salvarli al posto della password.
export const NON_E_LA_PASSWORD = Object.freeze({
  autoComplete: 'off',
  'data-1p-ignore': 'true',
  'data-lpignore': 'true',
  'data-bwignore': 'true',
  'data-form-type': 'other',
});

function leggiMaiuscole(evento) {
  try {
    if (evento && typeof evento.getModifierState === 'function') return Boolean(evento.getModifierState('CapsLock'));
  } catch (_) { /* browser senza getModifierState */ }
  return null;
}

const NASCOSTO = { position: 'absolute', width: 1, height: 1, margin: -1, padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 };

const CampoSegreto = forwardRef(function CampoSegreto({
  valore = '',
  onCambia,
  visibileIniziale = false,
  conOcchio = true,
  avvisoMaiuscole = true,
  dimensioneOcchio = 34,
  coloreOcchio = '#8D8FA0',
  coloreAvviso = '#F5C26B',
  classeContenitore,
  stileContenitore,
  id,
  disabled,
  style,
  onKeyDown,
  onKeyUp,
  onBlur,
  'aria-describedby': descrittoDa,
  // ignorati apposta: il campo non e' mai controllato da React
  value: _value,
  defaultValue: _defaultValue,
  onChange: _onChange,
  type: _type,
  ...resto
}, refEsterno) {
  const { t } = useTranslation();
  const idReact = useId();
  const idCampo = id || `segreto-${idReact.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const idAvviso = `${idCampo}-maiuscole`;
  const campo = useRef(null);
  const [visibile, setVisibile] = useState(Boolean(visibileIniziale));
  const [maiuscole, setMaiuscole] = useState(false);

  const collega = useCallback((nodo) => {
    campo.current = nodo;
    if (typeof refEsterno === 'function') refEsterno(nodo);
    else if (refEsterno) refEsterno.current = nodo;
  }, [refEsterno]);

  // il valore va nella PROPRIETA' del campo, mai nell'attributo: cosi' chi lo usa puo' svuotarlo dopo l'uso
  useLayoutEffect(() => {
    const nodo = campo.current;
    const testo = valore == null ? '' : String(valore);
    if (nodo && nodo.value !== testo) nodo.value = testo;
  }, [valore]);

  // si richiude da solo: campo svuotato (torna com'era all'inizio), invio in corso
  useEffect(() => {
    if (!valore) setVisibile(Boolean(visibileIniziale));
    else if (disabled && !visibileIniziale) setVisibile(false);
  }, [valore, disabled, visibileIniziale]);

  // ...e quando la scheda va in secondo piano (cambio app, schermo condiviso, telefono posato)
  useEffect(() => {
    if (typeof document === 'undefined' || visibileIniziale) return undefined;
    const nascondi = () => { if (document.visibilityState === 'hidden') setVisibile(false); };
    document.addEventListener('visibilitychange', nascondi);
    return () => document.removeEventListener('visibilitychange', nascondi);
  }, [visibileIniziale]);

  const aggiornaMaiuscole = (evento) => {
    const stato = leggiMaiuscole(evento);
    if (stato !== null) setMaiuscole(stato);
  };

  const cambiaVisibile = () => {
    setVisibile((v) => !v);
    const nodo = campo.current;
    if (nodo && typeof nodo.focus === 'function') nodo.focus();
  };

  const mostraAvviso = avvisoMaiuscole && maiuscole;
  const descrizione = [descrittoDa, mostraAvviso ? idAvviso : null].filter(Boolean).join(' ') || undefined;
  const etichettaOcchio = visibile ? t('account.secret_hide', 'Nascondi password') : t('account.secret_show', 'Mostra password');

  return (
    <div className={classeContenitore} style={stileContenitore} data-campo-segreto-contenitore="si">
      <div style={{ position: 'relative' }}>
        <input
          {...resto}
          ref={collega}
          id={idCampo}
          type={visibile ? 'text' : 'password'}
          disabled={disabled}
          onChange={(e) => { if (onCambia) onCambia(e.target.value); }}
          onKeyDown={(e) => { aggiornaMaiuscole(e); if (onKeyDown) onKeyDown(e); }}
          onKeyUp={(e) => { aggiornaMaiuscole(e); if (onKeyUp) onKeyUp(e); }}
          onBlur={(e) => { setMaiuscole(false); if (onBlur) onBlur(e); }}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="none"
          aria-describedby={descrizione}
          data-campo-segreto="si"
          style={conOcchio ? { ...style, paddingRight: dimensioneOcchio + 10 } : style}
        />
        {conOcchio && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault() /* il campo resta attivo: la tastiera del telefono non si chiude */}
            onClick={cambiaVisibile}
            disabled={disabled}
            aria-label={etichettaOcchio}
            title={etichettaOcchio}
            aria-pressed={visibile ? 'true' : 'false'}
            aria-controls={idCampo}
            data-occhio="si"
            style={{
              position: 'absolute', top: '50%', right: 5, transform: 'translateY(-50%)',
              width: dimensioneOcchio, height: dimensioneOcchio, padding: 0, border: 0, borderRadius: 999,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              background: 'transparent', color: coloreOcchio, cursor: disabled ? 'default' : 'pointer',
            }}
          >
            {visibile
              ? <EyeOff size={Math.round(dimensioneOcchio / 2)} aria-hidden="true" />
              : <Eye size={Math.round(dimensioneOcchio / 2)} aria-hidden="true" />}
          </button>
        )}
      </div>
      {/* sempre presente (le regioni "live" vanno create prima del testo), visibile solo con il Bloc Maiusc */}
      <p
        id={idAvviso}
        role="status"
        aria-live="polite"
        data-avviso-maiuscole={mostraAvviso ? 'si' : 'no'}
        style={mostraAvviso ? { margin: '6px 2px 0', fontSize: 12.5, lineHeight: 1.4, color: coloreAvviso } : NASCOSTO}
      >
        {mostraAvviso ? t('account.caps_lock_on', 'Bloc Maiusc attivo') : ''}
      </p>
    </div>
  );
});

export default CampoSegreto;
