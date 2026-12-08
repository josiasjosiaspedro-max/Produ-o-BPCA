'use strict';

// A4 reference form. Keep the original coordinates and field widths.
function digitText(value, x, width, columns, y, size = 17) {
  return [...String(value)].map((char, i) =>
    `<text x="${x + (i + .5) * width / columns}" y="${y}" font-size="${size}" text-anchor="middle">${esc(char)}</text>`
  ).join('');
}

function paginated(list) {
  const lines = [];
  for (const row of grouped(list)) {
    for (let left = row.qty; left > 0; left -= 99999) {
      lines.push({...row, qty: Math.min(left, 99999)});
    }
  }
  const pages = [];
  for (let i = 0; i < lines.length; i += 20) pages.push(lines.slice(i, i + 20));
  return pages.length ? pages : [[]];
}

function pageSVG(page, index) {
  const {cnes, facility, uf} = state.settings;
  const [year, mo] = month.split('-');
  let text = digitText(cnes, 65, 219, 7, 222) +
    `<text x="319" y="222" font-size="${facility.length > 65 ? 13 : 17}">${esc(facility)}</text>` +
    digitText(uf, 65, 63, 2, 281) + digitText(mo + year, 409, 188, 6, 281) +
    digitText(String(index + 1).padStart(3, '0'), 848, 94, 3, 281);
  page.forEach((row, i) => {
    const y = 415 + i * 38.94;
    text += digitText(row.proc, 178, 236, 10, y) + digitText(row.code, 459, 141, 6, y) +
      digitText(String(row.age).padStart(3, '0'), 665, 74, 3, y) +
      digitText(String(row.qty).padStart(5, ' '), 799, 140, 5, y);
  });
  text += digitText(String(sum(page)).padStart(7, ' '), 738, 201, 7, 1195);
  return `<svg class="sheet" viewBox="0 0 1024 1448" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="BPA-C folha ${index + 1}"><image href="assets/formulario-bpa.png" width="1024" height="1448"/>${text}</svg>`;
}

// OOXML parts are written to a ZIP in store mode. Keep the Word template editable.
const enc = new TextEncoder();
const crcTable = Array.from({length: 256}, (_, byte) => {
  for (let bit = 0; bit < 8; bit++) byte = byte & 1 ? 0xedb88320 ^ (byte >>> 1) : byte >>> 1;
  return byte >>> 0;
});
function crc(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function zipWord(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  let centralLength = 0;
  for (const [name, data] of entries) {
    const path = enc.encode(name);
    const checksum = crc(data);

    const header = new Uint8Array(30 + path.length);
    const local = new DataView(header.buffer);
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint32(14, checksum, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, path.length, true);
    header.set(path, 30);
    chunks.push(header, data);

    const directory = new Uint8Array(46 + path.length);
    const entry = new DataView(directory.buffer);
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint32(16, checksum, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, path.length, true);
    entry.setUint32(42, offset, true);
    directory.set(path, 46);
    central.push(directory);
    centralLength += directory.length;
    offset += header.length + data.length;
  }

  const end = new Uint8Array(22);
  const footer = new DataView(end.buffer);
  footer.setUint32(0, 0x06054b50, true);
  footer.setUint16(8, entries.length, true);
  footer.setUint16(10, entries.length, true);
  footer.setUint32(12, centralLength, true);
  footer.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
}

function wordBlob(pages, settings, period) {
  const xml = TEMPLATE.xml;
  const bodyStart = xml.indexOf('<w:body>') + 8;
  const sectionStart = xml.lastIndexOf('<w:sectPr');
  const body = xml.slice(bodyStart, sectionStart);
  const [year, mo] = period.split('-');
  const filled = pages.map((page, i) => {
    const cells = {NAME: settings.facility};
    const put = (key, text) => [...String(text)].forEach((char, j) => { cells[key + j] = char; });
    put('CN', settings.cnes);
    put('UF', settings.uf);
    put('DATE', mo + year);
    put('PAGE', String(i + 1).padStart(3, '0'));
    put('TOTAL', String(sum(page)).padStart(7, ' '));
    page.forEach((row, j) => {
      put(`P${j}_`, row.proc);
      put(`C${j}_`, row.code);
      put(`A${j}_`, String(row.age).padStart(3, '0'));
      put(`Q${j}_`, String(row.qty).padStart(5, ' '));
    });
    return body.replace(/@@([^@]+)@@/g, (_, key) => {
      const value = cells[key] ?? '';
      // Legacy backups may contain control characters disallowed by XML 1.0.
      return esc(value.replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, ''));
    });
  }).join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  const full = xml.slice(0, bodyStart) + filled + xml.slice(sectionStart);
  const entries = Object.entries(TEMPLATE.entries).map(([name, base64]) =>
    [name, Uint8Array.from(atob(base64), char => char.charCodeAt(0))]);
  return zipWord([...entries, ['word/document.xml', enc.encode(full)]]);
}

function printHTML(html) {
  $('printarea').innerHTML = html;
  window.print();
}
window.addEventListener('afterprint', () => { $('printarea').replaceChildren(); });

function download(name, blob) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function formImageReady() {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = resolve;
    image.onerror = reject;
    image.src = 'assets/formulario-bpa.png';
  });
}

function loadScript(source) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = source;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error('Recurso indisponível.'));
    };
    document.head.append(script);
  });
}

let wordTemplate;
function loadWordTemplate() {
  wordTemplate ??= loadScript('assets/modelo-word.js').catch(error => {
    wordTemplate = undefined;
    throw error;
  });
  return wordTemplate;
}
