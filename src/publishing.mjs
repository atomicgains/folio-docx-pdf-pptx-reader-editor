import { zipSync, strToU8 } from 'fflate'

export function xmlText(s) {
  return s
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
// Only generate allowlisted markup. No links, pasted HTML or remote images.
export function markdownPaste(s) {
  if (!s.trim() || s.length > 100000) throw Error('Paste between 1 and 100,000 characters.')
  return s
    .split(/\r\n?|\n/)
    .map((raw) => {
      const m = raw.match(/^(#{1,6})\s+(.+)$/)
      const t = m ? 'h' + m[1].length : 'p'
      const text = xmlText(m ? m[2] : raw).replace(/^[-*+] /, '• ')
      const html = text
        .replace(/\*\*([^*\n]{1,500})\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*\n]{1,500})\*/g, '<em>$1</em>')
        .replace(/~~([^~\n]{1,500})~~/g, '<s>$1</s>')
      return '<' + t + '>' + (html || '<br>') + '</' + t + '>'
    })
    .join('')
}
export function exportContent(ed) {
  const levels = new Map(ed.getOutline().map((h) => [h.blockId, Math.min(6, Math.max(1, h.level))]))
  return ed
    .getParagraphs({ fields: 'result' })
    .map((p) => ({ level: levels.get(p.blockId) || 0, text: p.acceptedText.replace(/\uFFFC/g, '') }))
    .filter((p) => p.text.trim())
}
export function markdownText(parts) {
  return parts
    .map(
      ({ level, text }) =>
        (level ? '#'.repeat(level) + ' ' : '') + text.replace(/[\\[\]*_<>\x60~#]/g, '\\$&')
    )
    .join('\n\n')
}
export function epub(parts, title, identifier, modified) {
  const body = [],
    links = []
  for (const [i, part] of parts.entries()) {
    const tag = part.level ? 'h' + part.level : 'p',
      text = xmlText(part.text)
    body.push('<' + tag + ' id="p' + i + '">' + text.replace(/\n/g, '<br/>') + '</' + tag + '>')
    if (part.level) links.push('<li><a href="book.xhtml#p' + i + '">' + text + '</a></li>')
  }
  const xhtml = (content) =>
    strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en"><head><title>' +
        xmlText(title) +
        '</title></head><body>' +
        content +
        '</body></html>'
    )
  return zipSync({
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
    ),
    'book.opf': strToU8(
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' +
        xmlText(title) +
        '</dc:title><dc:identifier id="id">urn:uuid:' +
        identifier +
        '</dc:identifier><dc:language>en</dc:language><meta property="dcterms:modified">' +
        modified +
        '</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="body" href="book.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="body"/></spine></package>'
    ),
    'nav.xhtml': xhtml(
      '<nav epub:type="toc"><h1>Contents</h1><ol>' +
        (links.join('') || '<li><a href="book.xhtml">' + xmlText(title) + '</a></li>') +
        '</ol></nav>'
    ),
    'book.xhtml': xhtml(body.join('')),
  })
}

export function spreadsheet(pages, mode = 'lines') {
  const sep = { tabs: '\t', spaces: / {2,}|\t+/, pipe: '|', comma: ',', semicolon: ';' }[mode]
  let columns = 1,
    cells = 0
  // Literal inline strings stop formula characters from becoming executable.
  // At most 24 data cells per line so all references stay within A through Z.
  const row = (n, values) =>
    '<row r="' +
    n +
    '">' +
    values
      .map(
        (s, i) =>
          '<c r="' +
          String.fromCharCode(65 + i) +
          n +
          '" t="inlineStr"><is><t xml:space="preserve">' +
          xmlText(String(s)) +
          '</t></is></c>'
      )
      .join('') +
    '</row>'
  const rows = ['']
  for (const { page, text } of pages)
    for (const [i, s] of text.split(/\r\n?|\n/).entries()) {
      if (rows.length > 50000 || s.length > 32767)
        throw Error('Export a smaller range or use plain text.')
      if (s.trim()) {
        const parts = sep ? s.split(sep, 25) : [s]
        if (parts.length > 24 || (cells += parts.length + 2) > 200000)
          throw Error('Too many columns or cells. Use fewer pages or a different separator.')
        columns = Math.max(columns, parts.length)
        rows.push(row(rows.length + 1, [page, i + 1, ...parts]))
      }
    }
  rows[0] = row(1, [
    'Page',
    'Line',
    ...Array.from({ length: columns }, (_, i) => (columns === 1 ? 'Text' : 'Column ' + (i + 1))),
  ])
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel = (kind, path) =>
    strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' +
        kind +
        '" Target="' +
        path +
        '"/></Relationships>'
    )
  return zipSync({
    '[Content_Types].xml': strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
    ),
    '_rels/.rels': rel('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': strToU8(
      '<workbook xmlns="' +
        ns +
        '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Pages" sheetId="1" r:id="rId1"/></sheets></workbook>'
    ),
    'xl/_rels/workbook.xml.rels': rel('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': strToU8(
      '<worksheet xmlns="' +
        ns +
        '"><cols><col min="3" max="' +
        (columns + 2) +
        '" width="' +
        (columns > 1 ? 24 : 90) +
        '" customWidth="1"/></cols><sheetData>' +
        rows.join('') +
        '</sheetData><autoFilter ref="A1:' +
        String.fromCharCode(66 + columns) +
        rows.length +
        '"/></worksheet>'
    ),
  })
}
