// src/utils/consegnaPrincipale.js  [palacan-f5principale]
//
// F5a (come lo scambio di segreti tra i propri dispositivi di Matrix): un dispositivo approvato da un altro (L4c4) prima
// restava SENZA la chiave principale: non poteva firmare inviti, contatti e ingressi (buste "non autenticate"), ne' la
// propria busta, ne' la firma v2 della sua chiave di firma (G2b). Ora chi approva gli CONSEGNA la chiave principale:
//   - chiusa nella busta di QUEL dispositivo, proprio quella coperta dal codice di 8 cifre confrontato a voce (il server
//     non puo' farla arrivare a un dispositivo suo);
//   - dentro c'e' anche il device_id di destinazione ("per"): una copia girata a un altro dispositivo non vale;
//   - chi la riceve la accetta solo da un PROPRIO altro dispositivo firmato (busteSigillate: tipi "da me") e solo se il
//     materiale regge: impronta giusta e una firma di prova che si verifica con le sue chiavi pubbliche. Poi la adotta
//     come dal backup: vale solo se e' quella ATTUALE dell'account (assicuraChiavePrincipale).
import { chiavePrincipalePerBackup, firmaConPrincipale, verificaChiavePrincipale, testoAutofirma, CONTESTO_PRINCIPALE,
  ripristinaChiavePrincipaleDaBackup, assicuraChiavePrincipale } from './chiavePrincipale';
import { improntaDi } from './firmaPq';
import { inviaPrincipaleSigillata } from './busteSigillate';
import { deviceIdLocale } from './busta';

export const TIPO_PRINCIPALE = 'palacan.principale';
const t = (v) => (v == null ? '' : String(v).trim());

/** Il materiale della chiave principale regge (impronta e firma di prova con le sue chiavi)? */
export async function materialePrincipaleValido(io, m) {
  try {
    if (!m || !t(m.ed) || !t(m.pq) || !t(m.impronta) || !t(m.seme) || !t(m.pickle) || !t(m.chiavePickle)) return false;
    if ((await improntaDi(m.pq)) !== t(m.impronta)) return false;
    const { fe, fq } = firmaConPrincipale(m, CONTESTO_PRINCIPALE, testoAutofirma(io, m.ed, m.impronta));
    return await verificaChiavePrincipale(io, { ed: m.ed, pq: m.pq, impronta: m.impronta, firma_ed: fe, firma_pq: fq });
  } catch (_) {
    return false;
  }
}

/** Chi approva: consegna la chiave principale al dispositivo appena approvato, nella SUA busta (quella confrontata). */
export async function consegnaPrincipaleAlDispositivo({ io, token, deviceId, busta, invia = inviaPrincipaleSigillata }) {
  try {
    const me = t(io);
    const id = t(deviceId);
    if (!me || !token || !id || !busta || !t(busta.chiave)) return false;
    const materiale = chiavePrincipalePerBackup(me);
    if (!materiale) return false;
    return Boolean(await invia(me, { deviceId: id, busta, contenuto: { materiale, per: id } }));
  } catch (_) {
    return false;
  }
}

/** Chi riceve (busta "palacan.principale" gia' aperta e verificata: da un mio altro dispositivo firmato). */
export async function adottaPrincipaleRicevuta(io, evento, { token, dispositivo, curva, ed, assicura = assicuraChiavePrincipale } = {}) {
  try {
    const me = t(io);
    const c = evento && evento.content;
    if (!me || !evento || t(evento.sender) !== me || !c || typeof c !== 'object') return false;
    const mio = t(dispositivo) || t(deviceIdLocale());
    if (!mio || t(c.per) !== mio) {
      console.warn('⚠️ [F5] chiave principale destinata a un altro dispositivo: ignorata');
      return false;
    }
    if (!(await materialePrincipaleValido(me, c.materiale))) {
      console.warn('⚠️ [F5] chiave principale ricevuta non valida: ignorata');
      return false;
    }
    ripristinaChiavePrincipaleDaBackup(me, c.materiale);
    const esito = await assicura({ io: me, token, dispositivo: mio, curva, ed });
    console.log(`🛡️ [F5] chiave principale ricevuta dal dispositivo che ci ha approvato: ${esito && esito.stato}`);
    return Boolean(esito && esito.stato === 'firmato');
  } catch (_) {
    return false;
  }
}
