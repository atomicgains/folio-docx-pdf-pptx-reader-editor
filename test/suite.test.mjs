import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument, degrees } from 'pdf-lib'
import { unzipSync, strFromU8 } from 'fflate'
import { readFileSync } from 'node:fs'
import { align, wordDiff, reference, transform } from '../src/revision.mjs'
import { stampPDF, visibleBox, markFor, pictureDeck, textDocx } from '../src/pdfOutput.mjs'
import { epub, markdownPaste, spreadsheet } from '../src/publishing.mjs'

test('differences reproduce both texts, including repeated and non-Latin words', () => {
  for (const [a, b] of [
    ['', 'x'],
    ['The red bicycle', 'The blue bicycle'],
    ['abc xy 🔎', 'abc é 測試'],
    ['x '.repeat(600), 'y '.repeat(780)],
    ['first line\nsecond', 'second'],
  ]) {
    const parts = wordDiff(a, b)
    assert.equal(
      parts
        .filter(([type]) => type !== 'ins')
        .map((p) => p[1])
        .join(''),
      a
    )
    assert.equal(
      parts
        .filter(([type]) => type !== 'del')
        .map((p) => p[1])
        .join(''),
      b
    )
  }
  const a = Array.from({ length: 9000 }, (_, i) => String(i))
  const b = [...a]
  b[3] = 'new'
  b[8000] = 'other'
  assert.deepEqual(
    align(a, b).map((c) => c.i),
    [3, 8000]
  )
})
test('case and citation preview use the requested style and preserve accents', () => {
  assert.equal(transform('å fine day', 'Title case'), 'Å Fine Day')
  assert.equal(transform('3\n20\n2', 'Sort A to Z'), '2\n3\n20')
  assert.equal(transform('3\n20\n2', 'Sort Z to A'), '20\n3\n2')
  const item = { author: 'Maria Torres', title: 'Birds', year: '2026', where: 'Studio', url: '' }
  assert.equal(reference(item, 'APA').entry, 'Torres, M. (2026). Birds. Studio.')
  assert.equal(reference(item, 'Chicago').cite, '(Torres 2026)')
  assert.equal(reference(item, 'MLA').cite, '(Torres)')
})
test('EPUB and Markdown export treat pasted markup as text', () => {
  const adversarial = '<a href="https://invalid">A & B</a>'
  const raw = markdownPaste('# Notes\n**Bold** ' + adversarial)
  assert.ok(!raw.includes('<a ') && raw.includes('<strong>Bold</strong>') && raw.includes('&amp;'))
  const book = unzipSync(epub([{ level: 1, text: adversarial }], 'Title', '123', '2026-10-01T01:01:00Z'))
  assert.equal(strFromU8(book.mimetype), 'application/epub+zip')
  assert.ok(!strFromU8(book['book.xhtml']).includes('<a '))
  assert.match(strFromU8(book['nav.xhtml']), /book.xhtml#p0/)
})
test('office conversion escapes text and Excel never interprets a PDF line as a formula', () => {
  const text = '=2+3\n<x>&"'
  const sheet = strFromU8(unzipSync(spreadsheet([{ page: 3, text }]))['xl/worksheets/sheet1.xml'])
  assert.ok(
    sheet.includes('=2+3') &&
      !sheet.includes('<f>') &&
      sheet.includes('&lt;x&gt;&amp;') &&
      sheet.includes('inlineStr')
  )
  const doc = strFromU8(unzipSync(textDocx([text, 'Next page']))['word/document.xml'])
  assert.ok(doc.includes('&lt;x&gt;&amp;') && doc.includes('w:type="page"'))
  const deck = unzipSync(
    pictureDeck(
      readFileSync('build/assets/slides.pptx'),
      [0, 1].map((index) => ({ w: 612, h: 792, index, data: new Uint8Array([0, 1]) }))
    )
  )
  assert.match(strFromU8(deck['ppt/slides/slide2.xml']), /PDF page 2/)
  assert.match(strFromU8(deck['ppt/_rels/presentation.xml.rels']), /Target="slides\/slide2.xml"/)
  assert.ok(!deck['ppt/notesSlides/notesSlide1.xml'])
})
test('page labels respect crop origin, all quarter turns and numbering modes', async () => {
  const original = await PDFDocument.create()
  const opts = {
    size: 11,
    start: '38',
    digits: 4,
    color: '#123456',
    opacity: 80,
    text: 'AG-',
    suffix: 'X',
    position: 'bottom-right',
  }
  for (const [a, zero] of [
    [0, [12, 24]],
    [90, [412, 24]],
    [180, [412, 624]],
    [270, [12, 624]],
  ]) {
    const p = original.addPage([600, 840])
    p.setCropBox(12, 24, 400, 600)
    p.setRotation(degrees(a))
    const box = visibleBox(p)
    assert.deepEqual(box.point(0, 0), zero)
    assert.equal(box.w, a % 180 ? 600 : 400)
  }
  assert.equal(markFor('bates', opts, 1, 4, 3), 'AG-0039X')
  assert.equal(
    markFor('number', { ...opts, text: '{page} of {total}, #{number}' }, 0, 4, 2),
    '3 of 4, #38'
  )
  const bytes = await original.save()
  const copy = await PDFDocument.load(await stampPDF(bytes, 'bates', opts, [1, 2, 3]))
  assert.equal(copy.getPageCount(), 4)
  assert.equal(copy.getPage(0).node.Contents(), undefined)
  assert.ok(copy.getPage(2).node.Contents())
  await assert.rejects(
    stampPDF(bytes, 'watermark', { ...opts, text: 'abc'.repeat(100), tilt: 30 }, [0]),
    /too large/
  )
})

import { reviewCopy, saveSources, importSources } from '../src/reviewCopy.mjs'
import { timings, rehearsalText } from '../src/rehearsal.mjs'
import { printCheck, setReadingInfo } from '../src/printCheck.mjs'
import { logoPDF } from '../src/pdfOutput.mjs'
import { PDFName } from 'pdf-lib'

test('review copy marks both sides, retains paragraphs and escapes arbitrary reviewer and draft text', () => {
  const old = ['a < b', 'red pen', 'discard', 'end'],
    next = ['a < b', 'blue pen', 'end', 'extra']
  const file = unzipSync(reviewCopy({ old, changes: align(old, next) }, 'A & "team"'))
  assert.equal(Object.keys(file).length, 3)
  const xml = strFromU8(file['word/document.xml'])
  assert.match(xml, /w:author="A &amp; &quot;team&quot;"/)
  assert.match(xml, /a &lt; b/)
  assert.match(xml, /<w:delText xml:space="preserve">red</)
  assert.match(xml, /<w:t xml:space="preserve">blue</)
  assert.match(xml, /<w:pPr><w:rPr><w:del /)
  assert.match(xml, /<w:pPr><w:rPr><w:ins /)
  const ids = [...xml.matchAll(/w:id="(\d+)"/g)].map((m) => m[1])
  assert.equal(new Set(ids).size, ids.length)
})
test('citation files merge without duplicates, ignore foreign fields and fail atomically', () => {
  const f = { author: 'Author', title: 'Plan', year: '2026', where: '', url: '' }
  assert.deepEqual(importSources(saveSources([f, { ...f, extra: 123 }]), []), [f])
  assert.deepEqual(importSources(saveSources([f]), [f]), [f])
  const current = [f]
  for (const bad of ['{}', saveSources([f, { ...f, title: 22 }]), saveSources(Array(201).fill(f))])
    assert.throws(() => importSources(bad, current))
  assert.deepEqual(current, [f])
})
test('rehearsal timing counts revisits, skips, pause and reset', () => {
  const t = timings([3, 0, 4], 0, 100)
  t.move(1, 1600)
  t.pause(true, 1800)
  t.move(0, 3800)
  t.pause(false, 4800)
  const a = t.read(5200)
  assert.equal(a.total, 2100)
  assert.equal(a.current, 1900)
  assert.equal(a.rows[0].visits, 2)
  assert.match(rehearsalText(a), /5\t0.0\t0/)
  t.reset(5600)
  assert.equal(t.read(9800).total, 0)
})
test('print report, language, title and logo on rotated pages make independent copies', async () => {
  const d = await PDFDocument.create()
  d.addPage([612, 792]).drawText('One')
  d.addPage([700, 900]).setRotation(degrees(90))
  setReadingInfo(d, { docTitle: 'My file', language: 'en-us' })
  assert.throws(() => setReadingInfo(d, { docTitle: '', language: 'English!' }))
  const bytes = await d.save()
  const png = readFileSync('docs/ai-check.png')
  const marked = await logoPDF(
    bytes,
    { opacity: 35, tilt: 25, scale: 35, logoPosition: 'bottom-right' },
    [1],
    png
  )
  const doc = await PDFDocument.load(marked)
  assert.equal(doc.getTitle(), 'My file')
  assert.equal(doc.catalog.lookup(PDFName.of('Lang')).decodeText(), 'en-US')
  assert.equal(doc.getPage(0).node.Resources().lookup(PDFName.of('XObject')).keys().length, 0)
  assert.equal(doc.getPage(1).node.Resources().lookup(PDFName.of('XObject')).keys().length, 1)
  assert.match(printCheck(doc, [0, 1]), /Mixed page sizes/)
  assert.match(printCheck(doc, [0]), /Helvetica/)
  assert.match(printCheck(doc, [1]), /DeviceRGB/)
  assert.equal(d.getPage(1).node.Contents(), undefined)
})

test('delimited Excel export keeps empty fields and treats formulas as text', () => {
  const xml = strFromU8(
    unzipSync(spreadsheet([{ page: 2, text: 'A||=2+2|D' }], 'pipe'))['xl/worksheets/sheet1.xml']
  )
  assert.match(xml, /autoFilter ref="A1:F2"/)
  assert.match(xml, /<c r="E2".*>=2\+2</)
  assert.ok(!xml.includes('<f>'))
  assert.throws(() => spreadsheet([{ page: 3, text: 'x,'.repeat(25) }], 'comma'), /columns/)
})
