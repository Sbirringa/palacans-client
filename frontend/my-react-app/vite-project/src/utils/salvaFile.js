// src/utils/salvaFile.js  [palacan-foto1]
//
// Salva sul dispositivo una foto, un video o un file gia' decifrato. Sul telefono apre il foglio del sistema ("Salva immagine",
// "Salva su File"): su iPhone e' l'unico modo per metterlo in Foto. Sul computer lo scarica. Il file esce da Palacans solo
// perche' lo chiede la persona: da li' in poi e' una copia normale, non piu' protetta da noi.
const telefono = () => { try { return window.matchMedia('(pointer: coarse)').matches; } catch (_) { return false; } };

function scarica(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** elenco: [{ blob, nome }]. Restituisce 'condiviso', 'scaricato' o 'annullato'. */
export async function salvaSulDispositivo(elenco) {
  const file = elenco.filter((v) => v?.blob).map(({ blob, nome }) => new File([blob], nome, { type: blob.type || 'application/octet-stream' }));
  if (!file.length) return 'annullato';
  if (telefono() && navigator.canShare?.({ files: file })) {
    try {
      await navigator.share({ files: file });
      return 'condiviso';
    } catch (e) {
      if (e?.name === 'AbortError') return 'annullato';  // ci ha ripensato: niente scaricamento a sorpresa
    }
  }
  file.forEach(scarica);
  return 'scaricato';
}
