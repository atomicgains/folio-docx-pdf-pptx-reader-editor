import React, { useEffect, useRef, useState } from 'react'
import { prepareImageBytes, toolbarCommandState } from '@docx-editor.dev/react'
import { Check, ImagePlus, PanelsTopLeft, X } from 'lucide-react'
import {
  area,
  currentMode,
  editPicture,
  insertCommand,
  isPage,
  modes,
  placement,
  sourceSize,
} from './pictures.mjs'
import './pictures.css'

// Keep the native Insert menu, keyboard navigation and overflow toolbar. Both
// invoke the same file input. Only consume that specific picture picker.
export function usePictures(ed, toast) {
  const [request, setRequest] = useState(null)
  const [active, setActive] = useState(false)
  const root = useRef(null)
  const pending = useRef(null)
  useEffect(() => {
    if (!ed) return
    const refresh = () => setActive(!!ed.getSelectedImage()?.canChangeWrap)
    refresh()
    const unsubscribe = ed.on('selectionChange', refresh)
    const changed = ed.on('change', refresh)
    return () => {
      unsubscribe()
      changed()
      pending.current = null
    }
  }, [ed])
  function open() {
    if (!ed) return
    const selected = ed.getSelectedImage()
    if (selected?.canChangeWrap) {
      const el = [...root.current.querySelectorAll('.docx-drawing[data-drawing-node-id]')].find(
        (n) => n.dataset.drawingNodeId === selected.id
      )
      const src = el?.querySelector('img')?.src
      setRequest({ selected, src: src?.startsWith('blob:') ? src : null })
    } else {
      const input = root.current.querySelector('input.docx-image-insert__input')
      if (!input || !toolbarCommandState(ed, 'image.insert').enabled)
        return toast('Click in an editable paragraph to insert a picture.')
      input.click()
    }
  }
  async function capture(e) {
    const input = e.target
    if (!input.matches('input.docx-image-insert__input')) return
    e.stopPropagation()
    const file = input.files?.[0]
    input.value = ''
    if (!file || !ed) return
    const token = Symbol()
    pending.current = token
    const handle = ed.getDocumentHandle()
    const sel = ed.getSelectionRange()
    try {
      if (file.size > 64 * 1024 * 1024) throw Error('Choose a picture smaller than 64 MB.')
      const prepared = await prepareImageBytes(new Uint8Array(await file.arrayBuffer()))
      if (pending.current !== token) return
      if (!prepared.ok)
        throw Error(
          prepared.reasonKey.endsWith('oversize')
            ? 'This picture is too large. Try a smaller copy.'
            : 'Choose a valid PNG, JPEG, GIF or TIFF picture.'
        )
      const now = ed.getDocumentHandle()
      if (
        now.loadId !== handle.loadId ||
        now.revision !== handle.revision ||
        JSON.stringify(ed.getSelectionRange()) !== JSON.stringify(sel)
      )
        throw Error('The insertion point changed. Choose the picture again.')
      setRequest({ prepared, fileName: file.name })
    } catch (err) {
      if (pending.current === token) toast(err.message || 'The picture could not be opened.')
    }
  }
  const label = active ? 'Picture layout' : 'Insert picture'
  const button = (
    <button
      type="button"
      disabled={!ed}
      className={'pictureTool' + (active ? ' selected' : '')}
      title={label}
      aria-label={label}
      aria-haspopup="dialog"
      onMouseDown={(e) => e.preventDefault()}
      onClick={open}
    >
      {active ? <PanelsTopLeft size={18} /> : <ImagePlus size={18} />}
      <span>{active ? 'Picture layout' : 'Picture'}</span>
    </button>
  )
  function close() {
    setRequest(null)
    ed.focus()
    setActive(!!ed.getSelectedImage()?.canChangeWrap)
  }
  return {
    root,
    capture,
    button,
    active,
    dialog: request && <PictureDialog ed={ed} request={request} close={close} />,
  }
}

// The dots and lines describe text flow even without colour. Use the same
// visual vocabulary for page fills, left/right wrapping and z-order.
function Diagram({ mode }) {
  if (isPage(mode))
    return (
      <svg aria-hidden="true" width="33" height="40" viewBox="0 0 32 40">
        <rect x="2" y="1" width="28" height="38" rx="3" fill="#fff" stroke="#8295b2" />
        <svg
          x={mode === 'page' ? 2.5 : 7}
          y={mode === 'page' ? 1.5 : 6}
          width={mode === 'page' ? 27 : 18}
          height={mode === 'page' ? 37 : 28}
          viewBox="0 0 26 34"
          preserveAspectRatio="none"
        >
          <rect width="26" height="34" rx="2" fill="#cee3ff" />
          <circle cx="18" cy="9" r="3" fill="#4889ea" />
          <path d="M0 24 10 11 18 24 22 18 26 25V34H0Z" fill="#215fce" />
        </svg>
      </svg>
    )
  const behind = mode === 'behind',
    front = mode === 'inFront',
    tight = mode === 'tight' || mode === 'through'
  const x = mode === 'squareLeft' ? 36 : mode === 'squareRight' ? 3 : 19
  const picture = (
    <g transform={'translate(' + x + ' 8)'}>
      <rect width="17" height="16" rx={tight ? 8 : 2} fill="#3476dc" />
      <circle cx="12" cy="4" r="1.7" fill="#fff" />
      <path d="M2 13 7 6 11 11 13 9 16 13Z" fill="#dbeafe" />
    </g>
  )
  return (
    <svg aria-hidden="true" width="53" height="31" viewBox="0 0 56 32">
      {behind && picture}
      <g stroke={behind ? '#253855' : '#8697ad'} strokeWidth="2" strokeLinecap="round">
        {[3, 9.5, 16, 22.5, 29].map((y, i) => {
          const outer = i === 0 || i === 4
          const gap = tight && i !== 2 ? 2 : 0
          let d = 'M3 ' + y + 'H53'
          if (!outer && !behind && !front) {
            if (mode === 'topAndBottom' || (mode === 'inline' && i !== 2)) return null
            d =
              (x > 3 ? 'M3 ' + y + 'H' + (x - 4 + gap) : '') +
              (x < 36 ? 'M' + (x + 21 - gap) + ' ' + y + 'H53' : '')
          }
          return <path d={d} key={i} />
        })}
      </g>
      {!behind && picture}
      {mode === 'through' && <path d="M15 16H40" stroke="#a6bbda" strokeWidth="2" />}
    </svg>
  )
}
function PictureDialog({ ed, request, close }) {
  const dialog = useRef(null)
  const { selected, prepared, fileName } = request
  const [page] = useState(() => ed.getPageSetup())
  const [mode, setMode] = useState(() => currentMode(selected, page))
  const [front, setFront] = useState(selected?.wrap === 'inFront')
  const [cover, setCover] = useState(() => Object.values(selected?.crop || {}).some((v) => v > 0))
  const [src, setSrc] = useState(request.src)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fill = isPage(mode)
  const box = area(page, mode)
  const allowed =
    !!page &&
    (!selected ||
      (selected.canResize &&
        selected.canCrop &&
        !selected.locks.changeAspect &&
        !(selected.rotationDegrees % 180))) &&
    ed.getActiveScope()?.kind === 'body' &&
    !ed.getSelectedTable()
  useEffect(() => {
    const pin = ed.retainSelection()
    const el = dialog.current
    el.showModal()
    const url = prepared && URL.createObjectURL(new Blob([prepared.bytes], { type: prepared.mime }))
    if (url) setSrc(url)
    return () => {
      if (pin) ed.releaseSelection(pin)
      el.close()
      if (url) URL.revokeObjectURL(url)
    }
  }, [ed, prepared])
  async function apply() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const opts = { front, cover }
      const result = selected
        ? editPicture(ed, selected, page, mode, opts)
        : await ed.executeImageCommand(
            insertCommand(prepared, placement(page, mode, sourceSize(prepared), opts))
          )
      if (!result.ok)
        throw Error('This layout is unavailable here. Try an unlocked picture in a body paragraph.')
      close()
    } catch (e) {
      setError(e.message || 'Unable to apply this layout.')
      setBusy(false)
    }
  }
  const message = fill
    ? (front ? 'Covers text on this page.' : 'Text stays on top of the picture.') +
      ' ' +
      (cover ? 'Edges may be cropped.' : 'The picture stretches to fit.')
    : modes.find(([key]) => key === mode)?.[2]
  const tile = ([key, title, description]) => (
    <button
      type="button"
      className="picTile"
      key={key}
      disabled={busy || (isPage(key) && (!allowed || !area(page, key)))}
      aria-pressed={key === mode}
      title={description}
      onClick={() => {
        setMode(key)
        setError('')
      }}
    >
      <Diagram mode={key} />
      <span>{title}</span>
      {mode === key && <Check className="picTick" size={14} strokeWidth={3} />}
    </button>
  )
  const pageFrame =
    page && fill
      ? {
          aspectRatio: page.pageWidthTwips + '/' + page.pageHeightTwips,
          '--picWidth': (245 * page.pageWidthTwips) / page.pageHeightTwips + 'px',
          '--picSmall': (70 * page.pageWidthTwips) / page.pageHeightTwips + 'px',
        }
      : null
  const margins =
    mode === 'margins' && box
      ? {
          width: (100 * box.widthEmu) / (635 * page.pageWidthTwips) + '%',
          height: (100 * box.heightEmu) / (635 * page.pageHeightTwips) + '%',
          top: (100 * box.verticalEmu) / (635 * page.pageHeightTwips) + '%',
          left: (100 * box.horizontalEmu) / (635 * page.pageWidthTwips) + '%',
        }
      : {}
  return (
    <dialog
      className="pictureDialog"
      ref={dialog}
      aria-labelledby="picHeading"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <header>
        <h2 id="picHeading">{selected ? 'Picture layout' : 'Insert picture'}</h2>
        <button className="tool" disabled={busy} onClick={close} aria-label="Close picture layout">
          <X size={19} />
        </button>
      </header>
      <div className="picContent">
        <div className="picSide">
          <div className="picMat">
            <div className={fill ? 'picPaper' : 'picNatural'} style={pageFrame}>
              {src ? (
                <img
                  alt="Picture preview"
                  src={src}
                  style={{ ...margins, objectFit: fill ? (cover ? 'cover' : 'fill') : 'contain' }}
                />
              ) : (
                <Diagram mode={mode} />
              )}
            </div>
          </div>
          <div className="picInfo">
            <b>{fileName || selected?.title || selected?.name || 'Selected picture'}</b>
            <p aria-live="polite">{message}</p>
            {fill && box && (
              <small>
                {+(box.widthEmu / 914400).toFixed(2)} × {+(box.heightEmu / 914400).toFixed(2)} in
              </small>
            )}
          </div>
        </div>
        <div className="picSettings">
          <h3>Fill the page</h3>
          <div className="picGrid picWide">
            {[
              ['page', 'Full page', 'Stretch from edge to edge, including the margins.'],
              ['margins', 'Inside margins', 'Fill the area between the page margins.'],
            ].map(tile)}
          </div>
          {fill && (
            <div className="picOptions">
              <select
                aria-label="Picture fit"
                value={cover ? 'cover' : 'stretch'}
                onChange={(e) => setCover(e.target.value === 'cover')}
              >
                <option value="stretch">Stretch to fit</option>
                <option value="cover">Crop to fill</option>
              </select>
              <select
                aria-label="Picture layer"
                value={front ? 'front' : 'back'}
                onChange={(e) => setFront(e.target.value === 'front')}
              >
                <option value="back">Behind text</option>
                <option value="front">In front of text</option>
              </select>
            </div>
          )}
          {!allowed && (
            <p className="picHelp">
              Page fills need an unlocked, upright picture in the main page, outside a table.
            </p>
          )}
          <h3>Text wrapping</h3>
          <div className="picGrid">{modes.map(tile)}</div>
        </div>
      </div>
      {error && <div role="alert">{error}</div>}
      <footer>
        <button onClick={close} disabled={busy}>
          Cancel
        </button>
        <button className="picApply" onClick={apply} disabled={busy || (fill && !allowed)}>
          {busy ? 'Applying…' : selected ? 'Apply layout' : 'Insert picture'}
        </button>
      </footer>
    </dialog>
  )
}
