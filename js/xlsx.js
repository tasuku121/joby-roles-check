/* 依存ライブラリなしの .xlsx 読み書き
 * 書き出し：無圧縮ZIP＋最小限のスタイル（濃紺見出し・罫線・桁区切り・%・日付）
 * 取り込み：ZIPの deflate を DecompressionStream('deflate-raw') で展開（ブラウザ・Node 18+ とも標準） */
(function (root) {
  'use strict';

  // ---------- ZIP ----------
  const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  const enc = s => new TextEncoder().encode(s);
  const dec = b => new TextDecoder('utf-8').decode(b);

  function zipStore(files) { // files: [{ name, data(Uint8Array) }]
    const chunks = [], central = []; let offset = 0;
    for (const f of files) {
      const name = enc(f.name), crc = crc32(f.data), size = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), name, f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + size;
    }
    const cdSize = central.reduce((a, c) => a + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = chunks.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0)); let p = 0;
    for (const c of all) { out.set(c, p); p += c.length; }
    return out;
  }

  async function inflateRaw(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzip(buf) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('not-a-zip');
    const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    const out = {};
    for (let i = 0; i < count; i++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec(u8.subarray(p + 46, p + 46 + nlen));
      const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      const raw = u8.subarray(start, start + csize);
      out[name] = method === 0 ? raw : method === 8 ? await inflateRaw(raw) : null;
      p += 46 + nlen + xlen + clen;
    }
    return out;
  }

  // ---------- XML ----------
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, '&');

  function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function colIndex(letters) { let n = 0; for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }

  // スタイル番号（styles.xml の cellXfs の順）
  const ST = { text: 1, head: 2, num: 3, pct: 4, date: 5, title: 6, totalNum: 7, totalPct: 8, totalText: 9, input: 10, note: 11 };
  const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>' +
    '<fonts count="5"><font><sz val="10"/><color rgb="FF262626"/><name val="Meiryo UI"/></font>' +
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Meiryo UI"/></font>' +
    '<font><b/><sz val="14"/><color rgb="FF1F4E79"/><name val="Meiryo UI"/></font>' +
    '<font><b/><sz val="10"/><color rgb="FF262626"/><name val="Meiryo UI"/></font>' +
    '<font><sz val="9"/><color rgb="FF767676"/><name val="Meiryo UI"/></font></fonts>' +
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1F4E79"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF9E5"/></patternFill></fill></fills>' +
    '<borders count="2"><border/><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom></border></borders>' +
    '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="12">' +
    '<xf/>' +
    '<xf fontId="0" borderId="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="3" borderId="1" applyNumberFormat="1" applyBorder="1"/>' +
    '<xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1"/>' +
    '<xf numFmtId="165" borderId="1" applyNumberFormat="1" applyBorder="1"/>' +
    '<xf fontId="2" applyFont="1"/>' +
    '<xf numFmtId="3" fontId="3" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    '<xf numFmtId="164" fontId="3" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    '<xf fontId="3" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    '<xf numFmtId="3" fillId="4" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>' +
    '<xf fontId="4" applyFont="1"/>' +
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  function isoToSerial(isoDate) { return Math.round((Date.parse(isoDate + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000); }
  function serialToIso(n) { return new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10); }

  /* セル：値そのまま、または { v, s: 'num'|'pct'|'date'|'head'|... } */
  function cellXml(ref, cell) {
    if (cell === null || cell === undefined || cell === '') return '';
    const c = typeof cell === 'object' && !(cell instanceof Date) ? cell : { v: cell };
    let v = c.v; const sName = c.s || (typeof v === 'number' ? 'num' : 'text');
    const s = ST[sName] || 0;
    if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${s}"/>`;
    if (sName === 'date' || sName === 'dateText') { if (typeof v === 'string') v = isoToSerial(v); return `<c r="${ref}" s="${ST.date}"><v>${v}</v></c>`; }
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  }

  function sheetXml(sh) {
    const cols = (sh.widths || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
    const pane = sh.freeze ? `<sheetViews><sheetView workbookViewId="0" zoomScale="85" zoomScaleNormal="85"><pane xSplit="${sh.freeze.col || 0}" ySplit="${sh.freeze.row || 0}" topLeftCell="${colName(sh.freeze.col || 0)}${(sh.freeze.row || 0) + 1}" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>` : '<sheetViews><sheetView workbookViewId="0" zoomScale="85" zoomScaleNormal="85"/></sheetViews>';
    const rows = sh.rows.map((r, ri) => `<row r="${ri + 1}"${sh.heights && sh.heights[ri] ? ` ht="${sh.heights[ri]}" customHeight="1"` : ''}>${(r || []).map((c, ci) => cellXml(colName(ci) + (ri + 1), c)).join('')}</row>`).join('');
    const merges = sh.merges && sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      pane + '<sheetFormatPr defaultRowHeight="16"/>' + (cols ? `<cols>${cols}</cols>` : '') + `<sheetData>${rows}</sheetData>${merges}` +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>';
  }

  /* sheets: [{ name, rows: [[cell...]], widths?, freeze?: {row,col}, merges? }] → Uint8Array */
  function writeXlsx(sheets) {
    const safe = n => String(n).replace(/[\\/?*\[\]:]/g, ' ').slice(0, 31);
    const files = [
      { name: '[Content_Types].xml', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>') },
      { name: '_rels/.rels', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
      { name: 'xl/workbook.xml', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => `<sheet name="${esc(safe(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>') },
      { name: 'xl/_rels/workbook.xml.rels', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
      { name: 'xl/styles.xml', data: enc(STYLES) }
    ];
    sheets.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc(sheetXml(s)) }));
    return zipStore(files);
  }

  /* 取り込み：{ sheetName: [[値...]] }。数値は number、文字は string、空は null */
  async function readXlsx(buf) {
    const z = await unzip(buf);
    const txt = n => (z[n] ? dec(z[n]) : '');
    const shared = [];
    const ss = txt('xl/sharedStrings.xml');
    for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(unesc([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
    const wb = txt('xl/workbook.xml'), rels = txt('xl/_rels/workbook.xml.rels');
    const relMap = {};
    for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = /Id="([^"]+)"/.exec(m[0]), tg = /Target="([^"]+)"/.exec(m[0]); if (id && tg) relMap[id[1]] = tg[1]; }
    const out = {};
    for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
      const name = unesc((/name="([^"]*)"/.exec(m[0]) || [])[1] || ''), rid = (/r:id="([^"]+)"/.exec(m[0]) || [])[1];
      let target = relMap[rid] || ''; target = target.replace(/^\//, '');
      const path = target.startsWith('xl/') ? target : 'xl/' + target;
      const xml = txt(path); const rows = [];
      for (const rm of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const rn = +((/r="(\d+)"/.exec(rm[0]) || [])[1] || rows.length + 1);
        const row = [];
        for (const cm of (rm[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const attrs = cm[1], body = cm[2] || '';
          const ref = (/r="([A-Z]+)\d+"/.exec(attrs) || [])[1]; const ci = ref ? colIndex(ref) : row.length;
          const t = (/t="([^"]+)"/.exec(attrs) || [])[1];
          const vRaw = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
          let v = null;
          if (t === 's') v = shared[+vRaw];
          else if (t === 'inlineStr') v = unesc([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
          else if (t === 'str' || t === 'e') v = vRaw !== undefined ? unesc(vRaw) : null;
          else if (t === 'b') v = vRaw === '1';
          else if (vRaw !== undefined) v = Number(vRaw);
          row[ci] = v;
        }
        for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = null;
        rows[rn - 1] = row;
      }
      for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
      out[name] = rows;
    }
    return out;
  }

  const api = { writeXlsx, readXlsx, zipStore, unzip, crc32, colName, colIndex, isoToSerial, serialToIso };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.HR = root.HR || {}).xlsx = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
