// src/components/testiPassword.js  [palacan-password2b]
//
// Messaggi del recupero della password con il codice (regole non rispettate, conferma diversa). Inglese se la lingua
// non c'e'.
const TESTI = {
  it: {
    azienda: 'Nome azienda (solo account aziendali)',  // [palacan-nomiaz2]
    aziendaVuota: 'Lascia vuoto se il tuo account è personale',
    nonValida: 'La nuova password non rispetta ancora tutti i requisiti elencati sotto il campo.',
    nonUguali: 'Le due password non coincidono.',
  },
  en: {
    azienda: 'Company name (company accounts only)',  // [palacan-nomiaz2]
    aziendaVuota: 'Leave empty for a personal account',
    nonValida: "The new password doesn't meet all the requirements listed below the field yet.",
    nonUguali: "The two passwords don't match.",
  },
  fr: {
    azienda: "Nom de l'entreprise (comptes d'entreprise uniquement)",  // [palacan-nomiaz2]
    aziendaVuota: 'Laissez vide pour un compte personnel',
    nonValida: 'Le nouveau mot de passe ne remplit pas encore toutes les exigences indiquées sous le champ.',
    nonUguali: 'Les deux mots de passe ne correspondent pas.',
  },
  es: {
    azienda: 'Nombre de la empresa (solo cuentas de empresa)',  // [palacan-nomiaz2]
    aziendaVuota: 'Déjalo vacío si tu cuenta es personal',
    nonValida: 'La nueva contraseña aún no cumple todos los requisitos indicados debajo del campo.',
    nonUguali: 'Las dos contraseñas no coinciden.',
  },
  de: {
    azienda: 'Name des Unternehmens (nur Unternehmenskonten)',  // [palacan-nomiaz2]
    aziendaVuota: 'Bei einem persönlichen Konto leer lassen',
    nonValida: 'Das neue Passwort erfüllt noch nicht alle Anforderungen unter dem Feld.',
    nonUguali: 'Die beiden Passwörter stimmen nicht überein.',
  },
};

export const LINGUE_PASSWORD = Object.keys(TESTI);

export function testoPassword(chiave, lingua) {
  const l = String(lingua || '').slice(0, 2).toLowerCase();
  return (TESTI[l] || TESTI.en)[chiave] ?? TESTI.en[chiave];
}
