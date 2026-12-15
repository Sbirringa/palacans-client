// tests/diag3Backup.test.js  [palacan-backup2] [palacan-ripr2] [palacan-campi1]
// Diagnostica (solo numeri e parole fisse) per tre problemi ancora aperti, prima di correggerli:
//  - backup delle chiavi caricato ogni ~6 secondi: perche' parte ogni caricamento;
//  - "rifiutate=1" nell'elenco delle chat: con quale codice risponde il server;
//  - avviso di Chrome sul campo password: quale campo.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const leggi = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');
const app = leggi('src/App.jsx');
const api = leggi('src/apiService.js');
const inizio = app.indexOf('CRYPTO LAYER START');
const fine = app.indexOf('CRYPTO LAYER END');

describe('diagnostica del backup, delle chat rifiutate e dei campi password', () => {
  it('il backup scrive durata e motivi a ogni caricamento', () => {
    expect(app).toContain('[DIAG] backup chiavi: caricato in ${Date.now() - inizioBackup} ms, richieste ${elenco}');
    expect(app).toContain("contaMotivoBackup('programmato');");
    expect(app).toContain("forceBackupUploadRef.current = (motivo = 'chiave') => {");
    expect(app).toContain("forceBackupUploadRef.current?.('uscita');");
  });

  it('il livello crittografico non e\' toccato', () => {
    const strato = app.slice(inizio, fine);
    expect(strato).not.toContain('palacan-backup2');
    expect(strato).not.toContain('palacan-campi1');
  });

  it('le chat rifiutate dicono il codice del server', () => {
    expect(api).toContain('motivi_rifiuto=');
    expect(api).toContain("String(errore.status) : 'senza_codice'");
  });

  it('i campi password senza nome utente finiscono nella diagnostica', () => {
    expect(app).toContain('[DIAG] campi password senza nome utente:');
  });
});
