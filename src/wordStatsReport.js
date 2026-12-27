import { normalize } from './phrases.mjs'

// Keep UI callbacks on the main thread. Only plain strings enter this local
// worker, which is discarded when the result arrives or the dialog closes.
export async function countRepeats(passages, signal, progress) {
  const blocks = []
  let chars = 0
  for await (const block of passages) {
    signal.throwIfAborted()
    if (!block.text?.trim()) continue
    chars += block.text.length
    if (chars > 8000000 || blocks.length >= 150000)
      throw Error('Choose a shorter document or highlight a passage to count.')
    blocks.push(block)
  }
  progress('Counting words and phrases…')
  const data = await new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const worker = new Worker(new URL('word-stats-worker.js', location.href))
    const stop = () => finish({ error: 'Word Stats cancelled.' })
    const timer = setTimeout(
      () => finish({ error: 'This passage took too long to count. Select a shorter section.' }),
      60000
    )
    function finish({ error, result }) {
      worker.terminate()
      signal.removeEventListener('abort', stop)
      clearTimeout(timer)
      if (error) reject(Error(error))
      else resolve(result)
    }
    worker.onmessage = (event) => finish(event.data)
    worker.onerror = () => finish({ error: 'Unable to start Word Stats. Reopen the app and try again.' })
    signal.addEventListener('abort', stop, { once: true })
    try {
      worker.postMessage(blocks.map((b) => b.text))
    } catch {
      finish({ error: 'Choose a shorter selection to analyze.' })
    }
  })
  for (const [id, row] of data.rows.entries()) {
    row.id = id
    row.examples = row.examples.map(({ block, from, to }) => {
      const { location, select, text } = blocks[block]
      return {
        location,
        select,
        from,
        to,
        before: (from > 57 ? '…' : '') + text.slice(Math.max(0, from - 57), from),
        get match() {
          return text.slice(from, to)
        },
        after: text.slice(to, to + 65) + (text.length - to > 65 ? '…' : ''),
      }
    })
    if (row.clipped)
      row.fullText = () => normalize(row.examples[0].match.normalize('NFC')).replace(/\s+/gu, ' ')
  }
  return data
}
