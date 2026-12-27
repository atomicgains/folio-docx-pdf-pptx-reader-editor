import Audience from './Audience'
import { timings, rehearsalText } from './rehearsal.mjs'
import React, { useEffect, useRef, useState } from 'react'
import { exportSlidePng, notesText } from '@pptx-editor.dev/core/editor'
import {
  X,
  ChevronLeft,
  ChevronRight,
  MonitorPlay,
  Timer,
  PenLine,
  MousePointer2,
  Eraser,
  Expand,
  EyeOff,
} from 'lucide-react'
import { handout, deckRange } from './handouts'
import { download } from '../mobile/files'
import Reading from './Reading'
import SlideRecording from './SlideRecording'

function SlideImage({ editor, index, width, onReady }) {
  const [src, set] = useState('')
  useEffect(() => {
    let url = '',
      dead = false
    exportSlidePng(editor.session, index, { width })
      .then((blob) => {
        if (dead) return
        url = URL.createObjectURL(blob)
        set(url)
      })
      .catch(() => {
        if (!dead) set('error')
      })
    return () => {
      dead = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [editor, index, width])
  if (src === 'error') return <p role="alert">Slide unavailable. Try the regular slideshow.</p>
  return src ? (
    <img alt={'Slide ' + (index + 1)} src={src} draggable={false} onLoad={onReady} />
  ) : (
    <span>Preparing slide…</span>
  )
}
function clock(t) {
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
}
function Stage({ editor, list, start, back, exit }) {
  const snap = editor.snapshot(),
    s = editor.session
  const [at, set] = useState(start),
    [blank, black] = useState(''),
    [mode, select] = useState('laser'),
    [notes, view] = useState(false)
  const [delay, timing] = useState(0),
    [loop, repeat] = useState(false),
    [loaded, ready] = useState(false)
  const [timer] = useState(() => timings(list, start, performance.now()))
  const [elapsed, tick] = useState(() => timer.read(performance.now())),
    [running, run] = useState(true)
  const [pen, color] = useState('#f23541')
  function snapshot() {
    return timer.read(performance.now())
  }
  const ink = useRef(null),
    dot = useRef(null),
    panel = useRef(null)
  const i = list[at]
  const [recording, record] = useState(false)
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => tick(snapshot()), 500)
    return () => clearInterval(id)
  }, [running, timer])
  function jump(to) {
    if (to === list.length && !loop) {
      timing(0)
      return
    }
    const dest = to >= list.length ? 0 : Math.max(0, to)
    if (dest !== at) {
      ready(false)
      timer.move(dest, performance.now())
      tick(snapshot())
      set(dest)
    }
    black('')
  }
  useEffect(() => {
    if (!delay || !loaded || blank) return
    const id = setTimeout(() => jump(at + 1), delay * 1000)
    return () => clearTimeout(id)
  }, [at, delay, loop, loaded, blank])
  useEffect(() => {
    const key = (e) => {
      if (e.target.matches('input,select,textarea') || e.altKey || e.ctrlKey || e.metaKey) return
      const k = e.key.toLowerCase()
      if (e.target.closest('button') && (k === ' ' || k === 'enter')) return
      const action = {
        arrowright: () => jump(at + 1),
        ' ': () => jump(at + 1),
        pagedown: () => jump(at + 1),
        arrowleft: () => jump(at - 1),
        pageup: () => jump(at - 1),
        home: () => jump(0),
        end: () => jump(list.length - 1),
        b: () => black(blank === 'black' ? '' : 'black'),
        w: () => black(blank === 'white' ? '' : 'white'),
        n: () => view(!notes),
        l: () => select('laser'),
        p: () => select('pen'),
        e: clear,
      }[k]
      if (action) {
        e.preventDefault()
        e.stopImmediatePropagation()
        action()
      }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })
  function clear() {
    const c = ink.current
    c?.getContext('2d').clearRect(0, 0, c.width, c.height)
  }
  function point(e) {
    const c = ink.current,
      r = c.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height
    if (mode === 'laser') {
      Object.assign(dot.current.style, { display: 'block', left: x * 100 + '%', top: y * 100 + '%' })
      return
    }
    if (mode !== 'pen') return
    const ctx = c.getContext('2d')
    if (e.type === 'pointerdown') {
      c.setPointerCapture(e.pointerId)
      ctx.beginPath()
      ctx.moveTo(x * c.width, y * c.height)
    }
    if (!c.hasPointerCapture(e.pointerId)) return
    ctx.strokeStyle = pen
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineTo(x * c.width, y * c.height)
    ctx.stroke()
  }
  const next = list[at + 1] ?? (loop ? list[0] : null),
    ratio = snap.slideWidth / snap.slideHeight
  const width = Math.max(120, Math.min(1680, Math.round(1680 * ratio)))
  return (
    <div className="agStage" ref={panel}>
      <div className="agStageBar">
        <button disabled={recording} onClick={() => back(snapshot())}>
          Setup
        </button>
        <button aria-label="Previous slide" onClick={() => jump(at - 1)} disabled={!at}>
          <ChevronLeft size={19} />
        </button>
        <select aria-label="Go to slide" value={at} onChange={(e) => jump(Number(e.target.value))}>
          {list.map((n, k) => (
            <option key={n} value={k}>
              Slide {n + 1}
            </option>
          ))}
        </select>
        <button
          aria-label="Next slide"
          onClick={() => jump(at + 1)}
          disabled={at === list.length - 1 && !loop}
        >
          <ChevronRight size={19} />
        </button>
        <button aria-pressed={notes} onClick={() => view(!notes)}>
          Notes
        </button>
        <button
          onClick={() => {
            timer.pause(running, performance.now())
            tick(snapshot())
            run(!running)
          }}
        >
          <Timer size={15} />
          {clock(Math.floor(elapsed.total / 1000))} {running ? 'Pause' : 'Start'}
        </button>
        <button
          onClick={() => {
            run(false)
            timer.reset(performance.now())
            tick(snapshot())
          }}
        >
          Reset
        </button>
        <button title="Save time and visit count per slide" onClick={() => saveTime(snapshot())}>
          Timings
        </button>
        <Audience panel={panel} ratio={ratio} loaded={loaded} index={i} />
        <SlideRecording panel={panel} ratio={ratio} loaded={loaded} onState={record} />
        <button disabled={recording} onClick={exit} aria-label="End rehearsal">
          <X size={19} />
        </button>
      </div>
      <div className="agStageMain">
        <div className="agViewport">
          <div
            className="agFrame"
            style={{ aspectRatio: ratio, width: 'min(100cqw,' + ratio * 100 + 'cqh)' }}
            key={i}
          >
            <SlideImage editor={editor} index={i} width={width} onReady={() => ready(true)} />
            <canvas
              ref={ink}
              width={width}
              height={Math.max(20, Math.min(2048, Math.round(width / ratio)))}
              aria-label="Temporary slide ink"
              onPointerDown={point}
              onPointerMove={point}
              onPointerLeave={() => (dot.current.style.display = 'none')}
            />
            <span ref={dot} className="agDot" hidden={mode !== 'laser'} />
          </div>
        </div>
        {notes && (
          <aside>
            <small>This slide {clock(Math.floor(elapsed.current / 1000))}</small>
            <strong>Speaker notes</strong>
            <p>{notesText(s.store.package, i) || 'No notes for this slide.'}</p>
            {next != null && (
              <>
                <strong>Next slide</strong>
                <SlideImage key={next} editor={editor} index={next} width={360} />
              </>
            )}
            <small>Notes are visible on this screen.</small>
          </aside>
        )}
      </div>
      <div className="agStageBar">
        <button
          aria-pressed={mode === 'laser'}
          onClick={() => {
            select('laser')
            if (dot.current) dot.current.style.display = 'none'
          }}
        >
          <MousePointer2 size={16} /> Laser
        </button>
        <button aria-pressed={mode === 'pen'} onClick={() => select('pen')}>
          <PenLine size={16} /> Pen
        </button>
        <select
          aria-label="Ink color"
          value={pen}
          onChange={(e) => {
            color(e.target.value)
            select('pen')
          }}
        >
          <option value="#f23541">Red</option>
          <option value="#1962ea">Blue</option>
          <option value="#14885b">Green</option>
          <option value="#ffbe24">Gold</option>
          <option value="#ffffff">White</option>
          <option value="#121826">Black</option>
        </select>
        <button onClick={clear}>
          <Eraser size={16} /> Clear
        </button>
        <button onClick={() => black('black')}>
          <EyeOff size={16} /> Black
        </button>
        <button onClick={() => black('white')}>White</button>
        <select aria-label="Auto-advance" value={delay} onChange={(e) => timing(Number(e.target.value))}>
          {[0, 1, 2, 3, 5, 10, 15, 30, 60].map((n) => (
            <option key={n} value={n}>
              {n ? n + ' seconds' : 'Manual'}
            </option>
          ))}
        </select>
        <button aria-pressed={loop} onClick={() => repeat(!loop)}>
          Loop
        </button>
        {document.fullscreenEnabled && (
          <button
            aria-label="Toggle full screen"
            onClick={() => {
              ;(document.fullscreenElement
                ? document.exitFullscreen()
                : panel.current.requestFullscreen()
              ).catch(() => {})
            }}
          >
            <Expand size={17} />
          </button>
        )}
      </div>
      {blank && (
        <button
          className="agBlank"
          style={{ background: blank }}
          aria-label="Resume presentation"
          onClick={() => black('')}
        />
      )}
    </div>
  )
}
function saveTime(stats) {
  download(new File([rehearsalText(stats)], 'Rehearsal-times.txt', { type: 'text/plain;charset=utf-8' }))
}
export default function Presenter({ editor, close }) {
  const [last, setLast] = useState(null)
  const [snap] = useState(() => editor.snapshot())
  const [range, setRange] = useState('1-' + snap.slides.length),
    [hidden, include] = useState(false)
  const [layout, arrange] = useState('3lines'),
    [landscape, orient] = useState(false),
    [paper, choose] = useState('Letter')
  const [stage, start] = useState(null),
    [busy, progress] = useState(''),
    [error, fail] = useState(''),
    [result, save] = useState(null)
  const dialog = useRef(null),
    abort = useRef(null)
  useEffect(() => {
    const d = dialog.current
    d.showModal()
    return () => {
      abort.current?.abort()
      d.close()
    }
  }, [])
  function present(current) {
    try {
      const list = deckRange(snap, range, hidden),
        at = current ? list.indexOf(snap.currentSlide) : 0
      if (at < 0) throw Error('The current slide is hidden or outside your selection.')
      fail('')
      start({ list, start: at })
    } catch (e) {
      fail(e.message)
    }
  }
  async function generate(format) {
    fail('')
    save(null)
    progress('Starting…')
    abort.current = new AbortController()
    try {
      save(
        await handout(
          editor,
          { format, range, layout, landscape, paper, hidden },
          progress,
          abort.current.signal
        )
      )
    } catch (e) {
      fail(e.name === 'AbortError' ? 'Export cancelled.' : e.message)
    } finally {
      progress('')
    }
  }
  return (
    <dialog
      ref={dialog}
      className={'agDialog' + (stage ? ' agProject' : '')}
      aria-label="Presenter tools"
      onCancel={(e) => {
        e.preventDefault()
        if (dialog.current.querySelector('.agRec')) return
        if (stage) start(null)
        else close()
      }}
    >
      {stage ? (
        <Stage
          editor={editor}
          {...stage}
          back={(stats) => {
            setLast(stats)
            start(null)
          }}
          exit={close}
        />
      ) : (
        <>
          <header>
            <MonitorPlay size={22} />
            <h2>Presenter tools</h2>
            <button aria-label="Close presenter tools" onClick={close}>
              <X size={19} />
            </button>
          </header>
          <div className="agStack">
            <fieldset
              className="agStack"
              disabled={!!busy}
              onChange={() => {
                save(null)
                fail('')
              }}
            >
              <div className="agRow">
                <label>
                  Slides
                  <input value={range} onChange={(e) => setRange(e.target.value)} placeholder="1, 3-5" />
                </label>
                <label className="agCheck">
                  <input type="checkbox" checked={hidden} onChange={(e) => include(e.target.checked)} />{' '}
                  Include hidden slides
                </label>
              </div>
              <h3>Rehearse or present</h3>
              <p>
                On supported devices, Record slides saves a silent video of the slides, pointer and ink.
                Save it before leaving. Speaker notes stay out of the video.
              </p>
              <p>
                Choose Timings to save your pace or Setup to review it. On supported devices, move
                Audience view to another screen to show only the slide and ink.
              </p>
              <p>
                Use arrow keys to move, N for notes, L for the laser, P for the pen, E to clear, B or W
                to blank the screen. Ink clears when you change slides. Use Present in the editor for
                native transitions.
              </p>
              <div className="agRow">
                <button className="primary" onClick={() => present(false)}>
                  Start rehearsal
                </button>
                <button className="secondary" onClick={() => present(true)}>
                  From current slide
                </button>
              </div>
              {last && (
                <details className="agReport">
                  <summary>Last rehearsal ({clock(Math.floor(last.total / 1000))})</summary>
                  <button className="secondary" onClick={() => saveTime(last)}>
                    Save rehearsal times
                  </button>
                  <table>
                    <thead>
                      <tr>
                        <th>Slide</th>
                        <th>Seconds</th>
                        <th>Visits</th>
                      </tr>
                    </thead>
                    <tbody>
                      {last.rows.map((r) => (
                        <tr key={r.slide}>
                          <td>{r.slide}</td>
                          <td>{(r.ms / 1000).toFixed(1)}</td>
                          <td>{r.visits}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              )}
              <h3>Print and share</h3>
              <div className="agGrid">
                <label>
                  Handout layout
                  <select value={layout} onChange={(e) => arrange(e.target.value)}>
                    {['1', '2', '3', '4', '6', '9', '1notes', '2notes', '3lines'].map((v) => (
                      <option key={v} value={v}>
                        {parseInt(v)} per page
                        {v.endsWith('notes')
                          ? ' with speaker notes'
                          : v.endsWith('lines')
                            ? ' with writing lines'
                            : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Paper
                  <select value={paper} onChange={(e) => choose(e.target.value)}>
                    <option>Letter</option>
                    <option>A4</option>
                  </select>
                </label>
              </div>
              <label className="agCheck">
                <input type="checkbox" checked={landscape} onChange={(e) => orient(e.target.checked)} />{' '}
                Landscape
              </label>
              <div className="agRow">
                <button className="primary" onClick={() => generate('pdf')}>
                  Create PDF handouts
                </button>
                <button className="secondary" onClick={() => generate('zip')}>
                  Export PNG slides
                </button>
                <button className="secondary" onClick={() => generate('notes')}>
                  Export speaker notes
                </button>
              </div>
            </fieldset>
            {busy && (
              <div className="agRow">
                <span role="status">{busy}</span>
                <button className="secondary" onClick={() => abort.current.abort()}>
                  Cancel
                </button>
              </div>
            )}
            {result && (
              <button className="primary" onClick={() => download(result)}>
                Download {result.name}
              </button>
            )}
            {error && <p role="alert">{error}</p>}
            <details>
              <summary>Read current speaker notes aloud</summary>
              <Reading text={notesText(editor.session.store.package, snap.currentSlide) || ''} />
            </details>
          </div>
        </>
      )}
    </dialog>
  )
}
