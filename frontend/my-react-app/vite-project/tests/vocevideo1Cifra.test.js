// tests/vocevideo1Cifra.test.js  [palacan-vocevideo1]
// La nostra cifratura di voce e video: chiave di una chiamata (ML-KEM-768 + segreto della chat) e ogni pezzo, nei due formati video.
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import Olm from '../src/crypto/olm.js';
import { concludi, invitoValido, nuovoInvito, rispondi } from '../src/utils/chiaveChiamata';
import { FINESTRA, MASSIMO, SIGILLO, TIPO, creaApre, creaCifra, primaFetta, proteggi, togliProtezione } from '../src/utils/cifraFotogrammi';
import { formatoCifrabile, voceCostante } from '../src/utils/mediaProtetta';

beforeAll(() => Olm.init());

const casuali = (n) => crypto.getRandomValues(new Uint8Array(n));
const finto = async () => ({ chiave: await crypto.subtle.importKey('raw', casuali(32), 'AES-GCM', false, ['encrypt', 'decrypt']), base: casuali(12) });
const contiene = (b, cerca) => Buffer.from(b).includes(Buffer.from(cerca));
const INIZIO = [0, 0, 0, 1];
const PARAMETRI = [...INIZIO, 0x67, 0x42, 0, 0x1f, 0xe9, ...INIZIO, 0x68, 0xce, 0x3c, 0x80];
const h264 = (corpo, tipo = 0x65) => Uint8Array.from([...(tipo === 0x65 ? PARAMETRI : []), ...INIZIO, tipo, 0x88, 0x84, 0x21, ...corpo]);
const vp8 = (corpo, intero = true) => Uint8Array.from([...(intero ? [0x10, 2, 0, 0x9d, 1, 0x2a, 0x80, 2, 0xe0, 1] : [0x11, 2, 0]), ...corpo]);

async function chiamata() {
  const nostro = nuovoInvito('Anna');
  const { risposta, chiavi: diBruno } = await rispondi({ invito: JSON.parse(JSON.stringify(nostro.invito)), stanza: 'R1', io: 'bruno' });
  return { nostro, risposta, diBruno };
}

describe('[palacan-vocevideo1] chiave della chiamata', () => {
  it('i due lati ottengono le stesse chiavi, diverse per verso e per voce e video, non esportabili', async () => {
    const { nostro, risposta, diBruno } = await chiamata();
    const diAnna = await concludi({ nostro, risposta, stanza: 'r1' });
    for (const genere of ['audio', 'video']) {
      const pezzo = genere === 'audio' ? casuali(80) : vp8(casuali(300));
      for (const [a, b] of [[diAnna, diBruno], [diBruno, diAnna]]) {
        const c = await creaCifra({ ...a.invio[genere], genere })(pezzo);
        expect(await creaApre({ ...b.arrivo[genere], genere })(c)).toEqual(pezzo);
        expect(await creaApre({ ...a.arrivo[genere], genere })(c)).toBeNull();  // rimandato indietro a chi l'ha scritto
      }
    }
    expect(Buffer.from(diAnna.invio.audio.base)).not.toEqual(Buffer.from(diAnna.invio.video.base));
    await expect(crypto.subtle.exportKey('raw', diAnna.invio.audio.chiave)).rejects.toThrow();
    expect(nostro.seme).toBeNull();
    expect(nostro.mio.every((x) => x === 0)).toBe(true);
  });

  it('ogni chiamata ha la sua; un\'altra chat, un altro nome o una risposta toccata non aprono niente', async () => {
    const una = await chiamata();
    const altra = await chiamata();
    expect(una.nostro.invito.pk).not.toBe(altra.nostro.invito.pk);
    await expect(concludi({ nostro: una.nostro, risposta: altra.risposta, stanza: 'r1' })).rejects.toThrow();
    await expect(concludi({ nostro: una.nostro, risposta: una.risposta, stanza: 'r2' })).rejects.toThrow();
    await expect(concludi({ nostro: una.nostro, risposta: { ...una.risposta, a: 'carla' }, stanza: 'r1' })).rejects.toThrow();
    await expect(concludi({ nostro: una.nostro, risposta: {}, stanza: 'r1' })).rejects.toThrow();
    expect(invitoValido({ v: 2, pk: 'x', c: 'y' })).toBe(false);
  });
});

describe('[palacan-vocevideo1] ogni pezzo', () => {
  it('voce, VP8 e H264 tornano identici e il contenuto non si legge', async () => {
    const k = await finto();
    for (let giro = 0; giro < 60; giro += 1) {
      const corpo = casuali(40 + giro * 7);
      const casi = [['audio', corpo], ['video', vp8(corpo)], ['video', vp8(corpo, false)], ['video', h264(proteggi(corpo).filter((x, i, a) => i < a.length - 1 || x))], ['video', h264([...proteggi(corpo), 0x80], 0x41)]];
      for (const [genere, pezzo] of casi) {
        const c = await creaCifra({ ...k, genere, da: giro * 10 })(pezzo);
        expect(contiene(c, corpo.slice(5, 25))).toBe(false);
        expect(await creaApre({ ...k, genere })(c)).toEqual(pezzo);
      }
    }
  });

  it('H264: dopo la prima fetta niente che sembri l\'inizio di un altro pezzo, e mai uno zero in fondo', async () => {
    const k = await finto();
    for (let giro = 0; giro < 400; giro += 1) {
      const c = await creaCifra({ ...k, genere: 'video', da: giro })(h264([...casuali(200), 0x80]));
      const resto = c.subarray(primaFetta(c));
      for (let i = 0; i + 2 < resto.length; i += 1) expect(resto[i] === 0 && resto[i + 1] === 0 && resto[i + 2] < 3).toBe(false);
      expect(c[c.length - 1]).toBe(TIPO.h264);
    }
    const zeri = Uint8Array.from([0, 0, 0, 0, 0, 1, 0, 0, 3, 0, 0, 0]);
    expect(togliProtezione(proteggi(zeri))).toEqual(zeri);
  });

  it('H264: se il browser accorcia i codici d\'inizio o ripete i parametri il fotogramma si apre ancora', async () => {
    const k = await finto();
    const pezzo = h264([...casuali(90), 0x80]);
    const c = await creaCifra({ ...k, genere: 'video' })(pezzo);
    const f = primaFetta(c);
    const arrivato = Uint8Array.from([...PARAMETRI, ...PARAMETRI, 0, 0, 1, ...c.subarray(f)]);
    const aperto = await creaApre({ ...k, genere: 'video' })(arrivato);
    expect(aperto.subarray(primaFetta(aperto))).toEqual(pezzo.subarray(primaFetta(pezzo)));
  });

  it('toccato, ripetuto, troppo vecchio, in chiaro o dell\'altro genere: scartato', async () => {
    const k = await finto();
    for (const [genere, pezzo] of [['audio', casuali(60)], ['video', vp8(casuali(60))], ['video', h264([...casuali(60), 0x80])]]) {
      const cifra = creaCifra({ ...k, genere });
      const apre = creaApre({ ...k, genere });
      const primo = await cifra(pezzo);
      for (let i = genere === 'video' && pezzo[0] === 0 ? primaFetta(primo) : 0; i < primo.length; i += 1) {
        const rotto = Uint8Array.from(primo);
        rotto[i] ^= 0x40;
        expect(await creaApre({ ...k, genere })(rotto), `${genere} byte ${i}`).toBeNull();
      }
      expect(await apre(pezzo)).toBeNull();
      expect(await apre(primo)).not.toBeNull();
      expect(await apre(primo)).toBeNull();
      const dopo = await creaCifra({ ...k, genere, da: FINESTRA + 5 })(pezzo);
      const inRitardo = await creaCifra({ ...k, genere, da: 10 })(pezzo);
      const vecchio = await creaCifra({ ...k, genere, da: 3 })(pezzo);
      expect(await apre(dopo)).not.toBeNull();
      expect(await apre(inRitardo)).not.toBeNull();
      expect(await apre(vecchio)).toBeNull();
      expect(await creaApre({ ...k, genere: genere === 'audio' ? 'video' : 'audio' })(primo)).toBeNull();
    }
  });

  it('lo stesso contatore non si usa mai due volte e in fondo ci si ferma', async () => {
    const k = await finto();
    const cifra = creaCifra({ ...k, genere: 'audio', da: MASSIMO });
    expect(await cifra(casuali(20))).not.toBeNull();
    expect(await cifra(casuali(20))).toBeNull();
    const insieme = creaCifra({ ...k, genere: 'audio' });
    const pezzi = await Promise.all(Array.from({ length: 50 }, () => insieme(new Uint8Array(20))));
    expect(new Set(pezzi.map((p) => Buffer.from(p).toString('hex'))).size).toBe(50);
    expect(pezzi[0].length).toBe(20 + SIGILLO + 5);
  });
});

describe('[palacan-vocevideo1] descrizione e collegamenti', () => {
  it('voce a grandezza costante, una volta sola, senza toccare il resto', () => {
    const sdp = 'v=0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;cbr=0;useinbandfec=1\r\na=rtpmap:9 G722/8000\r\n';
    const fatto = voceCostante(voceCostante({ type: 'offer', sdp }));
    expect(fatto.sdp).toBe('v=0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1;cbr=1;usedtx=0\r\na=rtpmap:9 G722/8000\r\n');
    expect(voceCostante({ type: 'offer', sdp: 'a=rtpmap:111 opus/48000/2\r\n' }).sdp).toBe('a=rtpmap:111 opus/48000/2\r\na=fmtp:111 cbr=1;usedtx=0\r\n');
    expect(voceCostante({ type: 'offer', sdp: 'o' })).toEqual({ type: 'offer', sdp: 'o' });
  });
  it('solo formati che sappiamo cifrare', () => {
    for (const m of ['video/H264', 'video/VP8', 'video/rtx', 'video/red', 'video/ulpfec']) expect(formatoCifrabile(m), m).toBe(true);
    for (const m of ['video/VP9', 'video/AV1', 'video/H265']) expect(formatoCifrabile(m), m).toBe(false);
  });
  it('nel worker niente "window"; una chiave attiva non torna indietro; chiave sbagliata = la chiamata si chiude', () => {
    expect(readFileSync('vite.config.js', 'utf8')).toContain("global: 'globalThis'");
    expect(readFileSync('src/utils/cifraMedia.worker.js', 'utf8')).toContain("if (stato === 'chiave') return;");
    const cm = readFileSync('src/callManager.js', 'utf8').replace(/\r\n/g, '\n');
    expect(cm.indexOf('protetta.invii(pc);')).toBeLessThan(cm.indexOf('const offer = await pc.createOffer();'));
    expect(cm).toMatch(/const chiavi = await concludi\([\s\S]{0,400}attiva\(chiavi\)/);
    expect(cm).not.toMatch(/concludi\([^)]*\)[^;]*catch/);
  });
});
