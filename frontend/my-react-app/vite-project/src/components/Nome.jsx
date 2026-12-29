// src/components/Nome.jsx  [palacan-nomiaz3]
//
// Il nome di una persona sullo schermo. Per le aziende il server e la crittografia conoscono solo un codice
// (utils/nomiPersone.js): qui diventa il nome, e quando i nomi arrivano o cambiano lo schermo si ridisegna.
//   <Nome di={utente} />            dentro la pagina
//   const n = useNomi(); n(testo)   per titoli, etichette e testi composti
import { useEffect, useReducer } from 'react';
import { preparaNomi, testoConNomi } from '../utils/nomiPersone';

export function useNomi() {
  const [, ridisegna] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    window.addEventListener('palacan:nomi-cambiati', ridisegna);
    preparaNomi().then(ridisegna, () => null);
    return () => window.removeEventListener('palacan:nomi-cambiati', ridisegna);
  }, []);
  return testoConNomi;
}

export default function Nome({ di }) {
  return useNomi()(di) ?? null;
}
