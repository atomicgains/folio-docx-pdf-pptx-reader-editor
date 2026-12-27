import { wordPackage } from './reviewCopy.mjs'
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'
import { strToU8, strFromU8, zipSync, unzipSync } from 'fflate'

export function markFor(tool, opts, n, count, index) {
  const { text, start, digits } = opts,
    num = Number(start) + n
  if (!Number.isSafeInteger(num) || num < 0 || num > 999999999999 || !String(start).trim())
    throw Error('Enter a valid starting number.')
  if (tool === 'bates') return text + String(num).padStart(Number(digits), '0') + opts.suffix
  if (tool === 'watermark') return text.trim()
  return text.replace(/\{(page|total|number|count|date)\}/gi, (_, s) =>
    String(
      { page: index + 1, total: count, number: num, count: opts.length, date: opts.date }[
        s.toLowerCase()
      ]
    )
  )
}

// Work in the visible, rotated crop box. The origin on the screen changes
// for a page that was rotated in a scanner or cropped in a previous revision.
export function visibleBox(page) {
  const { x, y, width: w, height: h } = page.getCropBox(),
    angle = ((page.getRotation().angle % 360) + 360) % 360
  if (![0, 90, 180, 270].includes(angle) || !(w > 0 && h > 0 && Number.isFinite(x + y + w + h)))
    throw Error('Unsupported page geometry.')
  const point = (u, v) =>
    ({
      0: [x + u, y + v],
      90: [x + w - v, y + u],
      180: [x + w - u, y + h - v],
      270: [x + v, y + h - u],
    })[angle]
  return { w: angle % 180 ? h : w, h: angle % 180 ? w : h, angle, point }
}
export async function stampPDF(data, tool, opts, indices) {
  const pdf = await PDFDocument.load(data, { updateMetadata: false })
  const font = await pdf.embedFont(
    tool === 'watermark' ? StandardFonts.HelveticaBold : StandardFonts.Helvetica
  )
  const size = Number(opts.size)
  if (!(size >= 6 && size <= 160 && opts.opacity >= 5 && opts.opacity <= 100))
    throw Error('Choose a text size from 6 to 160 and opacity from 5 to 100.')
  if (!/^#[a-f0-9]{6}$/i.test(opts.color)) throw Error('Choose a color.')
  const color = rgb(
    ...opts.color
      .slice(1)
      .match(/../g)
      .map((s) => parseInt(s, 16) / 255)
  )
  for (const [n, index] of indices.entries()) {
    const page = pdf.getPage(index),
      { w, h, angle, point } = visibleBox(page)
    const text = markFor(tool, { ...opts, length: indices.length }, n, pdf.getPageCount(), index)
    if (!text.trim()) throw Error('Enter the text to place on the page.')
    let width
    try {
      width = font.widthOfTextAtSize(text, size)
    } catch {
      throw Error('Use standard Western characters for PDF labels.')
    }
    const tilt = tool === 'watermark' ? Number(opts.tilt) : 0
    const rad = (tilt * Math.PI) / 180,
      c = Math.cos(rad),
      s = Math.sin(rad)
    const pad = 18
    const [row, col] = opts.position.split('-')
    if (
      width * Math.abs(c) + size * Math.abs(s) > w - 2 * pad ||
      size * Math.abs(c) + width * Math.abs(s) > h - 2 * pad
    )
      throw Error(
        'The label is too large for page ' + (index + 1) + '. Use shorter text or a smaller font.'
      )
    const u =
      tool === 'watermark' || col === 'center'
        ? w / 2
        : col === 'left'
          ? pad + width / 2
          : w - pad - width / 2
    const v = tool === 'watermark' ? h / 2 : row === 'top' ? h - pad - size / 2 : pad + size / 2
    const [x, y] = point(u - (width * c) / 2 + size * 0.34 * s, v - (width * s) / 2 - size * 0.34 * c)
    page.drawText(text, {
      x,
      y,
      font,
      color,
      size,
      opacity: opts.opacity / 100,
      rotate: degrees(angle + tilt),
    })
  }
  return pdf.save({ updateFieldAppearances: false })
}

const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const rels = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships'
const xml = (text) => strToU8(header + text)
function escapeText(s) {
  return s
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
// Generate fresh OPC parts. Never copy active PDF content, scripts or links into Office.
export function textDocx(pages) {
  const body = pages
    .map((text) =>
      text
        .split(/\r\n?|\n/)
        .map((line) => '<w:p><w:r><w:t xml:space="preserve">' + escapeText(line) + '</w:t></w:r></w:p>')
        .join('')
    )
    .join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
  return wordPackage(body)
}
export function pictureDeck(template, images) {
  // Use only the packaged empty deck, with its existing theme and layout.
  const z = unzipSync(template)
  const read = (name) => strFromU8(z[name])
  const slide = read('ppt/slides/slide1.xml')
  if (!slide.includes('</p:spTree>') || !read('ppt/presentation.xml').includes('<p:sldIdLst>'))
    throw Error('Unexpected slide template.')
  const w = Math.round(images[0].w * 12700),
    h = Math.round(images[0].h * 12700)
  const scale = Math.min(1, 45720000 / Math.max(w, h))
  const W = Math.round(w * scale),
    H = Math.round(h * scale)
  if (Math.min(W, H) < 914400) throw Error('Unsupported slide aspect ratio.')
  let ids = '',
    links = '',
    types = ''
  for (const [i, image] of images.entries()) {
    const n = i + 1,
      ratio = Math.min(W / image.w, H / image.h),
      cx = Math.round(image.w * ratio),
      cy = Math.round(image.h * ratio)
    const x = Math.round((W - cx) / 2),
      y = Math.round((H - cy) / 2)
    ids += '<p:sldId id="' + (256 + i) + '" r:id="page' + n + '"/>'
    links +=
      '<Relationship Id="page' + n + '" Type="' + rels + '/slide" Target="slides/slide' + n + '.xml"/>'
    types +=
      '<Override PartName="/ppt/slides/slide' +
      n +
      '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'
    const pic =
      '<p:pic><p:nvPicPr><p:cNvPr id="2" name="PDF page ' +
      (image.index + 1) +
      '"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="' +
      x +
      '" y="' +
      y +
      '"/><a:ext cx="' +
      cx +
      '" cy="' +
      cy +
      '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>'
    z['ppt/media/page' + n + '.png'] = image.data
    z['ppt/slides/slide' + n + '.xml'] = strToU8(
      slide
        .replace('name="Slide 1"', 'name="Page ' + (image.index + 1) + '"')
        .replace('</p:spTree>', pic + '</p:spTree>')
    )
    z['ppt/slides/_rels/slide' + n + '.xml.rels'] = xml(
      '<Relationships xmlns="' +
        pkg +
        '"><Relationship Id="rId1" Type="' +
        rels +
        '/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="' +
        rels +
        '/image" Target="../media/page' +
        n +
        '.png"/></Relationships>'
    )
  }
  const pres = 'ppt/presentation.xml',
    rel = 'ppt/_rels/presentation.xml.rels',
    ct = '[Content_Types].xml'
  z[pres] = strToU8(
    read(pres)
      .replace(/<p:sldIdLst>.*?<\/p:sldIdLst>/s, '<p:sldIdLst>' + ids + '</p:sldIdLst>')
      .replace(/<p:sldSz [^>]*\/>/, '<p:sldSz cx="' + W + '" cy="' + H + '"/>')
  )
  z[rel] = strToU8(
    read(rel)
      .replace(/<Relationship [^>]*Target="slides\/slide1\.xml"[^>]*\/>/, '')
      .replace('</Relationships>', links + '</Relationships>')
  )
  const defs = read(ct).includes('Extension="png"')
    ? ''
    : '<Default Extension="png" ContentType="image/png"/>'
  z[ct] = strToU8(
    read(ct)
      .replace(
        /<Override PartName="\/ppt\/(?:slides\/slide1|notesSlides\/notesSlide1)\.xml"[^>]*\/>/g,
        ''
      )
      .replace('</Types>', defs + types + '</Types>')
  )
  for (const name of Object.keys(z)) if (name.startsWith('ppt/notesSlides/')) delete z[name]
  return zipSync(z, { level: 0 })
}

// Fit the rotated bounding rectangle inside the requested fraction of the
// visible area. Flatten the chosen image to clean pixels before embedding it.
export async function logoPDF(data, opts, indices, png) {
  const pdf = await PDFDocument.load(data, { updateMetadata: false }),
    image = await pdf.embedPng(png)
  const tilt = Number(opts.tilt),
    alpha = Number(opts.opacity) / 100,
    fraction = Number(opts.scale) / 100
  if (!(Math.abs(tilt) <= 90 && alpha >= 0.05 && alpha <= 1 && fraction >= 0.05 && fraction <= 1))
    throw Error('Check image size, angle and opacity.')
  const rad = (tilt * Math.PI) / 180,
    c = Math.cos(rad),
    s = Math.sin(rad)
  const rw = image.width * Math.abs(c) + image.height * Math.abs(s),
    rh = image.width * Math.abs(s) + image.height * Math.abs(c)
  for (const i of indices) {
    const page = pdf.getPage(i),
      { w, h, angle, point } = visibleBox(page)
    const pad = 18,
      k = fraction * Math.min((w - 2 * pad) / rw, (h - 2 * pad) / rh)
    if (!(k > 0 && Number.isFinite(k))) throw Error('Page ' + (i + 1) + ' is too small.')
    const width = image.width * k,
      height = image.height * k
    const [row, col] = opts.logoPosition.split('-')
    const u = col === 'left' ? pad + (rw * k) / 2 : col === 'right' ? w - pad - (rw * k) / 2 : w / 2
    const v = row === 'top' ? h - pad - (rh * k) / 2 : row === 'bottom' ? pad + (rh * k) / 2 : h / 2
    const [x, y] = point(u - (width * c - height * s) / 2, v - (width * s + height * c) / 2)
    page.drawImage(image, { x, y, width, height, rotate: degrees(tilt + angle), opacity: alpha })
  }
  return pdf.save({ updateFieldAppearances: false })
}
