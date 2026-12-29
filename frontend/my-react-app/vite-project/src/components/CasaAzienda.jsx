// src/components/CasaAzienda.jsx  [palacan-grafica2]
//
// La schermata dell'azienda dopo l'accesso (Dashboard.jsx la mostra in azienda, quando nessuna chat e' aperta):
//   InsegnaAzienda  il nome dell'azienda, grande, con il saluto e quanti messaggi ci sono da leggere;
//   LatoAzienda     "Da fare": le attivita' aperte dei propri reparti, assegnate a chi guarda o a nessuno. Il testo e' cifrato
//                   e si apre qui, con le chiavi del dispositivo: quelle che non si aprono non si mostrano.
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Plus } from 'lucide-react';
import { getRoomTasks } from '../apiService';
import { misureNome } from './testiAccessoAzienda';
import { testoCasa, saluto, scadenza } from './testiCasaAzienda';
import './casaAzienda.css';

const MAX_REPARTI = 20;
const MAX_COSE = 6;
const nonLetti = (r) => (r?.nascosta ? 0 : Math.max(0, Number(r?.unread_count ?? r?.unreadCount ?? 0) || 0));

export function InsegnaAzienda({ nomeAzienda, nome, stanze, onScrivi }) {
  const { i18n } = useTranslation();
  const x = testoCasa(i18n?.language);
  const nuovi = (Array.isArray(stanze) ? stanze : []).reduce((n, r) => n + nonLetti(r), 0);
  return (
    <div className="az-insegna-casa">
      <h1 style={misureNome(nomeAzienda)}>{nomeAzienda}</h1>
      <div className="az-insegna-riga">
        <p>{saluto(x, new Date().getHours())}{nome ? ` ${nome}` : ''}. {nuovi > 0 ? x.nuovi(nuovi) : x.lettoTutto}</p>
        <button type="button" className="az-scrivi" onClick={onScrivi}><Plus size={20} aria-hidden="true" />{x.scrivi}</button>
      </div>
    </div>
  );
}

/** Le attivita' da mostrare: aperte, leggibili, mie o di nessuno; prima quelle che scadono prima, poi quelle senza data. */
export function coseDaFare(perReparto, { io, mioId }) {
  const quando = (a) => (a.due_date ? new Date(a.due_date).getTime() : Infinity);
  return perReparto
    .flatMap(({ stanza, attivita }) => attivita.map((a) => ({ ...a, stanza })))
    .filter((a) => a.status === 'open' && !a.undecryptable && a.title)
    .filter((a) => !a.assegnato || String(a.assegnato.id) === String(mioId) || a.assegnato.username === io)
    .sort((a, b) => (quando(a) === quando(b) ? 0 : quando(a) - quando(b)))
    .slice(0, MAX_COSE);
}

export function LatoAzienda({ stanze, authToken, io, mioId, decifra, nomeStanza, onApri, onAmministra }) {
  const { i18n } = useTranslation();
  const x = testoCasa(i18n?.language);
  const [cose, setCose] = useState([]);
  const reparti = (Array.isArray(stanze) ? stanze : [])
    .filter((r) => r?.id && r.is_corporate === true && r.room_kind === 'department' && !r.nascosta).slice(0, MAX_REPARTI);
  const quali = reparti.map((r) => r.id).sort().join('|');

  useEffect(() => {
    if (!authToken || !quali || typeof decifra !== 'function') { setCose([]); return undefined; }
    let fermo = false;
    Promise.all(reparti.map((stanza) => getRoomTasks(stanza.id, authToken)
      .then((lista) => ({ stanza, attivita: decifra(lista.filter((a) => a?.status === 'open')) }))
      .catch(() => ({ stanza, attivita: [] }))))
      .then((tutte) => { if (!fermo) setCose(coseDaFare(tutte, { io, mioId })); });
    return () => { fermo = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "quali" riassume i reparti: niente richieste a ogni messaggio
  }, [quali, authToken, decifra, io, mioId]);

  return (
    <section className="az-riquadro az-lato" aria-labelledby="az-da-fare">
      <h2 id="az-da-fare">{x.daFare}</h2>
      {cose.length === 0 ? <p className="az-niente">{x.niente}</p> : (
        <ul>
          {cose.map((c) => {
            const entro = scadenza(c.due_date, x, i18n?.language);
            return (
              <li key={c.id}>
                <button type="button" className="az-cosa" onClick={() => onApri(c.stanza)}>
                  <span>{c.title}<small>{nomeStanza(c.stanza)}</small></span>
                  {entro && <time dateTime={c.due_date} data-scaduta={entro.scaduta ? 'si' : undefined}>{entro.testo}</time>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {onAmministra && (
        <button type="button" className="az-vai" onClick={onAmministra}><span>{x.amministra}</span><ArrowRight size={20} aria-hidden="true" /></button>
      )}
    </section>
  );
}
