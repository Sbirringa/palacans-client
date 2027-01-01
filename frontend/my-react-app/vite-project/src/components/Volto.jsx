// src/components/Volto.jsx  [palacan-azienda58]
// Il volto di una persona (tondo) o di un reparto (quadrato): il colore viene dal codice, l'iniziale dal nome.
import { useNomi } from './Nome';

export const quale = (testo) => {  // stesso conto dell'avatar dell'app (pages/Dashboard.jsx): stesso colore dappertutto
  let h = 0;
  for (let i = 0; i < testo.length; i += 1) h = Math.imul(31, h) + testo.charCodeAt(i) | 0;
  return Math.abs(h) % 6;
};

export default function Volto({ username, size = 46, reparto = false }) {
  const n = useNomi();
  const di = String(username || '?');
  return (
    <span className="az-volto-tinta" data-tinta={quale(di)} data-reparto={reparto ? 'si' : undefined} style={{ '--az-s': `${size}px` }} aria-hidden="true">
      {(String(n(di) || '?').trim().charAt(0) || '?').toUpperCase()}
    </span>
  );
}
