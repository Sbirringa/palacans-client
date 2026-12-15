// tests/setupCrypto.js  [palacan-vitest1]
//
// Con --pool=vmThreads ogni file di test gira in un contesto separato e il crypto di jsdom arriva senza 'subtle'
// (log: "Cannot read properties of undefined (reading 'digest' / 'importKey')"). Qui si usa la Web Crypto di Node,
// la stessa che i test usano gia' con threads/forks. Se 'subtle' c'e' gia', non cambia niente.
import { webcrypto } from 'node:crypto';

function metti(dove) {
  if (!dove) return;
  if (dove.crypto && dove.crypto.subtle) return;
  Object.defineProperty(dove, 'crypto', { value: webcrypto, configurable: true, writable: true, enumerable: true });
}

metti(globalThis);
if (typeof window !== 'undefined' && window !== globalThis) metti(window);
