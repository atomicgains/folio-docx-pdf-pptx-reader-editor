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
