// src/utils/tocco.js  [palacan-suoni1]
//
// Vibrazione breve ("tocco" del Taptic Engine) anche su iPhone, gratis e senza app:
//   - Android (Chrome): navigator.vibrate, lo standard;
//   - iPhone (Safari 17.4+): Safari non ha navigator.vibrate, ma l'interruttore nativo <input type="checkbox" switch>
//     fa un piccolo tocco quando cambia. Si usa un interruttore nascosto: un tocco singolo, non regolabile, e iOS lo
//     concede solo subito dopo un gesto dell'utente (pressione lunga, scorrimento, doppio tocco). Per un messaggio che
//     arriva da solo su iPhone di solito non vibra: li' serviranno le notifiche push (app sulla schermata Home).
//   - computer: niente.
let interruttore = null;

const haVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export function interruttoreNativo() {
  if (typeof document === 'undefined') return false;
  try {
    return 'switch' in document.createElement('input');
  } catch (_) {
    return false;
  }
}

export function toccoDisponibile() {
  return haVibrate() || interruttoreNativo();
}

function prendiInterruttore() {
  if (interruttore && interruttore.isConnected) return interruttore;
  const etichetta = document.createElement('label');
  etichetta.setAttribute('aria-hidden', 'true');
  etichetta.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  etichetta.appendChild(input);
  document.body.appendChild(etichetta);
  interruttore = etichetta;
  return etichetta;
}

/** Un tocco breve. schema: millisecondi o elenco (solo Android lo segue; iPhone fa sempre un tocco). true se ci ha provato. */
export function tocco(schema = 10) {
  try {
    if (haVibrate()) return navigator.vibrate(schema) !== false;
    if (interruttoreNativo()) {
      prendiInterruttore().click();
      return true;
    }
  } catch (_) {
    /* niente vibrazione */
  }
  return false;
}
