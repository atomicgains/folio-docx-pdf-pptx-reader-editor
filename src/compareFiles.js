import { unzipSync } from 'fflate'
import { validate, limit } from '../mobile/files'

// Text only. No rendering, relationship fetching, custom XML or external entities.
// DOCX comparisons cover the main body, with tracked deletions and hidden runs omitted.
export async function otherDraft(file) {
  if (!file || file.size > limit) throw Error('Choose a DOCX, plain text or Markdown file up to 24 MB.')
  const data = new Uint8Array(await file.arrayBuffer())
  if (/\.(txt|md)$/i.test(file.name)) {
    if (data.length > 2000000) throw Error('Choose a shorter text file.')
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data)
    if (text.includes('\0')) throw Error('Use a UTF-8 text file.')
    return text.split(/\r\n?|\n/)
  }
  if (!/\.docx$/i.test(file.name)) throw Error('Choose a DOCX, TXT or MD file.')
  validate(data, 'docx')
  const part = 'word/document.xml'
  const body = unzipSync(data, { filter: (f) => f.name === part && f.originalSize <= 8 * 1024 * 1024 })[
    part
  ]
  if (!body?.length || body.byteLength > 8 * 1024 * 1024)
    throw Error('The comparison document is too large or incomplete.')
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(body)
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Unsupported XML declaration.')
  const tree = new DOMParser().parseFromString(xml, 'application/xml')
  const ns = tree.documentElement.namespaceURI
  if (tree.documentElement.localName !== 'document' || !ns || tree.querySelector('parsererror'))
    throw Error('Invalid Word document.')
  const lines = []
  for (const p of tree.getElementsByTagNameNS(ns, 'p')) {
    let line = ''
    const walk = tree.createTreeWalker(p, NodeFilter.SHOW_ELEMENT, {
      acceptNode(n) {
        if (n.namespaceURI !== ns) return NodeFilter.FILTER_SKIP
        if (['p', 'del', 'moveFrom', 'instrText'].includes(n.localName)) return NodeFilter.FILTER_REJECT
        if (
          n.localName === 'r' &&
          Array.from(n.getElementsByTagNameNS(ns, 'vanish')).some(
            (v) => !['0', 'false', 'off'].includes(v.getAttributeNS(ns, 'val'))
          )
        )
          return NodeFilter.FILTER_REJECT
        return NodeFilter.FILTER_ACCEPT
      },
    })
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.localName === 't') line += n.textContent
      if (n.localName === 'tab') line += '\t'
      if (['br', 'cr'].includes(n.localName)) line += '\n'
    }
    lines.push(line)
    if (lines.length > 30000) throw Error('Compare smaller sections of this document.')
  }
  return lines
}
