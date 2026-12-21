// src/components/testiPassword.js  [palacan-password2b]
//
// Messaggi del recupero della password con il codice (regole non rispettate, conferma diversa). Inglese se la lingua
// non c'e'.
const TESTI = {
  it: {
    nonValida: 'La nuova password non rispetta ancora tutti i requisiti elencati sotto il campo.',
    nonUguali: 'Le due password non coincidono.',
  },
  en: {
    nonValida: "The new password doesn't meet all the requirements listed below the field yet.",
    nonUguali: "The two passwords don't match.",
  },
  fr: {
    nonValida: 'Le nouveau mot de passe ne remplit pas encore toutes les exigences indiquées sous le champ.',
    nonUguali: 'Les deux mots de passe ne correspondent pas.',
  },
  es: {
    nonValida: 'La nueva contraseña aún no cumple todos los requisitos indicados debajo del campo.',
    nonUguali: 'Las dos contraseñas no coinciden.',
  },
  de: {
    nonValida: 'Das neue Passwort erfüllt noch nicht alle Anforderungen unter dem Feld.',
    nonUguali: 'Die beiden Passwörter stimmen nicht überein.',
  },
};

export const LINGUE_PASSWORD = Object.keys(TESTI);

export function testoPassword(chiave, lingua) {
  const l = String(lingua || '').slice(0, 2).toLowerCase();
  return (TESTI[l] || TESTI.en)[chiave] ?? TESTI.en[chiave];
}
