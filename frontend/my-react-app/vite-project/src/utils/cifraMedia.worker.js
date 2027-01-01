// src/utils/cifraMedia.worker.js  [palacan-vocevideo1]
//
// Il browser fa passare da qui ogni pezzo di voce e video prima di spedirlo e appena arrivato (RTCRtpScriptTransform).
// Tre stati, decisi solo da mediaProtetta.js:
//   attesa   la chiave non c'e' ancora: non passa niente (meglio un attimo di silenzio che un pezzo senza la nostra cifratura)
//   chiave   si cifra e si apre; quello che non si apre si scarta
//   passa    l'altro dispositivo non sa farlo (app o browser vecchio): resta la cifratura del browser, e l'app lo dice
import { creaApre, creaCifra } from './cifraFotogrammi';

let stato = 'attesa';
let chiavi = null;  // { invio: { audio, video }, arrivo: { audio, video } }
const mittenti = new Set();

self.onmessage = ({ data }) => {
  if (stato === 'chiave') return;  // una volta attiva non si torna indietro
  if (data?.passa) stato = 'passa';
  else if (data?.chiavi) { chiavi = data.chiavi; stato = 'chiave'; }
  // i fotogrammi fermati prima della chiave mancano all'altro: si riparte da un'immagine intera
  for (const t of mittenti) try { t.generateKeyFrame?.()?.catch?.(() => {}); } catch (_) { /* la chiede chi riceve */ }
};

self.onrtctransform = ({ transformer }) => {
  const { verso, genere } = transformer.options;
  if (verso === 'invio' && genere === 'video') mittenti.add(transformer);
  let lavora = null;
  const passaggio = new TransformStream({
    async transform(pezzo, uscita) {
      if (stato === 'passa') { uscita.enqueue(pezzo); return; }
      if (stato !== 'chiave') return;
      if (!lavora) lavora = (verso === 'invio' ? creaCifra : creaApre)({ ...chiavi[verso][genere], genere });
      const fatto = await lavora(new Uint8Array(pezzo.data));
      if (!fatto) return;
      pezzo.data = fatto.buffer;
      uscita.enqueue(pezzo);
    },
  });
  transformer.readable.pipeThrough(passaggio).pipeTo(transformer.writable).catch(() => {});
};

self.postMessage('pronto');  // solo adesso gli si puo' collegare una chiamata
