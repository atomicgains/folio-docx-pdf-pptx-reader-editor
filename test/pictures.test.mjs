import { test } from 'node:test'
import assert from 'node:assert/strict'
import { area, placement, currentMode, modes, insertCommand, sourceSize } from '../src/pictures.mjs'
const letter = {
  pageWidthTwips: 12240,
  pageHeightTwips: 15840,
  marginsTwips: { top: 1440, bottom: 1440, left: 1440, right: 1440 },
}
const photo = { widthPoints: 960, heightPoints: 540, bytes: new Uint8Array([1]), mime: 'image/png' }
const size = sourceSize(photo)
test('Full page uses absolute page coordinates and does not change the margins', () => {
  const full = placement(letter, 'page', size)
  assert.deepEqual(full, {
    widthEmu: 7772400,
    heightEmu: 10058400,
    relativeToH: 'page',
    relativeToV: 'page',
    horizontalEmu: 0,
    verticalEmu: 0,
    wrap: 'behind',
    crop: { top: 0, bottom: 0, left: 0, right: 0 },
  })
  const { widthEmu, heightEmu, wrap, ...position } = full
  assert.equal(currentMode({ widthEmu, heightEmu, wrap, position }, letter), 'page')
  assert.equal(area(letter, 'margins').widthEmu, 5943600)
})
test('Asymmetric landscape margins include the gutter and fixed header offsets', () => {
  const page = {
    pageWidthTwips: 16838,
    pageHeightTwips: 11906,
    marginsTwips: { top: -720, left: 1080, right: 1440, bottom: 900 },
    gutterTwips: 120,
  }
  const r = area(page, 'margins')
  assert.deepEqual(
    [r.horizontalEmu, r.verticalEmu, r.widthEmu, r.heightEmu],
    [1200, 720, 14198, 10286].map((x) => x * 635)
  )
  assert.equal(area(null, 'page'), null)
  assert.equal(area({ ...page, pageHeightTwips: 1000 }, 'margins'), null)
})
test('Center crop keeps the original bytes and uses Word thousandths of a percent', () => {
  const crop = placement(letter, 'page', size, { front: true, cover: true })
  assert.equal(crop.crop.left, crop.crop.right)
  assert.ok(crop.crop.left > 28 && crop.crop.left < 29)
  const cmd = insertCommand(photo, crop)
  assert.equal(cmd.data, photo.bytes)
  assert.equal(cmd.folioPlacement.wrap, 'inFront')
  assert.equal(cmd.folioPlacement.crop.left, Math.round(crop.crop.left * 1000))
  const tall = placement(letter, 'margins', { aspect: 0.4 }, { cover: true })
  assert.ok(tall.crop.top > 0 && tall.crop.top === tall.crop.bottom && tall.crop.left === 0)
})
test('Nine wrap choices, including inline flow and room on the requested side', () => {
  assert.equal(new Set(modes.map(([key]) => key)).size, 9)
  assert.equal(insertCommand(photo, placement(letter, 'inline', size)).folioPlacement, undefined)
  const left = placement(letter, 'squareLeft', size),
    right = placement(letter, 'squareRight', size)
  assert.equal(left.widthEmu + left.horizontalEmu, area(letter, 'margins').widthEmu)
  assert.equal(right.horizontalEmu, 0)
  assert.ok(right.widthEmu < area(letter, 'margins').widthEmu / 2)
})
