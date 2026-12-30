// src/utils/mioDispositivoRichiedente.js  [palacan-consumo2]
//
// Un proprio dispositivo chiede una chiave di chat (App.jsx, handleOwnDeviceKeyEvent). Prima, solo per controllare chi fosse,
// si chiamava /device-bundles: una chiave usa e getta bruciata per OGNI proprio dispositivo, a ogni richiesta e da ogni altro
// dispositivo collegato, anche quando poi non si mandava niente. Ora si controlla l'elenco (non consuma), e la chiave si
// preleva solo se con quel dispositivo, gia' ammesso, manca una sessione utilizzabile (stessa scelta di
// olmService.encryptForwardedRoomKeyForDevice).
import * as olmService from '../olmService';
import { conChiaviUsaEGetta } from './dispositiviPerInvio';

export async function conChiaveSeServe({ username, token, dispositivo, sessions, preleva = conChiaviUsaEGetta }) {
  const io = String(username || '').trim();
  const sessioneCon = (id) => {
    const voce = `${io}::device::${id}`;
    const lista = (sessions && sessions[voce]) || [];
    return olmService.sessioneDaUsare(io, voce, Array.isArray(lista) ? lista : [lista]);
  };
  const [pronto] = await preleva(username, token, [dispositivo], sessioneCon);
  return pronto;
}
