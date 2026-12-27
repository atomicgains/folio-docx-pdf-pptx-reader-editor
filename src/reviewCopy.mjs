import { zipSync, strToU8 } from 'fflate'
import { xmlText } from './publishing.mjs'
import { wordDiff } from './revision.mjs'
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const rels = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships'
const xml = (text) => strToU8(header + text)
export function wordPackage(body) {
  return zipSync({
    '[Content_Types].xml': xml(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
    ),
    '_rels/.rels': xml(
      '<Relationships xmlns="' +
        pkg +
        '"><Relationship Id="rId1" Type="' +
        rels +
        '/officeDocument" Target="word/document.xml"/></Relationships>'
    ),
    'word/document.xml': xml(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        body +
        '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:bottom="1080" w:left="1080" w:right="1080"/></w:sectPr></w:body></w:document>'
    ),
  })
}

// A fresh Word file keeps links, comments, personal metadata and macros from
// either source out of a comparison. Paragraph marks have their own revisions.
export function reviewCopy({ old, changes }, name) {
  const author = xmlText(name.trim().slice(0, 80) || 'Reviewer').replaceAll('"', '&quot;')
  const body = []
  let id = 0,
    length = 0,
    cursor = 0
  function revision(kind, inside) {
    if (++id > 20000) throw Error('Too many edits for a review copy. Compare smaller sections.')
    const start = '<w:' + kind + ' w:id="' + id + '" w:author="' + author + '"'
    return inside ? start + '>' + inside + '</w:' + kind + '>' : start + '/>'
  }
  function run([op, text]) {
    const tag = op === 'del' ? 'w:delText' : 'w:t'
    const content = xmlText(text)
      .split(/(\t|\r\n?|\n)/)
      .map((part) =>
        part === '\t'
          ? '<w:tab/>'
          : /^[\r\n]/.test(part)
            ? '<w:br/>'
            : '<' + tag + ' xml:space="preserve">' + part + '</' + tag + '>'
      )
      .join('')
    const r = '<w:r>' + content + '</w:r>'
    return op === 'same' ? r : revision(op, r)
  }
  function paragraph(parts, mark) {
    const props = mark ? '<w:pPr><w:rPr>' + revision(mark) + '</w:rPr></w:pPr>' : ''
    const p = '<w:p>' + props + parts.map(run).join('') + '</w:p>'
    if ((length += p.length) > 6500000)
      throw Error('Compare a shorter document to export a review copy.')
    body.push(p)
  }
  const copyTo = (end) => {
    while (cursor < end) paragraph([['same', old[cursor++]]])
  }
  for (const c of changes) {
    copyTo(c.i)
    const pairs = Math.min(c.old.length, c.next.length)
    for (let i = 0; i < pairs; i++) paragraph(wordDiff(c.old[i], c.next[i]))
    for (const t of c.old.slice(pairs)) paragraph([['del', t]], 'del')
    for (const t of c.next.slice(pairs)) paragraph([['ins', t]], 'ins')
    cursor = c.i + c.old.length
  }
  copyTo(old.length)
  return wordPackage(body.join(''))
}

// Read only our five known string fields, even from hand-edited JSON.
export function importSources(text, existing) {
  const data = JSON.parse(text)
  if (
    data?.format !== 'Atomic Gains Docs citations v1' ||
    !Array.isArray(data.sources) ||
    data.sources.length > 200
  )
    throw Error('Choose a citation list saved by Atomic Gains Docs.')
  const result = existing.slice()
  const keys = ['author', 'title', 'year', 'where', 'url']
  const id = (f) => JSON.stringify(keys.map((k) => f[k].trim()))
  const seen = new Set(existing.map(id))
  for (const record of data.sources) {
    const source = {}
    for (const key of keys) {
      const v = record?.[key]
      if (typeof v !== 'string' || v.length > (key === 'url' ? 2048 : 250) || /[\u0000-\u001f]/.test(v))
        throw Error('A source has invalid or missing fields.')
      source[key] = v
    }
    if (!source.title.trim()) throw Error('Every source needs a title.')
    if (!seen.has(id(source))) {
      result.push(source)
      seen.add(id(source))
    }
  }
  if (result.length > 200) throw Error('The combined list would exceed 200 sources.')
  return result
}
export function saveSources(list) {
  return JSON.stringify({ format: 'Atomic Gains Docs citations v1', sources: list }, null, 2)
}
