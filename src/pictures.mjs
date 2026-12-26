// Word uses 1,440 twips per inch for pages and 914,400 EMUs per inch for drawings.
export const EMU = 635
export const modes = [
  ['inline', 'In line with text', 'Moves with the text, like a letter.'],
  ['square', 'Square', 'Text wraps around the rectangular picture.'],
  ['tight', 'Tight', 'Text follows the picture outline where available.'],
  ['through', 'Through', 'Text can flow through open areas of a wrap outline.'],
  ['squareLeft', 'Text on left', 'Places the picture on the right with text to its left.'],
  ['squareRight', 'Text on right', 'Places the picture on the left with text to its right.'],
  ['topAndBottom', 'Top and bottom', 'Leaves both sides clear of text.'],
  ['behind', 'Behind text', 'Text remains visible over the picture.'],
  ['inFront', 'In front of text', 'The picture can hide text underneath it.'],
]
export function area(page, mode) {
  if (!page) return null
  const m = page.marginsTwips
  const full = mode === 'page'
  const left = full ? 0 : m.left + (page.gutterTwips || 0)
  const top = full ? 0 : Math.abs(m.top)
  const width = page.pageWidthTwips - left - (full ? 0 : m.right)
  const height = page.pageHeightTwips - top - (full ? 0 : Math.abs(m.bottom))
  if (![width, height, left, top].every(Number.isFinite) || width <= 0 || height <= 0) return null
  return {
    widthEmu: width * EMU,
    heightEmu: height * EMU,
    horizontalEmu: left * EMU,
    verticalEmu: top * EMU,
    relativeToH: 'page',
    relativeToV: 'page',
  }
}
export function currentMode(image, page) {
  if (!image) return 'inline'
  if (['behind', 'inFront'].includes(image.wrap)) {
    for (const name of ['page', 'margins']) {
      const box = area(page, name)
      if (box && Object.entries(box).every(([key, v]) => (image[key] ?? image.position?.[key]) === v))
        return name
    }
  }
  return image.wrap
}
// Keep all the source pixels. Word stores crop insets, so the edges are recoverable.
function centerCrop(aspect, box) {
  const ratio = (aspect * box.heightEmu) / box.widthEmu
  const clip = (x) => Math.min(49.999, Math.round(Math.max(0, 1 - x) * 50000) / 1000)
  const x = clip(1 / ratio),
    y = clip(ratio)
  return { left: x, right: x, top: y, bottom: y }
}
export const isPage = (mode) => mode === 'page' || mode === 'margins'
export function placement(page, mode, source, { front = false, cover = false } = {}) {
  if (isPage(mode)) {
    const box = area(page, mode)
    if (!box) throw Error('Choose a page with usable dimensions and margins.')
    return {
      ...box,
      wrap: front ? 'inFront' : 'behind',
      crop: centerCrop(cover ? source.aspect : box.widthEmu / box.heightEmu, box),
    }
  }
  const result = { wrap: mode }
  const box = area(page, 'margins')
  if (!box || mode === 'inline') return result
  const side = ['square', 'squareLeft', 'squareRight', 'tight', 'through'].includes(mode)
  const fit = Math.min(
    1,
    (box.widthEmu * (side ? 0.44 : 1)) / source.widthEmu,
    box.heightEmu / source.heightEmu
  )
  const widthEmu = Math.max(1, Math.round(source.widthEmu * fit))
  const heightEmu = Math.max(1, Math.round(source.heightEmu * fit))
  const room = box.widthEmu - widthEmu
  const horizontalEmu = mode === 'squareLeft' ? room : mode === 'squareRight' ? 0 : Math.round(room / 2)
  return {
    ...result,
    widthEmu,
    heightEmu,
    horizontalEmu,
    verticalEmu: 0,
    relativeToH: 'margin',
    relativeToV: 'paragraph',
  }
}
export function insertCommand(prepared, layout) {
  const { wrap, widthEmu: cx, heightEmu: cy, crop, ...position } = layout
  const cmd = {
    type: 'insertImage',
    data: prepared.bytes,
    mime: prepared.mime,
    widthPoints: prepared.widthPoints,
    heightPoints: prepared.heightPoints,
  }
  if (wrap !== 'inline') {
    cmd.folioPlacement = { wrap }
    if (cx && cy) Object.assign(cmd.folioPlacement, { extentEmu: { cx, cy }, position })
    if (crop)
      cmd.folioPlacement.crop = Object.fromEntries(
        Object.entries(crop).map(([k, v]) => [k, Math.round(v * 1000)])
      )
  }
  return cmd
}
export function sourceSize(item) {
  if (item.bytes)
    return {
      widthEmu: Math.round(item.widthPoints * 12700),
      heightEmu: Math.round(item.heightPoints * 12700),
      aspect: item.widthPoints / item.heightPoints,
    }
  const { widthEmu, heightEmu, intrinsic: i } = item
  return { widthEmu, heightEmu, aspect: i ? i.pixelWidth / i.pixelHeight : widthEmu / heightEmu }
}
export function editPicture(editor, selected, page, mode, options) {
  const live = editor.getSelectedImage()
  if (live?.id !== selected.id) throw Error('Select the picture again to change its layout.')
  const original = currentMode(live, page)
  const size = sourceSize(live)
  let next = placement(page, mode, size, options)
  if (!isPage(mode)) {
    // Preserve manual sizing, cropping and dragging when only the wrap changes.
    if (isPage(original)) {
      const box = area(page, 'margins')
      const width = Math.min(box.widthEmu * 0.44, box.heightEmu * 0.6 * size.aspect)
      const smaller = { widthEmu: Math.round(width), heightEmu: Math.round(width / size.aspect) }
      next = {
        ...smaller,
        ...placement(page, mode, { ...size, ...smaller }),
        crop: { top: 0, bottom: 0, left: 0, right: 0 },
      }
    } else if (mode !== 'squareLeft' && mode !== 'squareRight') next = { wrap: mode }
  }
  const cmd = { type: 'setImageProperties', drawingNodeId: live.id, ...next }
  // The editor only accepts an explicit position on a floating drawing.
  const promote = live.kind === 'inline' && !!next.relativeToH
  if (promote) {
    const r = editor.exec({ type: 'setImageWrapType', drawingNodeId: live.id, target: next.wrap })
    if (!r.ok) return r
    delete cmd.wrap
  }
  const result = editor.exec(cmd)
  if (!result.ok && promote) editor.exec({ type: 'undo' })
  return result
}
