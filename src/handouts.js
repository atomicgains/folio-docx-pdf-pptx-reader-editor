import { PDFDocument, rgb } from 'pdf-lib'
import { zipSync } from 'fflate'
import { exportSlidePng, notesText } from '@pptx-editor.dev/core/editor'
import { pageList } from './pageRanges.mjs'

export function deckRange(snap, range, includeHidden) {
  if (!snap.slides.length || snap.pendingSlides) throw Error('Wait for the deck to finish loading.')
  const list = pageList(range, snap.slides.length).filter((i) => includeHidden || !snap.slides[i].hidden)
  if (!list.length) throw Error('No visible slides in that range.')
  return list
}
// Draw notes with the platform text renderer so international names and
// symbols do not go through the PDF standard font's Latin-only encoding.
function noteImage(text, w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(w * 2)
  canvas.height = Math.floor(h * 2)
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = '#1c2941'
  c.font = '21px sans-serif'
  let y = 24
  function write(line) {
    if (y + 6 > canvas.height)
      throw Error(
        'These notes are too long to fit. Use fewer slides per page or export the notes as text.'
      )
    c.fillText(line, 0, y)
    y += 29
  }
  if (text.length > 9000) throw Error('Export long notes as text.')
  for (const paragraph of text.split(/\r\n?|\n/)) {
    let line = ''
    for (const token of paragraph.split(/(\s+)/)) {
      if (c.measureText(line + token).width > canvas.width && line) {
        write(line)
        line = ''
      }
      if (c.measureText(token).width > canvas.width) {
        for (const char of token) {
          if (c.measureText(line + char).width > canvas.width) {
            write(line)
            line = ''
          }
          line += char
        }
      } else line += token
    }
    write(line)
  }
  return canvas.toDataURL('image/png')
}

export async function handout(editor, options, progress, signal) {
  const snap = editor.snapshot(),
    list = deckRange(snap, options.range, options.hidden)
  const { layout, format, landscape, paper } = options
  const max = __MOBILE__ ? 24 : 96,
    cap = max * 1024 * 1024
  const notes = (i) => notesText(editor.session.store.package, i) || ''
  if (format === 'notes') {
    const text = list.map((i) => 'Slide ' + (i + 1) + '\r\n' + notes(i)).join('\r\n\r\n')
    if (text.length > 2000000) throw Error('Use a shorter range.')
    return new File([text], 'Speaker-notes.txt', { type: 'text/plain' })
  }
  if (list.length > (__MOBILE__ ? 80 : 240)) throw Error('Export a shorter range of slides.')
  const pdf = await PDFDocument.create(),
    entries = {}
  let [w, h] = paper === 'A4' ? [595.28, 841.89] : [612, 792]
  if (landscape) [w, h] = [h, w]
  const take = Number.parseInt(layout, 10),
    withNotes = layout.endsWith('notes'),
    ruled = layout.endsWith('lines')
  const cols = withNotes || ruled ? 1 : take === 9 ? 3 : take >= 4 ? 2 : take === 2 && landscape ? 2 : 1
  const rows = Math.ceil(take / cols),
    cw = (w - 48) / cols,
    ch = (h - 52) / rows
  let used = 0,
    page
  for (const [k, i] of list.entries()) {
    signal.throwIfAborted()
    progress('Rendering slide ' + (k + 1) + ' of ' + list.length + '…')
    const width = Math.min(
      format === 'zip' ? 1920 : Math.ceil(cw * 2.4),
      Math.round((2000 * snap.slideWidth) / snap.slideHeight)
    )
    if (!(width >= 32)) throw Error('Unsupported slide size.')
    const png = await exportSlidePng(editor.session, i, { width })
    if (snap.revision !== editor.snapshot().revision) throw Error('The deck changed. Export again.')
    if ((used += png.size) > cap) throw Error('Use fewer slides in each export.')
    const data = new Uint8Array(await png.arrayBuffer())
    if (format === 'zip') {
      entries['Slide-' + String(i + 1).padStart(3, '0') + '.png'] = data
      continue
    }
    const slot = k % take
    if (!slot) page = pdf.addPage([w, h])
    const x = 30 + (slot % cols) * cw,
      top = h - 29 - Math.floor(slot / cols) * ch
    const areaWidth = withNotes || ruled ? cw * 0.51 : cw - 12,
      areaHeight = ch - 25
    const pic = await pdf.embedPng(data)
    const size = pic.scaleToFit(areaWidth, areaHeight)
    page.drawImage(pic, {
      ...size,
      x: x + (areaWidth - size.width) / 2,
      y: top - (areaHeight + size.height) / 2,
    })
    page.drawText('Slide ' + (i + 1), { x, y: top - ch + 12, size: 9, color: rgb(0.25, 0.31, 0.42) })
    const right = x + areaWidth + 12,
      rw = cw - areaWidth - 24
    if (ruled) {
      for (let y = top - 18; y > top - areaHeight; y -= 18)
        page.drawLine({
          start: { x: right, y },
          end: { x: right + rw, y },
          thickness: 0.5,
          color: rgb(0.76, 0.79, 0.84),
        })
    } else if (withNotes && notes(i).trim()) {
      const image = await pdf.embedPng(noteImage(notes(i), rw, areaHeight))
      page.drawImage(image, { x: right, y: top - areaHeight, width: rw, height: areaHeight })
      await image.embed()
    }
    await pic.embed()
  }
  signal.throwIfAborted()
  const archive = format === 'zip',
    bytes = archive ? zipSync(entries, { level: 0 }) : await pdf.save()
  if (bytes.length > cap) throw Error('Export a shorter range of slides.')
  return new File([bytes], archive ? 'Slide-images.zip' : 'Handouts.pdf', {
    type: archive ? 'application/zip' : 'application/pdf',
  })
}
