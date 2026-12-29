// tests/vel3.test.js  [palacan-vel3]
// Chat che appaiono subito: l'elenco salvato sul dispositivo si mostra prima della risposta del server; finche'
// l'elenco o la chat non sono noti si vede uno scheletro, mai "nessuna chat" / "nessun messaggio" per un attimo; le
// bolle si animano solo se arrivano dopo l'apertura, e niente animazioni con "riduci movimento".
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync('src/App.jsx', 'utf8');
const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
const css = readFileSync('src/styles/palacan-tema.css', 'utf8');

describe('[palacan-vel3] elenco delle chat subito', () => {
  it("all'avvio si legge l'elenco salvato sul dispositivo, senza aspettare la crittografia o il server", () => {
    const blocco = app.slice(app.indexOf('[palacan-vel3] elenco delle chat subito'), app.indexOf('/* ── Session restore'));
    expect(blocco).toContain('localStorage.getItem(`rooms_${currentUsername}`)');
    expect(blocco).toContain('setElencoPronto(true)');
    expect(blocco).not.toContain('isOlmReady');
    expect(blocco).toMatch(/\}, \[currentUsername\]\);/);
  });

  it("la risposta del server (o il suo errore) rende l'elenco noto", () => {
    const restore = app.slice(app.indexOf('/* ── Session restore'), app.indexOf('/* ── WebSocket lifecycle'));
    expect((restore.match(/setElencoPronto\(true\);  \/\/ \[palacan-vel3\]/g) || []).length).toBe(2);
  });

  it("la Dashboard riceve elencoPronto e mostra lo scheletro al posto di \"nessuna chat\"", () => {
    expect(app).toContain('elencoPronto={elencoPronto}');
    expect(dash).toContain('elencoPronto={elencoPronto}');
    expect((dash.match(/recentRooms, elencoPronto = true, currentRoom, messages, messagesLoading,/g) || []).length).toBe(2);
    const i = dash.indexOf('displayedRooms.length === 0 && !elencoPronto ?');
    expect(i).toBeGreaterThan(0);
    expect(dash.indexOf('<ScheletroElenco />', i)).toBeGreaterThan(i);
    expect(dash.indexOf('<ScheletroElenco />', i)).toBeLessThan(dash.indexOf('<EmptyConversationState', i));
  });
});

describe('[palacan-vel3] apertura di una chat', () => {
  it('il caricamento non finisce con lo svuotamento della lista: servono messaggi o la risposta del server', () => {
    const blocco = app.slice(app.indexOf('const aperturaStanzaRef'), app.indexOf('/* ── v1.4-C'));
    expect(blocco).toContain('richiesta: fetchHistoryRequestIdRef.current');
    expect(blocco).toContain('messages.length > 0');
    expect(blocco).toContain('fetchHistoryRequestIdRef.current > apertura.richiesta && !historyLoadInProgressRef.current');
    expect(blocco).toContain('setTimeout(() => setMessagesLoading(false), 8000)');
    expect(app).not.toMatch(/useEffect\(\(\) => \{\n {4}setMessagesLoading\(false\);\n {2}\}, \[messages\]\);/);
  });

  it('scheletro della conversazione al posto della rotella, con il testo per i lettori di schermo', () => {
    const blocco = dash.slice(dash.indexOf('const LoadingMessagesState'), dash.indexOf('const ScheletroElenco'));
    expect(blocco).toContain('pa-scheletro-chat');
    expect(blocco).toContain('aria-busy="true"');
    expect(blocco).toContain("dashboard.empty_states.loading_conversation");
    expect(blocco).not.toContain('animate-spin');
  });

  it('le bolle si animano solo se arrivano dopo, e mai con "riduci movimento"', () => {
    expect(dash).toContain("useReducedMotion } from 'framer-motion'");
    expect(dash).toContain(': { opacity: 0, y: 10, scale: 0.98 }) : false}');  // app personale; in azienda il mio messaggio parte dal campo
    expect(dash).not.toContain('initial={{ opacity: 0, y: 14, scale: 0.97 }}');
    const f = dash.slice(dash.indexOf('const bollaNuova'), dash.indexOf('const bollaNuova') + 200);
    expect(f).toContain('!riduciMovimento');
  });

  it('ingressi brevi solo all\'apertura, spenti con prefers-reduced-motion', () => {
    expect(dash).toContain("'flex h-full w-full min-h-0 flex-col pa-entra-chat'");
    const blocco = css.slice(css.indexOf('[palacan-vel3]'));
    expect(blocco).toMatch(/@keyframes pa-entra-chat \{ from \{ opacity: 0; transform: translateX\(18px\); \} to \{ opacity: 1; transform: none; \} \}/);
    expect(blocco).toMatch(/prefers-reduced-motion: reduce\)[^}]*pa-entra-chat[^}]*animation: none/);
    expect(blocco).not.toMatch(/animation-fill-mode|forwards/);
  });
});
