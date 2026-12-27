import { spreadsheet } from './publishing.mjs'
import { PDFDocument, PDFName } from 'pdf-lib'
import { zipSync } from 'fflate'
import { pageImage, withInput } from './scan'
import { stampPDF, textDocx, pictureDeck } from './pdfOutput.mjs'
import { pageList } from './pageRanges.mjs'
import { wordDiff } from './revision.mjs'

async function read(viewer, index, signal) {
  const selection = viewer.get('selection')
  if (!selection.canCopy()) throw Error('Copying is unavailable.')
  const page = viewer.documents.getPage(index).ref
  return (
    (await selection.readTextInRange(
      { start: { page, index: 0 }, end: { page, index: Number.MAX_SAFE_INTEGER } },
      { signal }
    )) || ''
  )
}
async function raster(blob, max, gray = false) {
  const img = new Image(),
    url = URL.createObjectURL(blob)
  try {
    img.src = url
    await img.decode()
    const c = document.createElement('canvas'),
      ctx = c.getContext('2d')
    const ratio = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    c.width = Math.max(1, Math.round(img.naturalWidth * ratio))
    c.height = Math.max(1, Math.round(img.naturalHeight * ratio))
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    if (gray) {
      const pic = ctx.getImageData(0, 0, c.width, c.height),
        pixels = pic.data
      for (let k = 0; k < pixels.length; k += 4)
        pixels[k] =
          pixels[k + 1] =
          pixels[k + 2] =
            Math.round(0.2126 * pixels[k] + 0.7152 * pixels[k + 1] + 0.0722 * pixels[k + 2])
      ctx.putImageData(pic, 0, 0)
    }
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}
async function comparePage(a, b, index, signal) {
  // Bound memory to two thumbnails at once. The report lists pages in order,
  // and identifies approximate visual differences separately from text edits.
  const prev = await read(a, index, signal),
    next = await read(b, index, signal)
  const first = await raster(await pageImage(a, index, 1), 700)
  const last = await raster(await pageImage(b, index, 1), 700)
  const w = first.width,
    h = first.height
  let result = ''
  const size1 = a.documents.getPage(index).size,
    size2 = b.documents.getPage(index).size
  if (
    w !== last.width ||
    h !== last.height ||
    size1.width !== size2.width ||
    size1.height !== size2.height
  )
    result = 'Page size changed.'
  else {
    const x = first.getContext('2d').getImageData(0, 0, w, h).data
    const y = last.getContext('2d').getImageData(0, 0, w, h).data
    let changed = 0,
      top = h,
      bottom = 0
    for (let k = 0; k < x.length; k += 4) {
      if (Math.abs(x[k] - y[k]) + Math.abs(x[k + 1] - y[k + 1]) + Math.abs(x[k + 2] - y[k + 2]) > 60) {
        const row = Math.floor(k / (4 * w))
        top = Math.min(top, row)
        bottom = Math.max(bottom, row)
        changed++
      }
    }
    if (changed)
      result =
        changed.toLocaleString() +
        ' changed preview pixels, ' +
        Math.floor((top / h) * 100) +
        '% to ' +
        Math.ceil(((bottom + 1) / h) * 100) +
        '% down the page.'
  }
  if (prev !== next) {
    const diffs = wordDiff(prev, next).filter(([op]) => op !== 'same')
    result +=
      '\n' +
      diffs
        .slice(0, 100)
        .map(([op, t]) => (op === 'ins' ? '+ Added: ' : '- Removed: ') + t.slice(0, 1200))
        .join('\n')
    if (diffs.length > 100 || diffs.some(([, t]) => t.length > 1200))
      result += '\nExcerpt only. Check the original pages.'
  }
  return result.trim()
}
async function differences({ viewer, pages, file, maxBytes, progress, signal }) {
  if (!file || !file.size || file.size > maxBytes || !file.name.toLowerCase().endsWith('.pdf'))
    throw Error('Choose a second PDF within the file size limit.')
  return withInput(
    file,
    async (other) => {
      const count = other.documents.getActive().pageCount
      if (Math.max(pages, count) > (__MOBILE__ ? 50 : 250)) throw Error('Compare shorter PDFs.')
      const report = []
      let used = 0
      for (let i = 0; i < Math.max(pages, count); i++) {
        signal.throwIfAborted()
        progress('Comparing page ' + (i + 1) + ' of ' + Math.max(pages, count) + '…')
        const s =
          i >= pages
            ? 'Added page.'
            : i >= count
              ? 'Removed page.'
              : await comparePage(viewer, other, i, signal)
        if ((used += s.length) > 1500000) throw Error('Too many changes. Compare shorter sections.')
        if (s) report.push('Page ' + (i + 1) + '\n' + s)
      }
      const text =
        report.length +
        ' changed page' +
        (report.length === 1 ? '' : 's') +
        ' when compared by page number.\nOpen PDF: ' +
        pages +
        ' pages. Second PDF: ' +
        count +
        ' pages.\nThis checks extracted text and a reduced page preview. Review forms, layers and annotations separately.\n\n' +
        report.join('\n\n')
      return [text, 'text/plain;charset=utf-8', 'PDF-comparison.txt']
    },
    signal
  )
}
export async function runPDF(job) {
  const { tool, viewer, pages, options, progress, signal, maxBytes } = job
  if (tool === 'compare') return differences(job)
  const indices = pageList(options.range, pages)
  const pdfResult = (bytes, name) => [bytes, 'application/pdf', name + '.pdf']
  if (['number', 'bates', 'watermark'].includes(tool)) {
    if (!viewer.get('pageEdit').canEdit()) throw Error('Editing is restricted.')
    const data = await viewer.documents.download(undefined, { mode: 'rewrite' })
    if (data.byteLength > maxBytes || pages > 2500) throw Error('Use a smaller PDF.')
    return pdfResult(await stampPDF(data, tool, options, indices), 'Stamped-copy')
  }
  if (indices.length > (__MOBILE__ ? 60 : 200)) throw Error('Export a smaller page range.')
  if (['docx', 'text', 'speak', 'xlsx', 'access'].includes(tool)) {
    const lines = []
    let count = 0
    for (const i of indices) {
      signal.throwIfAborted()
      const s = await read(viewer, i, signal)
      if ((count += s.length) > 1500000) throw Error('Choose a shorter text range.')
      lines.push(s)
    }
    if (tool === 'access') {
      const data = await viewer.documents.download(undefined, { mode: 'rewrite' })
      if (data.byteLength > maxBytes) throw Error('Use a smaller PDF.')
      const doc = await PDFDocument.load(data, { updateMetadata: false })
      const missing = indices.filter((_, n) => !lines[n].trim()).map((n) => n + 1)
      const report = [
        'Basic accessibility review',
        'Title: ' + (doc.getTitle()?.trim() || 'Missing. Set a title in Document properties.'),
        'Language: ' +
          (doc.catalog.lookup(PDFName.of('Lang'))?.decodeText?.() ||
            'Missing. Set the PDF language in a tag editor.'),
        'Structure tree: ' +
          (doc.catalog.has(PDFName.of('StructTreeRoot'))
            ? 'Present. Check reading order manually.'
            : 'Missing. Add document structure tags.'),
        'Pages without selectable text: ' + (missing.join(', ') || 'None found in the selection.'),
        missing.length ? 'Use Recognize text for scanned pages.' : '',
        'Manually review reading order, image descriptions, table headers, color contrast and form labels. These checks do not establish accessibility compliance.',
      ]
        .filter(Boolean)
        .join('\n')
      return [report, 'text/plain;charset=utf-8', 'PDF-accessibility.txt']
    }
    if (!lines.some((s) => s.trim()))
      throw Error('No selectable text found. Use Recognize text on a scan first.')
    if (tool === 'xlsx')
      return [
        spreadsheet(lines.map((text, n) => ({ text, page: indices[n] + 1 }))),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'PDF-lines.xlsx',
      ]
    if (tool === 'docx' && lines.reduce((n, t) => n + (t.match(/[\r\n]/g) || []).length, 0) > 50000)
      throw Error('Use a shorter range for Word export.')
    if (tool === 'docx')
      return [
        textDocx(lines),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'PDF-text.docx',
      ]
    return [lines.join('\r\n\r\n'), 'text/plain;charset=utf-8', 'PDF-text.txt']
  }
  const output = await PDFDocument.create(),
    images = [],
    entries = {}
  let used = 0
  for (const [k, index] of indices.entries()) {
    signal.throwIfAborted()
    progress('Processing page ' + (k + 1) + ' of ' + indices.length + '…')
    const { width: w, height: h } = viewer.documents.getPage(index).size
    const png = await pageImage(viewer, index, Number(options.density))
    const jpeg = tool === 'compact' || (options.image === 'jpg' && tool === 'images')
    let blob = png
    if (jpeg) {
      const canvas = await raster(png, 2800, options.gray)
      blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', Number(options.quality) / 100)
      )
      canvas.width = canvas.height = 1
      if (!blob) throw Error('Unable to compress page ' + (index + 1) + '.')
    }
    if ((used += blob.size) > maxBytes) throw Error('Use lower resolution or fewer pages.')
    const data = new Uint8Array(await blob.arrayBuffer())
    if (tool === 'pptx') images.push({ index, data, w, h })
    else if (tool === 'images')
      entries['Page-' + String(index + 1).padStart(3, '0') + '.' + options.image] = data
    else if (tool === 'compact') {
      const pic = await output.embedJpg(data),
        page = output.addPage([w, h])
      page.drawImage(pic, { x: 0, y: 0, width: w, height: h })
      await pic.embed()
    } else throw Error('Unknown PDF export.')
  }
  if (tool === 'images') return [zipSync(entries, { level: 0 }), 'application/zip', 'Page-images.zip']
  if (tool === 'pptx') {
    const template = await fetch('slides.pptx', { signal })
    if (!template.ok) throw Error('Slide template unavailable.')
    const deck = pictureDeck(new Uint8Array(await template.arrayBuffer()), images)
    return [
      deck,
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'PDF-slides.pptx',
    ]
  }
  return pdfResult(await output.save(), 'Compact-copy')
}
