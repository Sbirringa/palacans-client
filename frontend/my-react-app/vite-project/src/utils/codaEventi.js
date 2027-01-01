// src/utils/codaEventi.js  [palacan-chiamate5]
//
// Eventi dal vivo consegnati UNO ALLA VOLTA, senza perderne. Prima ogni evento si scriveva in uno stato di React: se ne
// arrivavano due prima del disegno successivo (telefono occupato, raffica di segnali di una chiamata, chiave arrivata tardi
// per piu' segnali insieme) il secondo cancellava il primo. Se spariva l'invito il telefono non squillava; se spariva la
// risposta la chiamata restava su "connessione".
// Si usa come useState: const [evento, arriva] = useCodaEventi();  evento torna null quando la coda e' vuota.
import { useEffect, useState } from 'react';

export function useCodaEventi() {
  const [coda, setCoda] = useState([]);
  useEffect(() => { if (coda.length) setCoda((c) => c.slice(1)); }, [coda]);  // parte dopo che chi ascolta ha visto il primo
  const [arriva] = useState(() => (evento) => { if (evento) setCoda((c) => [...c, evento]); });
  return [coda[0] || null, arriva];
}
