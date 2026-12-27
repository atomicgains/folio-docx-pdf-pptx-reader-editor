import { PDFName, PDFDict, PDFStream } from 'pdf-lib'
import { visibleBox } from './pdfOutput.mjs'

// Inspect resources without interpreting page scripts or decoding image streams.
// A declared resource may be unused. This is an estimate, never a compliance seal.
const key = PDFName.of
const value = (obj, name) => (obj instanceof PDFDict ? obj.lookup(key(name)) : undefined)
const label = (obj) =>
  obj
    ?.decodeText?.()
    ?.replace(/[\x00-\x1f]/g, ' ')
    .slice(0, 100) || ''
function resources(page) {
  const fonts = new Set(),
    images = new Set(),
    visited = new Set()
  let incomplete = false,
    count = 0
  function walk(dict, depth) {
    if (!(dict instanceof PDFDict) || visited.has(dict)) return
    if (depth > 6 || visited.size >= 200) {
      incomplete = true
      return
    }
    visited.add(dict)
    for (const type of ['Font', 'XObject']) {
      const entries = value(dict, type)
      if (!(entries instanceof PDFDict)) continue
      for (const name of entries.keys()) {
        if (++count > 2000) {
          incomplete = true
          return
        }
        const item = entries.lookup(name)
        if (type === 'Font') {
          const child = value(item, 'DescendantFonts')?.lookup?.(0) || item
          const fd = value(child, 'FontDescriptor')
          if (label(value(item, 'Subtype')) === 'Type3') continue
          if (!['FontFile', 'FontFile2', 'FontFile3'].some((k) => value(fd, k) instanceof PDFStream))
            fonts.add(label(value(item, 'BaseFont')) || label(name) || 'Unnamed font')
        } else {
          const obj = item?.dict,
            kind = label(value(obj, 'Subtype'))
          if (kind === 'Form') walk(value(obj, 'Resources'), depth + 1)
          if (kind === 'Image') images.add(label(value(obj, 'ColorSpace')) || 'Other or unspecified')
        }
      }
    }
  }
  walk(page.node.Resources(), 0)
  return { fonts, images, incomplete }
}
export function printCheck(doc, indices) {
  const lines = ['Print check', 'Page dimensions use the visible crop box. Sizes are in inches.']
  const sizes = new Set()
  let length = 0
  for (const index of indices) {
    const page = doc.getPage(index),
      { w, h, angle } = visibleBox(page)
    const scale = value(page.node, 'UserUnit')?.asNumber?.() ?? 1
    const size = ((w * scale) / 72).toFixed(2) + ' x ' + ((h * scale) / 72).toFixed(2)
    sizes.add(size)
    const { fonts, images, incomplete } = resources(page)
    const trim = page.getTrimBox(),
      bleed = page.getBleedBox()
    const margins = [
      trim.x - bleed.x,
      trim.y - bleed.y,
      bleed.x + bleed.width - trim.x - trim.width,
      bleed.y + bleed.height - trim.y - trim.height,
    ]
    const annotations = page.node.Annots()?.size() ?? 0
    const report = [
      'Page ' + (index + 1) + ' | ' + size + ' in | ' + angle + ' degrees',
      'Minimum bleed beyond trim: ' +
        ((Math.min(...margins) * scale) / 72).toFixed(3) +
        ' in' +
        (page.node.has(key('BleedBox')) ? '' : ' (no explicit bleed box)'),
      'Fonts without an embedded file: ' + ([...fonts].join(', ') || 'None identified'),
      'Image color spaces: ' + ([...images].join(', ') || 'No image resources found'),
      annotations ? annotations + ' annotations or fields. Check print settings.' : '',
      incomplete ? 'Resource limit reached. Inspect this page separately.' : '',
    ]
      .filter(Boolean)
      .join('\n')
    if ((length += report.length) > 1000000) throw Error('Check fewer pages at once.')
    lines.push(report)
  }
  lines.splice(
    2,
    0,
    sizes.size > 1
      ? 'Mixed page sizes or orientations. Check scaling.'
      : 'One visible page size in the selection.'
  )
  lines.push(
    'Resource lists may include unused fonts and images. Check artwork, image resolution, ink, overprint and bleed with your printer. This report does not certify PDF/X or PDF/A.'
  )
  return lines.join('\n\n')
}
export function setReadingInfo(doc, { docTitle, language }) {
  const title = docTitle.trim(),
    tag = language.trim()
  if (!title && !tag) throw Error('Enter a title or a language.')
  if (title.length > 300 || /[\x00-\x1f]/.test(title))
    throw Error('Choose a shorter title without line breaks.')
  if (tag) {
    let canonical
    try {
      canonical = Intl.getCanonicalLocales(tag)[0]
    } catch {}
    if (!canonical || canonical.length > 63)
      throw Error('Enter a language tag such as en-US, es or fr-CA.')
    doc.setLanguage(canonical)
  }
  if (title) doc.setTitle(title, { showInWindowTitleBar: true })
}
