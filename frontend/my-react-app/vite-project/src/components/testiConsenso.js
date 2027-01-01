// src/components/testiConsenso.js  [palacan-consenso1]
// Conferme della registrazione personale, 5 lingue. L'eta' e' scritta anche in src/public/testiLegali.js (ETA_MINIMA): un test
// controlla che siano uguali. Inglese se la lingua non c'e'.
export const ETA_REGISTRAZIONE = 16;
export const TESTI_CONSENSO = {
  en: { gruppo: 'Confirm to create the account', eta: `I am at least ${ETA_REGISTRAZIONE} years old.`, accetto: 'I accept the', termini: 'Terms and conditions', eLetto: 'and I have read the', privacy: 'Privacy policy', fine: '.', manca: 'To create the account, tick both boxes.', chiudi: 'Close',
    gruppoAzienda: "Confirm to activate the company", accettoAzienda: "On behalf of the company, I accept the", mancaAzienda: "To activate the company, accept the Terms for companies.",
    terminiAzienda: "Terms for companies", gruppoDipendente: "To enter, confirm", mancaDipendente: "To enter, accept the Terms for companies." },
  it: { gruppo: "Conferme per creare l'account", eta: `Ho almeno ${ETA_REGISTRAZIONE} anni.`, accetto: 'Accetto i', termini: 'Termini e condizioni', eLetto: 'e ho letto la', privacy: 'Privacy', fine: '.', manca: "Per creare l'account spunta tutte e due le caselle.", chiudi: 'Chiudi',
    gruppoAzienda: "Conferma per attivare l'azienda", accettoAzienda: "A nome dell'azienda, accetto i", mancaAzienda: "Per attivare l'azienda devi accettare i Termini per le aziende.",
    terminiAzienda: "Termini per le aziende", gruppoDipendente: "Conferma per entrare", mancaDipendente: "Per entrare devi accettare i Termini per le aziende." },
  fr: { gruppo: 'Confirmations pour créer le compte', eta: `J'ai au moins ${ETA_REGISTRAZIONE} ans.`, accetto: "J'accepte les", termini: 'Conditions générales', eLetto: "et j'ai lu la", privacy: 'Politique de confidentialité', fine: '.', manca: 'Pour créer le compte, il faut cocher les deux cases.', chiudi: 'Fermer',
    gruppoAzienda: "Confirmation pour activer l'entreprise", accettoAzienda: "Au nom de l'entreprise, j'accepte les", mancaAzienda: "Pour activer l'entreprise, il faut accepter les Conditions pour les entreprises.",
    terminiAzienda: "Conditions pour les entreprises", gruppoDipendente: "Confirmation pour entrer", mancaDipendente: "Pour entrer, il faut accepter les Conditions pour les entreprises." },
  es: { gruppo: 'Confirmaciones para crear la cuenta', eta: `Tengo al menos ${ETA_REGISTRAZIONE} años.`, accetto: 'Acepto los', termini: 'Términos y condiciones', eLetto: 'y he leído la', privacy: 'Política de privacidad', fine: '.', manca: 'Para crear la cuenta, marca las dos casillas.', chiudi: 'Cerrar',
    gruppoAzienda: "Confirmación para activar la empresa", accettoAzienda: "En nombre de la empresa, acepto los", mancaAzienda: "Para activar la empresa, acepta los Términos para empresas.",
    terminiAzienda: "Términos para empresas", gruppoDipendente: "Confirmación para entrar", mancaDipendente: "Para entrar, acepta los Términos para empresas." },
  de: { gruppo: 'Bestätigungen zum Erstellen des Kontos', eta: `Ich bin mindestens ${ETA_REGISTRAZIONE} Jahre alt.`, accetto: 'Ich akzeptiere die', termini: 'Nutzungsbedingungen', eLetto: 'und habe die', privacy: 'Datenschutzerklärung', fine: ' gelesen.', manca: 'Zum Erstellen des Kontos bitte beide Kästchen ankreuzen.', chiudi: 'Schließen',
    gruppoAzienda: "Bestätigung zum Aktivieren des Unternehmens", accettoAzienda: "Im Namen des Unternehmens akzeptiere ich die", mancaAzienda: "Zum Aktivieren des Unternehmens bitte die Bedingungen für Unternehmen akzeptieren.",
    terminiAzienda: "Bedingungen für Unternehmen", gruppoDipendente: "Bestätigung zum Eintreten", mancaDipendente: "Zum Eintreten bitte die Bedingungen für Unternehmen akzeptieren." },
};
export const testiConsenso = (lingua) => TESTI_CONSENSO[String(lingua || 'en').split('-')[0]] || TESTI_CONSENSO.en;

/** Mai gia' spuntate. */
export const CONSENSO_VUOTO = Object.freeze({ eta: false, termini: false });
/** soloTermini: attivazione di un'azienda, dove l'eta' non si chiede.  [palacan-consenso2] */
export const consensoCompleto = (c, soloTermini = false) => Boolean(c && c.termini === true && (soloTermini || c.eta === true));
