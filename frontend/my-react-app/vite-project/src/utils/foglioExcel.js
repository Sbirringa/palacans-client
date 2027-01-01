// src/utils/foglioExcel.js  [palacan-lavoro1]
//
// Un foglio Excel (.xlsx) fatto sul dispositivo, senza librerie e senza passare dal server: un .xlsx e' uno zip di file XML.
// Le celle sono testo, numeri o date vere (si ordinano e si filtrano); mai formule, quindi un titolo che inizia con "=" resta
// testo.
const codifica = new TextEncoder();
const TAVOLA = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i += 1) c = TAVOLA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

function zip(file) {
  const pezzi = []; const indice = []; let dove = 0;
  for (const [nome, testo] of file) {
    const n = codifica.encode(nome); const d = codifica.encode(testo); const c = crc(d);
    const campi = (v, lungo) => { const t = new DataView(new ArrayBuffer(lungo)); let o = 0; v.forEach(([x, q]) => { if (q === 4) t.setUint32(o, x, true); else t.setUint16(o, x, true); o += q; }); return new Uint8Array(t.buffer); };
    const comuni = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [c, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const testa = campi([[0x04034b50, 4], ...comuni], 30);
    indice.push(campi([[0x02014b50, 4], [20, 2], ...comuni, [0, 2], [0, 2], [0, 2], [0, 4], [dove, 4]], 46), n);
    pezzi.push(testa, n, d);
    dove += testa.length + n.length + d.length;
  }
  const lungo = indice.reduce((s, x) => s + x.length, 0);
  const fine = new DataView(new ArrayBuffer(22));
  fine.setUint32(0, 0x06054b50, true); fine.setUint16(8, file.length, true); fine.setUint16(10, file.length, true); fine.setUint32(12, lungo, true); fine.setUint32(16, dove, true);
  return new Blob([...pezzi, ...indice, new Uint8Array(fine.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// eslint-disable-next-line no-control-regex
const pulito = (v) => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lettera = (i) => String.fromCharCode(65 + i);
const giornoExcel = (d) => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) - Date.UTC(1899, 11, 30)) / 86400000;

/** righe: array di array (testo, numero, Date, { giorno: Date } = solo la data, null). La prima e' l'intestazione. */
export function foglioExcel({ nome, righe, larghezze = [] }) {
  const cella = (v, r, c, testa) => {
    const rif = `${lettera(c)}${r}`;
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') return `<c r="${rif}"><v>${v}</v></c>`;
    if (v instanceof Date) return `<c r="${rif}" s="2"><v>${giornoExcel(v)}</v></c>`;
    if (v.giorno) return `<c r="${rif}" s="3"><v>${Math.floor(giornoExcel(v.giorno))}</v></c>`;
    return `<c r="${rif}" t="inlineStr"${testa ? ' s="1"' : ''}><is><t xml:space="preserve">${pulito(v)}</t></is></c>`;
  };
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const P = 'http://schemas.openxmlformats.org/package/2006';
  const O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const ultima = `${lettera(Math.max(0, righe[0].length - 1))}${righe.length}`;
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${M}" xmlns:r="${O}"><sheets><sheet name="${pulito(String(nome).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || '1')}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${O}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="22" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${X}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${righe[0].map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${larghezze[i] || 18}" customWidth="1"/>`).join('')}</cols><sheetData>${righe.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cella(v, i + 1, c, i === 0)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${ultima}"/></worksheet>`],
  ]);
}
