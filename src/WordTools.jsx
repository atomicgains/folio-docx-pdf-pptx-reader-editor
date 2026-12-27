import React, { useEffect, useRef, useState } from 'react'
import {
  X,
  BookOpen,
  FileDiff,
  Heading,
  Blocks,
  Quote,
  CaseSensitive,
  Volume2,
  CalendarDays,
  Table2,
} from 'lucide-react'
import { align, wordDiff, reference, transform } from './revision.mjs'
import { otherDraft } from './compareFiles'
import { textOf, send } from './bridge'
import Reading from './Reading'
import { epub, markdownPaste, markdownText, exportContent } from './publishing.mjs'
import { download } from '../mobile/files'

import { reviewCopy, importSources, saveSources } from './reviewCopy.mjs'
const choices = [
  ['Outline', Heading],
  ['Compare documents', FileDiff],
  ['Building blocks', Blocks],
  ['Citations', Quote],
  ['Change text', CaseSensitive],
  ['Symbols and dates', CalendarDays],
  ['Read aloud', Volume2],
  ['Publish and import', BookOpen],
]
const blocks = {
  'Meeting notes':
    'Meeting notes\nDate: {date}\nAttendees: \n\nAgenda\n\nDecisions\n\nAction items\n☐ Task | Owner | Due date',
  'Project brief':
    'Project brief\n\nGoal\n\nAudience\n\nDeliverables\n\nMilestones\n\nBudget\n\nSuccess measures',
  'Email draft': 'To: \nCc: \nSubject: \n\nHi ,\n\n\nThanks,\n',
  Checklist: '☐ First task\n☐ Second task\n☐ Third task',
  'Decision record':
    'Decision\nDate: {date}\nOwner: \n\nContext\n\nOptions considered\n\nOutcome\n\nFollow-up',
  'Research notes': 'Research question\n\nEvidence\n\nLimitations\n\nSources\n\nNext steps',
  'Custom text': '',
}
const tables = {
  'Project tracker': ['Task', 'Owner', 'Status', 'Due date'],
  'Product roadmap': ['Feature', 'Priority', 'Stage', 'Target date'],
  'Review tracker': ['Reviewer', 'Feedback', 'Decision'],
  'Meeting actions': ['Action', 'Owner', 'Deadline'],
  'Pros and cons': ['Option', 'Pros', 'Cons'],
}
function Comparison({ ed, finish }) {
  const [report, setReport] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [at, go] = useState(0)
  const [ignore, setIgnore] = useState(false),
    [spaces, setSpaces] = useState(false)
  async function compare(file) {
    if (!file || busy) return
    setBusy(true)
    setError('')
    setReport(null)
    go(0)
    try {
      const normalize = (s) => {
        const line = spaces ? s.trim().replace(/\s+/gu, ' ') : s
        return ignore ? line.toLowerCase() : line
      }
      const lines = (a) => a.map(normalize).filter((s) => s.length)
      const next = lines(await otherDraft(file))
      const old = lines(await otherDraft(new File([await ed.save()], 'open.docx')))
      if (Math.max(old.length, next.length) > 30000)
        throw Error('Compare smaller sections of these files.')
      const changes = align(old, next)
      setReport({ changes, name: file.name, old })
    } catch (e) {
      setError(e.message || 'Could not compare these files.')
    } finally {
      setBusy(false)
    }
  }
  const [reviewer, author] = useState('')
  function redline() {
    try {
      const data = reviewCopy(report, reviewer)
      download(
        new File([data], 'Review-copy.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
      )
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }
  const current = report?.changes[at]
  function apply() {
    const original = current.old[0],
      updated = current.next[0]
    const matches = ed.getParagraphs().filter((p) => p.acceptedText === original)
    if (matches.length !== 1 || /[\uFFFC\n]/u.test(original + updated)) {
      setError('This paragraph is ambiguous or contains objects. Edit it directly in the document.')
      return
    }
    // Avoid replacing the unchanged ends of a paragraph, including their styling.
    const diff = wordDiff(original, updated)
    const start = diff[0][0] === 'same' ? diff[0][1].length : 0
    const tail = diff.at(-1)[0] === 'same' ? diff.at(-1)[1].length : 0
    const end = original.length - tail
    finish({
      type: 'replaceAcceptedText',
      match: {
        blockId: matches[0].blockId,
        start,
        length: end - start,
        expectedText: original.slice(start, end),
      },
      text: updated.slice(start, updated.length - tail),
    })
  }
  return (
    <>
      <p>
        Compare the open document with a second file. This checks body text, including tables. It skips
        layout, pictures, headers, footers and blank paragraphs.
      </p>
      <div className="agRow">
        {[
          ['Ignore case', ignore, setIgnore],
          ['Ignore extra spaces', spaces, setSpaces],
        ].map(([label, value, change]) => (
          <label className="agCheck" key={label}>
            <input
              type="checkbox"
              checked={value}
              disabled={busy}
              onChange={(e) => {
                change(e.target.checked)
                setReport(null)
              }}
            />
            {label}
          </label>
        ))}
      </div>
      <label>
        Compare with
        <input
          type="file"
          disabled={busy}
          accept=".docx,.txt,.md"
          onChange={(e) => {
            compare(e.target.files[0])
            e.target.value = ''
          }}
        />
      </label>
      {busy && <p role="status">Comparing documents…</p>}
      {error && <p role="alert">{error}</p>}
      {report && (
        <>
          <strong>
            {current ? 'Change ' + (at + 1) + ' of ' + report.changes.length : 'No text differences'} ·{' '}
            {report.name}
          </strong>
          {current && (
            <>
              <div className="agRow">
                <button className="secondary" disabled={!at} onClick={() => go(at - 1)}>
                  Previous
                </button>
                <button
                  className="secondary"
                  disabled={at + 1 === report.changes.length}
                  onClick={() => go(at + 1)}
                >
                  Next change
                </button>
                <small>
                  Original <del>removed</del> · Compared <ins>added</ins>
                </small>
              </div>
              <article className="agDiff">
                <small>Near paragraph {Math.min(current.i + 1, report.old.length) || 1}</small>
                <div>
                  {wordDiff(current.old.join('\n'), current.next.join('\n')).map(([op, t], i) =>
                    op === 'ins' ? <ins key={i}>{t}</ins> : op === 'del' ? <del key={i}>{t}</del> : t
                  )}
                </div>
              </article>
              <div className="agRow">
                {current.old.length === 1 && current.next.length === 1 && !ignore && !spaces && (
                  <button className="primary" onClick={apply}>
                    Apply this change
                  </button>
                )}
                <button
                  className="secondary"
                  onClick={() =>
                    send('txt', {
                      text: report.changes
                        .map(
                          (c) =>
                            'Paragraph ' +
                            (c.i + 1) +
                            '\r\nOriginal: ' +
                            c.old.join('\r\n') +
                            '\r\nCompared: ' +
                            c.next.join('\r\n')
                        )
                        .join('\r\n\r\n'),
                    })
                  }
                >
                  Save report
                </button>
              </div>
              {!ignore && !spaces && (
                <>
                  <div className="agRow">
                    <label>
                      Reviewer name
                      <input
                        maxLength={80}
                        placeholder="Reviewer"
                        value={reviewer}
                        onChange={(e) => author(e.target.value)}
                      />
                    </label>
                    <button className="secondary" onClick={redline}>
                      Download tracked changes
                    </button>
                  </div>
                  <small>
                    Creates a separate text-only Word copy with revisions to accept or reject. Includes
                    deleted text and the reviewer name.
                  </small>
                </>
              )}
              {(ignore || spaces) && (
                <small>Turn off text normalization and choose the file again to apply edits.</small>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}
const empty = { author: '', title: '', year: '', where: '', url: '' }
function Sources({ list, setList, insert }) {
  const [style, setStyle] = useState('APA'),
    [fields, edit] = useState(empty)
  const [info, message] = useState(''),
    [loading, load] = useState(false)
  async function restore(file) {
    if (!file || loading) return
    load(true)
    try {
      if (file.size > 4000000) throw Error('Choose a source list under 4 MB.')
      const merged = importSources(await file.text(), list)
      setList(merged)
      message(merged.length - list.length + ' added. ' + merged.length + ' sources in this list.')
    } catch (e) {
      message(e instanceof SyntaxError ? 'Choose a valid citation list.' : e.message)
    } finally {
      load(false)
    }
  }
  const current = reference(fields, style)
  const valid = !!fields.title.trim()
  return (
    <>
      <p>
        Build plain-text citations for a book or web page. Check punctuation and italics before
        publishing. Save your source list to reuse it in another document.
      </p>
      <div className="agGrid">
        {Object.entries({
          author: 'Author',
          title: 'Title',
          year: 'Year',
          where: 'Publisher or website',
          url: 'URL',
        }).map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              maxLength={key === 'url' ? 2048 : 250}
              value={fields[key]}
              onChange={(e) => edit({ ...fields, [key]: e.target.value })}
            />
          </label>
        ))}
        <label>
          Style
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            {['APA', 'MLA', 'Chicago'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      {valid && <div className="agDiff">{current.entry}</div>}
      <div className="agRow">
        <button
          className="secondary"
          disabled={loading || !valid || list.length >= 200}
          onClick={() => {
            setList([...list, fields])
            edit(empty)
          }}
        >
          Add source
        </button>
        <button
          className="primary"
          disabled={loading || !valid || list.length >= 200}
          onClick={() => {
            if (!list.some((f) => reference(f, style).entry === current.entry))
              setList([...list, fields])
            insert(current.cite)
          }}
        >
          Insert citation
        </button>
      </div>
      <div className="agRow">
        <label>
          Import sources
          <input
            disabled={loading}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              restore(e.target.files[0])
              e.target.value = ''
            }}
          />
        </label>
        <button
          className="secondary"
          disabled={!list.length || loading}
          onClick={() =>
            download(new File([saveSources(list)], 'Sources.json', { type: 'application/json' }))
          }
        >
          Save sources
        </button>
      </div>
      <small role="status">
        {info || 'Imports merge with this list and skip duplicates. Save before closing the document.'}
      </small>
      {list.map((item, i) => (
        <div className="agRow" key={i}>
          <span className="grow">{item.title}</span>
          <button className="secondary" onClick={() => insert(reference(item, style).cite)}>
            Cite
          </button>
          <button
            className="secondary"
            onClick={() => {
              edit(item)
            }}
          >
            Use as template
          </button>
          <button
            className="secondary"
            disabled={loading}
            onClick={() => setList(list.filter((_, k) => k !== i))}
          >
            Remove
          </button>
        </div>
      ))}
      {list.length > 0 && (
        <button
          className="primary"
          onClick={() =>
            insert(
              [
                style === 'MLA' ? 'Works Cited' : 'References',
                ...list.map((f) => reference(f, style).entry).sort((a, b) => a.localeCompare(b)),
              ].join('\n')
            )
          }
        >
          Insert bibliography
        </button>
      )}
    </>
  )
}
function BlocksPanel({ insert, finish }) {
  const today = new Date().toLocaleDateString('en-US', { dateStyle: 'long' })
  const [value, setValue] = useState(() => blocks['Meeting notes'].replace('{date}', today))
  const [table, setTable] = useState('Project tracker')
  return (
    <>
      <label>
        Text template
        <select onChange={(e) => setValue(blocks[e.target.value].replace('{date}', today))}>
          {Object.keys(blocks).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <textarea
        aria-label="Edit building block"
        rows={6}
        value={value}
        maxLength={20000}
        onChange={(e) => setValue(e.target.value)}
      />
      <button className="primary" disabled={!value.trim()} onClick={() => insert(value)}>
        Insert block
      </button>
      <label>
        Table template
        <select value={table} onChange={(e) => setTable(e.target.value)}>
          {Object.keys(tables).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <div className="agRow">
        {tables[table].map((s) => (
          <strong key={s}>{s}</strong>
        ))}
      </div>
      <button
        className="secondary"
        onClick={() => {
          const rows = [tables[table], ...Array(3).fill(tables[table].map(() => ''))]
          // The HTML is built exclusively from the hard-coded labels above.
          finish({
            type: 'paste',
            text: rows.map((r) => r.join('\t')).join('\n'),
            html:
              '<table>' +
              rows
                .map(
                  (r, i) =>
                    '<tr>' +
                    r
                      .map((s) =>
                        i ? '<td><p><br></p></td>' : '<td><p><strong>' + s + '</strong></p></td>'
                      )
                      .join('') +
                    '</tr>'
                )
                .join('') +
              '</table>',
          })
        }}
      >
        <Table2 size={16} /> Insert table
      </button>
    </>
  )
}
function Publish({ ed, finish }) {
  const [source, set] = useState(''),
    [title, name] = useState('My document'),
    [error, fail] = useState('')
  function exportFile(book) {
    try {
      const parts = exportContent(ed)
      if (
        !parts.length ||
        parts.length > 40000 ||
        parts.reduce((n, p) => n + p.text.length, 0) > 2500000
      )
        throw Error('Choose a document with text and fewer than 2.5 million characters.')
      const bytes = book
        ? epub(
            parts,
            title.trim() || 'Untitled',
            crypto.randomUUID(),
            new Date().toISOString().slice(0, 19) + 'Z'
          )
        : markdownText(parts)
      download(
        new File([bytes], book ? 'Document.epub' : 'Document.md', {
          type: book ? 'application/epub+zip' : 'text/markdown',
        })
      )
    } catch (e) {
      fail(e.message)
    }
  }
  return (
    <>
      <strong>Text and headings</strong>
      <p>
        Includes accepted text from the document, notes, headers and footers. Review before sharing.
        Pictures, page layout and rich formatting are omitted.
      </p>
      <label>
        Book title
        <input value={title} onChange={(e) => name(e.target.value)} maxLength={200} />
      </label>
      <div className="agRow">
        <button className="primary" onClick={() => exportFile(true)}>
          Export EPUB
        </button>
        <button className="secondary" onClick={() => exportFile(false)}>
          Export Markdown
        </button>
      </div>
      <label>
        Paste Markdown
        <textarea
          rows={6}
          maxLength={100000}
          value={source}
          onChange={(e) => set(e.target.value)}
          placeholder="Use # headings, **bold**, *italic* and simple bullets."
        />
      </label>
      <label>
        Or choose a text file
        <input
          type="file"
          accept=".txt,.md,.markdown"
          onChange={async (e) => {
            const file = e.target.files[0]
            if (!file) return
            try {
              if (file.size > 100000) throw Error('Choose a text file under 100 KB.')
              const value = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
              set(value)
              fail('')
            } catch {
              fail('Choose a UTF-8 Markdown or text file under 100 KB.')
            }
          }}
        />
      </label>
      <button
        className="secondary"
        disabled={!source.trim()}
        onClick={() => finish({ type: 'paste', text: source, html: markdownPaste(source) })}
      >
        Insert Markdown
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  )
}
function Outline({ ed, close, finish }) {
  const [query, search] = useState('')
  const headings = ed.getOutline()
  const [error, fail] = useState('')
  return (
    <>
      <div className="agRow">
        <button className="secondary" onClick={() => finish({ type: 'insertToc' })}>
          Insert table of contents
        </button>
        <button className="secondary" onClick={() => finish({ type: 'refreshToc', mode: 'entire' })}>
          Refresh contents
        </button>
      </div>
      <label>
        Find a heading
        <input type="search" value={query} onChange={(e) => search(e.target.value)} />
      </label>
      {!headings.length && <p>Use Heading 1, 2 or 3 in the styles menu to add sections here.</p>}
      {headings
        .filter((h) => h.text.toLowerCase().includes(query.toLowerCase()))
        .slice(0, 500)
        .map((h) => (
          <button
            key={h.blockId}
            className="agHeading"
            style={{ paddingLeft: 12 + Math.min(h.level, 9) * 12 }}
            onClick={() => {
              if (ed.scrollToBlock(h.blockId)) close()
              else fail('Could not locate that heading.')
            }}
          >
            {h.text || 'Untitled heading'}
          </button>
        ))}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
function Dates({ insert }) {
  const [date, change] = useState(() => {
    const d = new Date()
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  })
  const d = new Date(date + 'T12:00:00')
  return (
    <>
      <label>
        Date
        <input type="date" value={date} onChange={(e) => change(e.target.value)} />
      </label>
      <div className="agRow">
        {Number.isFinite(+d) &&
          ['long', 'short', 'full', 'iso'].map((style) => {
            const s = style === 'iso' ? date : d.toLocaleDateString('en-US', { dateStyle: style })
            return (
              <button className="secondary" key={style} onClick={() => insert(s)}>
                {s}
              </button>
            )
          })}
      </div>
      <strong>Insert a symbol</strong>
      <div className="agRow">
        {Array.from('©®™°±×÷≈≠≤≥∞π√•§¶†‡✓☐☑★→←↑↓€£¥¢½¼¾µΩαβΔΣ…').map((symbol) => (
          <button className="secondary" key={symbol} onClick={() => insert(symbol)}>
            {symbol}
          </button>
        ))}
      </div>
    </>
  )
}
export default function WordTools({ ed, initial, close, list, setList }) {
  const dialog = useRef(null)
  const [tool, choose] = useState(initial),
    [error, fail] = useState(''),
    [mode, select] = useState('Title case')
  const [selection] = useState(() =>
    ed.snapshot().selectionCollapsed ? '' : ed.query({ type: 'selectedText' })
  )
  useEffect(() => {
    const pin = ed.retainSelection(),
      el = dialog.current
    el.showModal()
    return () => {
      el.close()
      if (pin) ed.releaseSelection(pin)
    }
  }, [ed])
  function finish(command) {
    try {
      const r = ed.exec(command)
      if (!r.ok || r.changed === false)
        throw Error('Select an editable body paragraph or another text range first.')
      close()
      ed.focus()
    } catch (e) {
      fail(e.message)
    }
  }
  const insert = (text) => finish({ type: 'replaceText', text })
  const changed = tool === 'Change text' ? transform(selection, mode) : ''
  return (
    <dialog ref={dialog} className="agDialog" aria-label="Document tools" onCancel={close}>
      <header>
        <BookOpen size={22} />
        <h2>Document tools</h2>
        <button aria-label="Close document tools" onClick={close}>
          <X size={19} />
        </button>
      </header>
      <div className="agLayout">
        <nav aria-label="Writing tools">
          {choices.map(([name, Icon]) => (
            <button
              key={name}
              aria-pressed={name === tool}
              onClick={() => {
                choose(name)
                fail('')
              }}
            >
              <Icon size={17} />
              {name}
            </button>
          ))}
        </nav>
        <div className="agStack">
          <h3>{tool}</h3>
          {tool === 'Compare documents' && <Comparison ed={ed} finish={finish} />}
          {tool === 'Outline' && <Outline ed={ed} close={close} finish={finish} />}
          {tool === 'Publish and import' && <Publish ed={ed} finish={finish} />}
          {tool === 'Citations' && <Sources list={list} setList={setList} insert={insert} />}
          {tool === 'Building blocks' && <BlocksPanel insert={insert} finish={finish} />}
          {tool === 'Symbols and dates' && <Dates insert={insert} />}
          {tool === 'Read aloud' && <Reading text={selection || textOf(ed)} />}
          {tool === 'Change text' &&
            (!selection ? (
              <p>Highlight the text you want to change, then open this tool.</p>
            ) : (
              <>
                <label>
                  Transform selection
                  <select value={mode} onChange={(e) => select(e.target.value)}>
                    {[
                      'Title case',
                      'Uppercase',
                      'Lowercase',
                      'Sentence case',
                      'Clean spacing',
                      'Sort A to Z',
                      'Sort Z to A',
                      'Remove duplicate lines',
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <div className="agDiff">{changed}</div>
                <small>Replaces your selection as plain text. Mixed formatting may change.</small>
                <button
                  className="primary"
                  disabled={changed === selection}
                  onClick={() => insert(changed)}
                >
                  Replace selection
                </button>
              </>
            ))}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </dialog>
  )
}
