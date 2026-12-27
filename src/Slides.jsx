import React, { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { PptxEditor, useEditorCommand, useSlideshow } from '@pptx-editor.dev/react'
import PhraseReport from './PhraseReport'
import PatternCheck from './PatternCheck'
import Presenter from './Presenter'
import {
  nodeById,
  xmlPartOf,
  shapeTreeOf,
  is,
  elements,
  textOf as elementText,
} from '@pptx-editor.dev/core/store'
import { onEditorEvent, exportSlidePng, notesText } from '@pptx-editor.dev/core/editor'
import { setHarfBuzzWasmUrl } from '@pptx-editor.dev/core/layout'
import {
  Presentation,
  Save,
  SaveAll,
  FolderOpen,
  FileDown,
  Printer,
  ImageDown,
  Moon,
  Sun,
  Plus,
  Copy,
  Search,
  ChartColumn,
  ScanText,
  Activity,
  CircleHelp,
  X,
  Play,
  SlidersHorizontal,
} from 'lucide-react'
import { send, listen, toBase64, wait, mod, shortcut, mac, scheduleDraft } from './bridge'
setHarfBuzzWasmUrl(new URL('harfbuzz.wasm', location.href).href)
function Button({ icon: Icon, label, tip, onClick, kind, disabled }) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={'slideButton ' + (kind || '')}
      title={shortcut(tip || label)}
      aria-label={shortcut(tip || label)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon size={17} />
      {label && <span>{label}</span>}
    </button>
  )
}

// Export through the same local print surface as DOCX. PNG keeps the slide layout
// fixed and never transfers the deck to a conversion service. Release each URL on exit.
async function preparePages(ed, progress) {
  const snap = ed.snapshot(),
    count = snap.slides.length
  if (!count || snap.pendingSlides) throw Error('Wait for all slides to open first.')
  const width = snap.slideWidth / 9525,
    height = snap.slideHeight / 9525
  if (!Number.isFinite(width + height) || Math.min(width, height) < 1)
    throw Error('Unknown slide dimensions.')
  const target = document.querySelector('#paper'),
    urls = []
  const clear = () => {
    target.replaceChildren()
    urls.forEach((url) => URL.revokeObjectURL(url))
  }
  try {
    const scale = Math.min(1920 / width, 1920 / height, Math.sqrt(135000000 / (count * width * height)))
    if (scale * Math.max(width, height) < 650)
      throw Error('This deck is too large to print in one pass. Export a shorter copy.')
    const style = document.createElement('style')
    style.textContent = '@page slides {size:' + width + 'px ' + height + 'px;margin:0}'
    target.replaceChildren(style)
    for (let i = 0; i < count; i++) {
      progress('Preparing slide ' + (i + 1) + ' of ' + count)
      const blob = await exportSlidePng(ed.session, i, { width: Math.round(width * scale) })
      const page = new Image()
      page.src = URL.createObjectURL(blob)
      urls.push(page.src)
      Object.assign(page.style, {
        width: width + 'px',
        height: height + 'px',
        display: 'block',
        page: 'slides',
        breakInside: 'avoid',
        breakAfter: i === count - 1 ? 'auto' : 'page',
      })
      target.appendChild(page)
      await page.decode()
      if (ed.snapshot().revision !== snap.revision)
        throw Error('The presentation changed. Please export again.')
    }
    await wait(75)
    return { width, height, clear }
  } catch (e) {
    clear()
    throw e
  }
}

// Chrome actions need the React adapter's dialog and slideshow context.
function CommandPort({ port }) {
  const show = useSlideshow()
  const find = useEditorCommand('find.find'),
    replace = useEditorCommand('find.replace')
  useEffect(() => {
    port.current = {
      play: () => show.start('current'),
      find: () => find.execute(),
      replace: () => replace.execute(),
    }
    return () => {
      port.current = null
    }
  }, [show, find, replace, port])
  return null
}
// These commands generate native chart, transition and timing parts in the deck.
function SlideTools({ editor, close, toast }) {
  const snap = editor.snapshot(),
    index = snap.currentSlide
  const [all, setAll] = useState(false),
    [effect, setEffect] = useState('fade'),
    [duration, setDuration] = useState('600'),
    [delay, setDelay] = useState(''),
    [chart, setChart] = useState('columnClustered')
  const hidden = snap.slides[index]?.hidden
  const [size, resize] = useState('13.333333,7.5'),
    [fx, animate] = useState('fade'),
    [trigger, when] = useState('onClick')
  const [foot, setFoot] = useState(''),
    [skipTitle, skip] = useState(true),
    [allLabels, spread] = useState(true)
  const targets = {
    hideOnTitleSlides: skipTitle,
    indices: allLabels ? snap.slides.map((_, i) => i) : [index],
  }
  function run(command) {
    const outcome = editor.exec(command)
    if (!outcome.ok) {
      toast(outcome.detail || 'This action is unavailable in the current view.')
      return
    }
    close()
    editor.focus()
  }
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section
        className="dialog pdfGuide deckTools"
        role="dialog"
        aria-label="Slide tools"
        aria-modal="true"
      >
        <div className="actions">
          <h2>Slide {index + 1}</h2>
          <span className="grow" />
          <button className="tool" autoFocus aria-label="Close" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <h3>Transition</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run({
              type: 'setTransition',
              kind: effect,
              durationMs: Number(duration),
              advanceOnClick: true,
              advanceAfterMs: delay ? Math.round(Number(delay) * 1000) : null,
              indices: all ? snap.slides.map((_, i) => i) : [index],
            })
          }}
        >
          <div className="effectGrid">
            <label>
              Effect
              <select value={effect} onChange={(e) => setEffect(e.target.value)}>
                {['none', 'fade', 'push', 'wipe', 'split', 'cut'].map((k) => (
                  <option key={k} value={k}>
                    {k[0].toUpperCase() + k.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Speed
              <select value={duration} onChange={(e) => setDuration(e.target.value)}>
                <option value="300">Fast</option>
                <option value="600">Medium</option>
                <option value="1200">Slow</option>
              </select>
            </label>
            <label>
              Advance after (s)
              <input
                type="number"
                min="0.1"
                max="3600"
                step="0.1"
                placeholder="On click"
                value={delay}
                onChange={(e) => setDelay(e.target.value)}
              />
            </label>
          </div>
          <div className="actions">
            <label>
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Apply to
              all slides
            </label>
            <span className="grow" />
            <button className="primary">Apply transition</button>
          </div>
        </form>
        <h3>Insert a chart</h3>
        <div className="actions">
          <select aria-label="Chart type" value={chart} onChange={(e) => setChart(e.target.value)}>
            {[
              ['columnClustered', 'Column'],
              ['barClustered', 'Bar'],
              ['line', 'Line'],
              ['pie', 'Pie'],
              ['area', 'Area'],
              ['doughnut', 'Doughnut'],
            ].map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <button className="secondary" onClick={() => run({ type: 'insertChart', chartType: chart })}>
            Insert chart
          </button>
        </div>
        <h3>Animate the selected object</h3>
        <div className="agGrid">
          <label>
            Animation
            <select value={fx} onChange={(e) => animate(e.target.value)}>
              {[
                'appear',
                'fade',
                'flyIn',
                'wipe',
                'zoom',
                'pulse',
                'spin',
                'growShrink',
                'disappear',
                'fadeOut',
                'flyOut',
                'wipeOut',
                'zoomOut',
              ].map((id) => (
                <option key={id} value={id}>
                  {id.replace(/([A-Z])/g, ' $1')}
                </option>
              ))}
            </select>
          </label>
          <label>
            Start
            <select value={trigger} onChange={(e) => when(e.target.value)}>
              <option value="onClick">On click</option>
              <option value="withPrevious">With previous</option>
              <option value="afterPrevious">After previous</option>
            </select>
          </label>
        </div>
        <div className="actions">
          <button
            className="secondary"
            onClick={() => run({ type: 'addAnimation', preset: fx, trigger })}
          >
            Add animation
          </button>
        </div>
        <h3>Slide size</h3>
        <div className="actions">
          <select
            aria-label="Page size for slides"
            value={size}
            onChange={(e) => resize(e.target.value)}
          >
            <option value="13.333333,7.5">Widescreen (16:9)</option>
            <option value="10,7.5">Standard (4:3)</option>
            <option value="12,7.5">Wide (16:10)</option>
            <option value="10,10">Square</option>
            <option value="7.5,13.333333">Portrait (9:16)</option>
            <option value="8.5,11">US Letter</option>
            <option value="8.2677,11.6929">A4</option>
          </select>
          <button
            className="secondary"
            onClick={() => {
              const [width, height] = size.split(',').map((n) => Math.round(Number(n) * 914400))
              run({ type: 'setSlideSize', width, height, content: 'scale' })
            }}
          >
            Resize deck
          </button>
        </div>
        <h3>Slide numbers, dates and footers</h3>
        <p>Requires the matching placeholders in the slide layout or master.</p>
        <div className="agRow">
          <label>
            <input type="checkbox" checked={allLabels} onChange={(e) => spread(e.target.checked)} /> All
            slides
          </label>
          <label>
            <input type="checkbox" checked={skipTitle} onChange={(e) => skip(e.target.checked)} /> Skip
            title layouts
          </label>
        </div>
        <div className="actions">
          {[true, false].map((show) => (
            <button
              key={String(show)}
              className="secondary"
              onClick={() => run({ type: 'setSlideNumbers', show, ...targets })}
            >
              {show ? 'Show numbers' : 'Hide numbers'}
            </button>
          ))}
        </div>
        <div className="actions">
          {[true, false].map((show) => (
            <button
              key={String(show)}
              className="secondary"
              onClick={() => run({ type: 'setDateTime', show, ...targets })}
            >
              {show ? 'Show date' : 'Hide date'}
            </button>
          ))}
        </div>
        <div className="agStack">
          <label>
            Footer text
            <input value={foot} maxLength={1024} onChange={(e) => setFoot(e.target.value)} />
          </label>
        </div>
        <div className="actions">
          <button
            className="secondary"
            disabled={!foot.trim()}
            onClick={() => run({ type: 'setFooter', text: foot, show: true, ...targets })}
          >
            Set footer
          </button>
          <button
            className="secondary"
            onClick={() => run({ type: 'setFooter', show: false, ...targets })}
          >
            Hide footer
          </button>
        </div>
        <h3>Visibility</h3>
        <div className="actions">
          <button
            className="secondary"
            onClick={() => run({ type: 'setSlidesHidden', indices: [index], hidden: !hidden })}
          >
            {hidden ? 'Show in slide show' : 'Skip in slide show'}
          </button>
          <small>PDF export includes hidden slides.</small>
        </div>
      </section>
    </div>
  )
}

// Read the editor's current immutable package. A slide can be off-screen,
// hidden, or newly reordered. Never count theme placeholders or rail thumbnails.
function* slidePassages(editor) {
  const session = editor.session
  if (!session || editor.snapshot().pendingSlides || session.damage)
    throw Error('Wait for all slides to open, then try again.')
  const pkg = session.store.package
  for (const [i, slide] of session.info.slides.entries()) {
    const location = 'Slide ' + (i + 1)
    const tree = shapeTreeOf(pkg, slide.partName)
    if (!tree) throw Error('Cannot read ' + location.toLowerCase() + '.')
    const stack = [tree]
    while (stack.length) {
      const node = stack.pop()
      if (is(node, 'a:p')) {
        const text = elements(node)
          .map((run) =>
            is(run, 'a:br') ? ' ' : is(run, 'a:r') || is(run, 'a:fld') ? elementText(run) : ''
          )
          .join('')
        if (text) yield { text, location }
      } else {
        const children = elements(node)
        for (let j = children.length - 1; j >= 0; j--) stack.push(children[j])
      }
    }
    if (slide.notesPart) {
      for (const text of notesText(pkg, i).split(/\r\n?|\n/))
        if (text) yield { text, location: location + ' notes' }
    }
  }
}

// Editor selections use paragraph-relative UTF-16 offsets, including for
// backwards drags. Reading the package avoids touching the system clipboard.
function selectedSlideText(editor) {
  const notes = window.getSelection()
  // The notes pane uses plaintext-only editing. Check both endpoints so a
  // drag from outside the editor cannot pull unrelated page text into a report.
  if (notes?.rangeCount && !notes.isCollapsed) {
    const container = notes.getRangeAt(0).commonAncestorContainer
    const element = container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement
    if (element?.isContentEditable && element.closest('.slideSurface')) return notes.toString()
  }
  const active = document.activeElement
  if (active?.matches('.slideSurface textarea') && active.selectionStart !== active.selectionEnd)
    return active.value.slice(active.selectionStart, active.selectionEnd)
  const { selection: sel, currentSlide } = editor.snapshot()
  if (sel?.kind !== 'text') return ''
  const [a, b] = [sel.anchor, sel.focus].sort((u, v) => u.paragraph - v.paragraph || u.offset - v.offset)
  if (a.paragraph === b.paragraph && a.offset === b.offset) return ''
  const { store, info } = editor.session
  const part = xmlPartOf(store.package, info.slides[currentSlide].partName)
  const root = part && nodeById(part, sel.nodeId)
  const fail = () => {
    throw Error(
      'This selection cannot be read. Copy the passage and use Paste another draft in AI Writing Checker.'
    )
  }
  if (!root || sel.diagramNode) return fail()
  let target = root
  if (sel.cell) {
    const table = elements(elements(root).find((x) => is(x, 'a:graphic'))).find((x) =>
      is(x, 'a:graphicData')
    )
    const grid = elements(table).find((x) => is(x, 'a:tbl'))
    const row = elements(grid).filter((x) => is(x, 'a:tr'))[sel.cell.row]
    target = elements(row).filter((x) => is(x, 'a:tc'))[sel.cell.column]
  }
  const body = elements(target).find((x) => is(x, 'a:txBody') || is(x, 'p:txBody'))
  if (!body) return fail()
  const ps = elements(body).filter((n) => is(n, 'a:p'))
  if (!ps[b.paragraph]) return fail()
  return ps
    .slice(a.paragraph, b.paragraph + 1)
    .map((p, i) => {
      const text = elements(p)
        .map((run) =>
          is(run, 'a:br') ? '\n' : is(run, 'a:r') || is(run, 'a:fld') ? elementText(run) : ''
        )
        .join('')
      return text.slice(i === 0 ? a.offset : 0, i + a.paragraph === b.paragraph ? b.offset : undefined)
    })
    .join('\n')
}
export default function Slides({ file, toast }) {
  const port = useRef(null),
    editor = useRef(null),
    savePending = useRef(false),
    dirty = useRef(file.dirty),
    rev = useRef(0),
    lastDraft = useRef(-1),
    detach = useRef(null),
    paper = useRef(null)
  const [fileInfo, setInfo] = useState({ name: file.name, path: file.path })
  const [status, setStatus] = useState(
    file.readOnly
      ? 'Read only · Save as'
      : file.dirty
        ? 'Recovered copy'
        : file.path
          ? 'Saved'
          : 'New presentation'
  )
  const [phrases, setPhrases] = useState(false)
  const [check, setCheck] = useState(null)
  function checkSlides(mode) {
    try {
      const text = selectedSlideText(editor.current)
      if (mode === 'stats') setPhrases({ text })
      else setCheck({ text })
    } catch (e) {
      toast(e.message || 'Unable to read the highlighted text.')
    }
  }
  const [tools, setTools] = useState(false)
  const [presenter, setPresenter] = useState(false)
  const [rail, setRail] = useState(false)
  const [position, setPosition] = useState(''),
    [help, setHelp] = useState(false),
    [busy, setBusy] = useState(''),
    [dark, setDark] = useState(() => localStorage.getItem('slidesDark') === 'true')
  const ready = useCallback((ed) => {
    detach.current?.()
    editor.current = ed
    // A selection, zoom or slide change must not make a clean deck dirty.
    detach.current = onEditorEvent(ed, 'change', (_snap, change) => {
      if (change?.source === 'load') return
      dirty.current = true
      setStatus('Unsaved changes')
      send('changed', { rev: ++rev.current })
    })
    if (__QA__) window.folioSlides = ed
  }, [])
  const update = useCallback((ed) => {
    const snap = ed.snapshot()
    setPosition(
      snap.status === 'ready' ? 'Slide ' + (snap.currentSlide + 1) + ' of ' + snap.slides.length : ''
    )
    if (snap.status === 'error') setStatus('Unable to open')
    if (snap.readOnlyReason) setStatus('Damaged slide · viewing only')
  }, [])
  useEffect(
    () => () => {
      detach.current?.()
      paper.current?.()
    },
    []
  )
  function bytes() {
    const data = editor.current?.save()
    if (!data?.byteLength)
      throw Error('The presentation cannot be saved yet. Check the slide editor for details.')
    return toBase64(data)
  }
  function save(as = false) {
    if (savePending.current) return
    if (busy) {
      send('failed')
      return
    }
    savePending.current = true
    send('saveStart')
    setStatus('Saving…')
    try {
      const data = bytes()
      send('save', {
        bytes: data,
        rev: rev.current,
        as: as || (file.readOnly && file.path === fileInfo.path),
      })
    } catch (e) {
      savePending.current = false
      send('failed')
      toast(e.message)
      setStatus('Could not save')
    }
  }
  const draft = useEffectEvent(() => {
    if (savePending.current || busy || !dirty.current || lastDraft.current === rev.current) return
    try {
      send('draft', { bytes: bytes(), rev: rev.current, session: file.id })
    } catch {
      toast('Recovery copy unavailable. Please save a separate copy.')
    }
  })
  useEffect(() => scheduleDraft(() => draft()), [])
  const receive = useEffectEvent((m) => {
    if (__MOBILE__ && m.type === 'phoneWrite' && editor.current) {
      const ed = editor.current,
        snap = ed.snapshot(),
        index = snap.currentSlide
      send('typePanel', {
        text: snap.notes || '',
        apply(text) {
          const result = ed.exec({ type: 'setNotes', index, text })
          if (!result.ok) toast('Unable to edit this slide’s notes.')
        },
      })
    }
    if (m.type === 'saveNow') save()
    if (m.type === 'drafted') {
      lastDraft.current = m.rev
      if (m.rev === rev.current && dirty.current) setStatus('Recovery copy saved')
    }
    if (m.type === 'saved' || m.type === 'cancel') {
      savePending.current = false
      if (m.type === 'saved') {
        dirty.current = rev.current !== m.rev
        setInfo({ name: m.name, path: m.path })
      }
      setStatus(
        dirty.current
          ? 'Unsaved changes'
          : m.type === 'saved' || fileInfo.path
            ? 'Saved'
            : 'New presentation'
      )
    }
    if (m.type === 'printDone') {
      paper.current?.()
      paper.current = null
      setBusy('')
    }
  })
  useEffect(() => listen((m) => receive(m)), [])
  useEffect(() => {
    if (__MOBILE__ && position) send('engineReady')
  }, [position])
  async function output(kind) {
    if (busy || !editor.current || !position) return
    const ed = editor.current
    setBusy('Preparing slides…')
    try {
      if (kind === 'image') {
        const snap = ed.snapshot(),
          png = await exportSlidePng(ed.session, snap.currentSlide, {
            width: Math.min(1920, Math.round((1920 * snap.slideWidth) / snap.slideHeight)),
          })
        send('image', { bytes: toBase64(await png.arrayBuffer()) })
        setBusy('')
        return
      }
      const { width, height, clear } = await preparePages(ed, setBusy)
      paper.current = clear
      if (kind === 'pdf') send('pdf', { width, height })
      else {
        window.print()
        clear()
        paper.current = null
        setBusy('')
      }
    } catch (e) {
      paper.current?.()
      paper.current = null
      setBusy('')
      toast(e.message)
    }
  }
  function action(type) {
    const ed = editor.current
    if (!ed) return
    const result = ed.exec(
      type === 'duplicateSlide' ? { type, index: ed.snapshot().currentSlide } : { type }
    )
    if (result?.ok === false) toast(result.reason || 'This command is unavailable in the current view.')
  }
  const key = useEffectEvent((e) => {
    if (phrases || check || presenter) return
    if (tools) {
      if (e.key === 'Escape') {
        e.preventDefault()
        setTools(false)
      }
      return
    }
    if (help && e.key === 'Escape') {
      e.preventDefault()
      setHelp(false)
      return
    }
    const k = e.key.toLowerCase()
    const fn = mod(e)
      ? {
          s: () => save(e.shiftKey),
          p: () => output('print'),
          o: () => send('open'),
          n: () => send('new', { key: 'slides' }),
          w: () => send('close'),
          f: () => port.current?.find(),
          ...(!mac ? { h: () => port.current?.replace() } : {}),
        }[k]
      : mac && e.metaKey && e.altKey && k === 'f'
        ? () => port.current?.replace()
        : k === 'f1'
          ? () => setHelp((v) => !v)
          : null
    if (fn) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!busy) fn()
    }
  })
  useEffect(() => {
    const f = (e) => key(e)
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [])
  return (
    <div className={'slidesDesk' + (dark ? ' night' : '') + (__MOBILE__ && !rail ? ' compactDeck' : '')}>
      <header className="slideHeader">
        <button className="slideLogo" title="Atomic Gains Docs home" onClick={() => send('home')}>
          <img src="logo.png" width="35" alt="Atomic Gains Docs" />
        </button>
        <div className="slideName" title={fileInfo.path || fileInfo.name}>
          <strong>{fileInfo.name}</strong>
          <small>
            {position && position + '  ·  '}
            {status}
          </small>
        </div>
        <Button tip="Open (Ctrl+O)" icon={FolderOpen} onClick={() => send('open')} />
        {__MOBILE__ && (
          <Button
            tip="Toggle slide list"
            label={rail ? 'Hide slides' : 'Slides'}
            icon={Presentation}
            onClick={() => setRail(!rail)}
          />
        )}
        <Button
          tip="New slide"
          label="New slide"
          icon={Plus}
          onClick={() => action('addSlide')}
          disabled={!position}
        />
        <Button
          tip="Duplicate current slide"
          icon={Copy}
          onClick={() => action('duplicateSlide')}
          disabled={!position}
        />
        <Button
          label="Word Stats"
          icon={ChartColumn}
          disabled={!position}
          onClick={() => checkSlides('stats')}
        />
        <Button label="AI Writing Checker" icon={Activity} disabled={!position} onClick={checkSlides} />
        <Button
          label="AI phrases"
          icon={ScanText}
          onClick={() => setPhrases(true)}
          disabled={!position}
        />
        <Button tip="Find and replace (Ctrl+H)" icon={Search} onClick={() => port.current?.replace()} />
        <Button
          tip="Slide tools, transitions and charts"
          icon={SlidersHorizontal}
          onClick={() => setTools(true)}
          disabled={!position}
        />
        <span className="divide" />
        <Button
          tip="Present from current slide (Shift+F5)"
          label="Present"
          kind="present"
          icon={Play}
          onClick={() => port.current?.play()}
          disabled={!position}
        />
        <Button
          label="Presenter tools"
          icon={Presentation}
          onClick={() => setPresenter(true)}
          disabled={!position}
        />
        <Button
          tip="Export current slide to PNG"
          icon={ImageDown}
          onClick={() => output('image')}
          disabled={!position}
        />
        <Button
          tip="Export all slides to PDF as images"
          icon={FileDown}
          onClick={() => output('pdf')}
          disabled={!position}
        />
        <Button
          tip="Print (Ctrl+P)"
          icon={Printer}
          onClick={() => output('print')}
          disabled={!position}
        />
        <Button
          tip={dark ? 'Light theme' : 'Dark theme'}
          icon={dark ? Sun : Moon}
          onClick={() => {
            localStorage.setItem('slidesDark', String(!dark))
            setDark(!dark)
          }}
        />
        <Button tip="Slide help (F1)" icon={CircleHelp} onClick={() => setHelp(true)} />
        <Button
          label="Save as"
          tip="Save as (Ctrl+Shift+S)"
          icon={SaveAll}
          onClick={() => save(true)}
          disabled={!position}
        />
        <Button
          label="Save"
          tip="Save (Ctrl+S)"
          kind="saveDeck"
          icon={Save}
          onClick={() => save()}
          disabled={!position}
        />
      </header>
      <div className="slideSurface">
        <PptxEditor
          mode="edit"
          document={file.data}
          menu={true}
          colorMode={dark ? 'dark' : 'light'}
          onReady={ready}
          onChange={update}
        >
          <CommandPort port={port} />
        </PptxEditor>
      </div>
      {check && (
        <PatternCheck
          source="Slides and notes"
          read={() => slidePassages(editor.current)}
          selection={check.text}
          close={() => setCheck(null)}
        />
      )}
      {phrases && (
        <PhraseReport
          stats={phrases !== true}
          selection={phrases.text}
          source="Slides and notes"
          read={() => slidePassages(editor.current)}
          close={() => setPhrases(false)}
        />
      )}
      {presenter && <Presenter editor={editor.current} close={() => setPresenter(false)} />}
      {tools && <SlideTools editor={editor.current} close={() => setTools(false)} toast={toast} />}
      {help && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHelp(false)
          }}
        >
          <section className="dialog pdfGuide" role="dialog" aria-modal="true" aria-label="Slide help">
            <div className="actions">
              <h2>Editing a presentation</h2>
              <span className="grow" />
              <button className="tool" autoFocus onClick={() => setHelp(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <h3>Build your deck</h3>
            <p>
              Double-click text to edit it. Use Insert for text boxes, pictures, shapes and tables. Drag
              slides in the left pane to reorder them. Right-click a thumbnail for slide actions. Add
              speaker notes below the slide. Slide tools lets you insert a chart or apply transitions and
              timings.
            </p>
            <h3>Present and share</h3>
            <p>
              F5 presents from the start. Present begins on this slide. Press Escape to finish. Save as
              keeps an editable PPTX copy. The image button exports one slide to PNG. PDF and Print
              include every slide as an image, including hidden slides, without notes or animations.
            </p>
            <h3>Before sharing</h3>
            <p>
              Check fonts, embedded media, charts and effects. Some PowerPoint features have limited
              previews or may change after editing. Test a copy in PowerPoint if fidelity matters.
            </p>
          </section>
        </div>
      )}
      {busy && (
        <div className="veil">
          <div className="preparing">
            <Presentation size={20} />
            {busy}
          </div>
        </div>
      )}
    </div>
  )
}
