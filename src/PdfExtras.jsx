import React, { useState, useRef, useEffect } from 'react'
import {
  Accessibility,
  Sheet,
  Stamp,
  Hash,
  Droplets,
  FileDiff,
  Minimize2,
  FileText,
  Presentation,
  Images,
  Volume2,
  Text,
} from 'lucide-react'
import { runPDF } from './pdfJobs'
import { pageList } from './pageRanges.mjs'
import { markFor } from './pdfOutput.mjs'
import { download } from '../mobile/files'
import Reading from './Reading'

export const pdfExtras = [
  ['number', 'Headers and footers', 'Add page numbers, dates or custom labels', Hash],
  ['bates', 'Bates numbering', 'Sequential case IDs with a prefix and suffix', Stamp],
  ['watermark', 'Watermark', 'Set text, color, size, angle and transparency', Droplets],
  ['compare', 'Compare PDFs', 'Check text and page appearance against another file', FileDiff],
  ['compact', 'Compress PDF', 'Make a flattened image copy for sharing', Minimize2],
  ['access', 'Accessibility check', 'Title, language, tags and missing page text', Accessibility],
  ['xlsx', 'Export to Excel', 'One row per line with a page and line index', Sheet],
  ['docx', 'Export to Word', 'Editable DOCX from selectable text', FileText],
  ['pptx', 'Export to PowerPoint', 'Place each page as a picture on its own slide', Presentation],
  ['images', 'Export page images', 'Save a range as a ZIP of JPG or PNG images', Images],
  ['text', 'Export PDF text', 'Download a plain text copy', Text],
  ['speak', 'Read aloud', 'Listen with an installed system voice', Volume2],
]
export default function PdfExtras({ tool, viewer, pages, maxBytes, progress, busy }) {
  const mark = ['number', 'watermark', 'bates'].includes(tool),
    water = tool === 'watermark'
  const abort = useRef(null)
  const [file, pick] = useState(null),
    [result, save] = useState(null),
    [error, fail] = useState('')
  const [options, set] = useState(() => ({
    range: '1-' + pages,
    text: water ? 'DRAFT' : tool === 'bates' ? 'CASE-' : 'Page {page} of {total}',
    suffix: '',
    date: new Date().toLocaleDateString('en-US'),
    start: '1',
    digits: '6',
    size: water ? '52' : '11',
    color: water ? '#285da9' : '#21324c',
    opacity: water ? '22' : '100',
    tilt: '35',
    position: 'bottom-center',
    density: tool === 'compact' ? '1.5' : '2',
    quality: '78',
    gray: false,
    image: 'png',
  }))
  useEffect(() => () => abort.current?.abort(), [])
  function field(key) {
    return {
      value: options[key],
      onChange: (e) => {
        save(null)
        fail('')
        set({ ...options, [key]: e.target.value })
      },
    }
  }
  async function run(e) {
    e.preventDefault()
    if (busy) return
    abort.current = new AbortController()
    progress('Preparing…')
    fail('')
    save(null)
    try {
      if (
        !viewer.documents.canDownload() ||
        !viewer.tryGet('pageEdit')?.canExtract() ||
        !viewer.tryGet('selection')?.canCopy()
      )
        throw Error('Copying is restricted for this document.')
      const [bytes, type, name] = await runPDF({
        viewer,
        tool,
        options,
        file,
        pages,
        maxBytes,
        progress,
        signal: abort.current.signal,
      })
      abort.current.signal.throwIfAborted()
      const output = new File([bytes], name, { type })
      if (!output.size || output.size > maxBytes)
        throw Error('Output is too large or empty. Choose a smaller range.')
      save({ output, text: typeof bytes === 'string' ? bytes : '' })
    } catch (e) {
      fail(e.name === 'AbortError' ? 'Cancelled.' : e.message || 'Unable to prepare this copy.')
    } finally {
      progress('')
    }
  }
  let sample = ''
  if (mark)
    try {
      const list = pageList(options.range, pages)
      sample = markFor(tool, { ...options, length: list.length }, 0, pages, list[0])
    } catch {}
  return (
    <form onSubmit={run}>
      <fieldset disabled={!!busy}>
        {tool === 'compare' ? (
          <>
            <p>
              Compare the same page numbers in two PDFs. An inserted page may shift the rest. Small
              visual changes may be missed.
            </p>
            <label>
              Second PDF
              <input
                required
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  pick(e.target.files[0])
                  save(null)
                  fail('')
                }}
              />
            </label>
          </>
        ) : (
          <label>
            Pages (1 to {pages})<input required {...field('range')} placeholder="1, 3-5" />
          </label>
        )}
        {mark && (
          <>
            <p>
              Only the selected pages get a label. The exported copy includes the full PDF. Check
              placement and form fields. Signed documents may lose signature validity.
            </p>
            <label>
              {tool === 'bates' ? 'Prefix' : 'Label text'}
              <input maxLength={180} required={tool !== 'bates'} {...field('text')} />
            </label>
            {tool === 'number' && (
              <small>
                {'{page}'} = page number, {'{total}'} = pages in file, {'{number}'} = custom sequence,{' '}
                {'{date}'} = today.
              </small>
            )}
            {tool === 'bates' && (
              <div className="agGrid">
                <label>
                  Suffix
                  <input maxLength={50} {...field('suffix')} />
                </label>
                <label>
                  Digits
                  <input type="number" min={1} max={12} required {...field('digits')} />
                </label>
              </div>
            )}
            {!water && (
              <div className="agGrid">
                <label>
                  Position
                  <select {...field('position')}>
                    {[
                      'top-left',
                      'top-center',
                      'top-right',
                      'bottom-left',
                      'bottom-center',
                      'bottom-right',
                    ].map((s) => (
                      <option key={s} value={s}>
                        {s.replace('-', ' ')}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Starting number
                  <input type="number" min={0} max={999999999999} required {...field('start')} />
                </label>
              </div>
            )}
            <div className="agGrid">
              <label>
                Size (pt)
                <input required type="number" min={6} max={160} {...field('size')} />
              </label>
              <label>
                Color
                <input type="color" style={{ height: 42, padding: 3 }} {...field('color')} />
              </label>
              <label>
                Opacity (%)
                <input required type="number" min={5} max={100} {...field('opacity')} />
              </label>
              {water && (
                <label>
                  Angle (degrees)
                  <input type="number" min={-90} max={90} required {...field('tilt')} />
                </label>
              )}
            </div>
            <div className="agDiff" style={{ overflowWrap: 'anywhere' }}>
              Sample · {sample}
            </div>
          </>
        )}
        {tool === 'access' && (
          <p>
            Check basic accessibility indicators. Review reading order, contrast, alt text and form
            labels manually.
          </p>
        )}
        {tool === 'xlsx' && (
          <p>
            Extract text into a filterable workbook with page, line and text columns. Source table
            columns are not reconstructed.
          </p>
        )}
        {tool === 'docx' && (
          <p>
            Creates editable paragraphs with page breaks. Layout, tables, forms and pictures are omitted.
            For scans, run Recognize text first.
          </p>
        )}
        {tool === 'pptx' && (
          <p>
            Each slide contains one movable picture of a PDF page. The first selected page sets the slide
            size. Text within pictures is not editable.
          </p>
        )}
        {tool === 'compact' && (
          <p>
            Reduce resolution for scanned documents. Pages become JPEG pictures. Searchable text,
            bookmarks and interactive controls are lost. A text-based PDF may get larger.
          </p>
        )}
        {['images', 'compact', 'pptx'].includes(tool) && (
          <>
            <div className="agGrid">
              <label>
                Resolution
                <select {...field('density')}>
                  {[1, 1.5, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n * 72} dpi
                    </option>
                  ))}
                </select>
              </label>
              {tool === 'images' && (
                <label>
                  Format
                  <select {...field('image')}>
                    <option value="png">PNG</option>
                    <option value="jpg">JPEG</option>
                  </select>
                </label>
              )}
            </div>
            {(tool === 'compact' || (tool === 'images' && options.image === 'jpg')) && (
              <div className="agGrid">
                <label>
                  JPEG quality (%)
                  <input required type="number" min={20} max={100} {...field('quality')} />
                </label>
                <label>
                  Color mode
                  <select
                    value={options.gray ? 'gray' : 'color'}
                    onChange={(e) => {
                      save(null)
                      set({ ...options, gray: e.target.value === 'gray' })
                    }}
                  >
                    <option value="color">Color</option>
                    <option value="gray">Grayscale</option>
                  </select>
                </label>
              </div>
            )}
          </>
        )}
        <p>
          Review the separate copy before sharing. It may omit annotations or fields and does not inherit
          passwords. Apply any redactions before exporting.
        </p>
        {!result && (
          <button className="primary" type="submit">
            {tool === 'compare' ? 'Compare files' : tool === 'speak' ? 'Prepare text' : 'Create copy'}
          </button>
        )}
      </fieldset>
      {busy && (
        <div className="agRow">
          <span role="status">{busy}</span>
          <button type="button" className="secondary" onClick={() => abort.current?.abort()}>
            Cancel
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {result && tool !== 'speak' && (
        <div className="agStack">
          {['access', 'compare'].includes(tool) && <div className="agDiff">{result.text}</div>}
          <button type="button" className="primary" onClick={() => download(result.output)}>
            Download {result.output.name}
          </button>
          <small>{Math.ceil(result.output.size / 1024).toLocaleString()} KB</small>
        </div>
      )}
      {result && tool === 'speak' && <Reading text={result.text} />}
    </form>
  )
}
