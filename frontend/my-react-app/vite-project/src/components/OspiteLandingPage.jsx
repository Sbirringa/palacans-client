/**
 * OspiteLandingPage.jsx — Palacans  [palacan-ospiti2]
 *
 * Pagina pubblica su /o/:token: il link con cui un'azienda invita un ospite. Il segreto e chi invita stanno dopo il #
 * (mai al server): si leggono, si conservano come invito in sospeso e si tolgono dall'indirizzo. Poi GET /ospiti/link
 * dice quale azienda invita e per quanto tempo.
 *   - non autenticato: "Crea un account" / "Ho gia' un account" (dopo l'accesso App usa l'invito in sospeso);
 *   - autenticato con un account personale: "Entra nella conversazione" (onEntra);
 *   - autenticato con un account aziendale: si chiede un account personale.
 *     [palacan-ospiti5] con il pulsante "Esci e usa un account personale": dopo l'uscita si torna qui;
 *   - link senza la parte dopo il # (copiato dalla barra degli indirizzi): "link incompleto", non "non disponibile".
 * In fondo un link discreto all'informativa privacy (/privacy).
 */

import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import * as apiService from '../apiService';
import { leggiFrammentoOspite, leggiOspitePendente, salvaOspitePendente, segnaRitornoOspite, tokenValido } from '../utils/linkOspite';  // [palacan-ospiti5] segnaRitornoOspite
import { BRAND, FONT, FragmentHero, LanguageSwitcher, SfondoPalacan } from './palacanBrand';
import { linguaAttiva } from './testiHome';
import { testiOspite, testoDurata } from './testiOspite';

function Pulsante({ primario = false, onClick, disabled = false, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-full px-6 py-3 text-[14px] outline-none transition-[filter,background-color] duration-200 hover:brightness-110 focus-visible:ring-1"
      style={{
        fontFamily: FONT,
        fontWeight: primario ? 500 : 400,
        letterSpacing: '0.01em',
        color: primario ? BRAND.abisso : BRAND.luce,
        background: primario ? BRAND.luce : 'transparent',
        boxShadow: primario ? 'none' : `inset 0 0 0 1px ${BRAND.linea}`,
        opacity: disabled ? 0.6 : 1,
        '--tw-ring-color': BRAND.luce,
      }}
    >
      {children}
    </button>
  );
}

export default function OspiteLandingPage({
  isAuthenticated,
  aziendale = false,
  onShowPersonalLogin,
  onShowPersonalRegister,
  onEntra,
  onEsci,  // [palacan-ospiti5] account aziendale: uscita, poi di nuovo qui
}) {
  const { token } = useParams();
  const { i18n } = useTranslation();
  const t = testiOspite(linguaAttiva(i18n));

  // 'loading' | 'valid' | 'invalid' | 'incompleto' | 'entering'  [palacan-ospiti5] 'incompleto': manca la parte dopo il #
  const [status, setStatus] = useState('loading');
  const [info, setInfo] = useState(null);
  const [invitante, setInvitante] = useState('');
  const montato = useRef(true);

  useEffect(() => {
    montato.current = true;
    return () => {
      montato.current = false;
    };
  }, []);

  useEffect(() => {
    if (!tokenValido(token)) {
      setStatus('invalid');
      return undefined;
    }
    const dalLink = leggiFrammentoOspite(typeof window !== 'undefined' ? window.location.hash : '');
    if (dalLink) {
      salvaOspitePendente({ token, ...dalLink });
      try {
        window.history.replaceState(null, '', window.location.pathname);  // il segreto esce dall'indirizzo e dalla cronologia
      } catch (_) {
        /* niente */
      }
    }
    const pendente = leggiOspitePendente();
    if (!pendente || pendente.token !== token) {
      // [palacan-ospiti5] nessun segreto per questo link: e' arrivato senza la parte dopo il # (copiato dalla barra degli
      // indirizzi, dove l'app lo toglie appena letto). Prima diceva "non piu' disponibile", che e' falso.
      setStatus('incompleto');
      return undefined;
    }
    setInvitante(pendente.nome || pendente.invitante);  // [palacan-nomiaz3]
    let annullato = false;
    apiService
      .getLinkOspite(token)
      .then((dati) => {
        if (annullato) return;
        setInfo(dati);
        if (dati && typeof dati.azienda === 'string' && dati.azienda.trim()) salvaOspitePendente({ ...pendente, azienda: dati.azienda });  // [palacan-rospiti1]
        setStatus('valid');
      })
      .catch((e) => {
        if (annullato) return;
        console.warn('Invito ospite non disponibile:', e?.message || e);
        setStatus('invalid');
      });
    return () => {
      annullato = true;
    };
  }, [token]);

  const entra = async () => {
    setStatus('entering');
    try {
      const id = await onEntra?.();
      if (!id && montato.current) setStatus('invalid');
    } catch (e) {
      console.warn('Ingresso come ospite non riuscito:', e?.message || e);
      if (montato.current) setStatus('invalid');
    }
  };

  // [palacan-ospiti5] account aziendale: si esce (la pagina si ricarica) e si torna a questo invito con l'account personale
  const esci = () => {
    segnaRitornoOspite(leggiOspitePendente());
    onEsci?.();
  };

  let titolo;
  let sottotitolo = null;
  let azioni = null;

  if (status === 'loading') {
    titolo = t.caricamento;
  } else if (status === 'entering') {
    titolo = t.ingresso;
  } else if (status === 'incompleto') {  // [palacan-ospiti5]
    titolo = t.incompleto;
    sottotitolo = t.incompletoSpiega;
  } else if (status === 'invalid') {
    titolo = t.nonDisponibile;
    sottotitolo = t.nonDisponibileSpiega;
  } else {
    titolo = info?.azienda ? t.titolo(info.azienda) : t.titoloSenzaNome;
    sottotitolo = (
      <>
        {invitante && (
          <span className="block" style={{ color: BRAND.luce, marginBottom: 12 }}>
            {t.conChi(invitante)}
          </span>
        )}
        {info?.durata_minuti ? <span className="block" style={{ marginBottom: 12 }}>{t.durata(testoDurata(t, info.durata_minuti))}</span> : null}
        <span className="block">{t.spiegazione}</span>
        <span className="block text-[13px]" style={{ marginTop: 14, opacity: 0.85 }}>
          {isAuthenticated && aziendale ? t.aziendale : t.account}
        </span>
      </>
    );
    if (!isAuthenticated) {
      azioni = (
        <>
          <Pulsante primario onClick={onShowPersonalRegister}>{t.creaAccount}</Pulsante>
          <Pulsante onClick={onShowPersonalLogin}>{t.accedi}</Pulsante>
        </>
      );
    } else if (!aziendale) {
      azioni = <Pulsante primario onClick={entra}>{t.entra}</Pulsante>;
    } else if (onEsci) {  // [palacan-ospiti5] account aziendale: un modo per uscire (prima una pagina senza pulsanti)
      azioni = <Pulsante primario onClick={esci}>{t.esci}</Pulsante>;
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden" style={{ background: BRAND.abisso, color: BRAND.luce, fontFamily: FONT }}>
      <SfondoPalacan />
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6" style={{ zIndex: 20 }}>
        <LanguageSwitcher />
      </div>
      <main className="relative" style={{ zIndex: 1 }}>
        <FragmentHero titolo={titolo} sottotitolo={sottotitolo} suggerimento={null} etichettaRivedi={t.rivedi}>
          {azioni}
        </FragmentHero>
      </main>
      <a href="/privacy" className="absolute bottom-4 left-1/2 -translate-x-1/2 text-[12px] underline-offset-4 hover:underline"
        style={{ zIndex: 20, color: BRAND.luce, opacity: 0.6, fontFamily: FONT }}>
        {t.privacy}
      </a>
    </div>
  );
}
