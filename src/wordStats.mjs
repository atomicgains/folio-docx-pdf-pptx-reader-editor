import { normalize } from './phrases.mjs'

// Sort all word starts by their suffix, stopping at the next punctuation
// or passage boundary. Doubling the compared prefix each pass and using
// a stable counting sort avoids enumerating every possible phrase length.
function suffixes(words, ends, longest, dictionary) {
  const n = words.length
  const a = new Uint32Array(n),
    b = new Uint32Array(n)
  let rank = new Uint32Array(n),
    next = new Uint32Array(n)
  const buckets = new Uint32Array(n + 1)
  const ids = new Map([...dictionary].sort().map((w, i) => [w, i + 1]))
  let classes = ids.size
  for (let i = 0; i < n; i++) {
    a[i] = i
    rank[i] = ids.get(words[i])
  }
  function sort(source, target, offset) {
    buckets.fill(0, 0, classes + 1)
    const key = (i) => (i + offset < ends[i] ? rank[i + offset] : 0)
    for (const i of source) buckets[key(i)]++
    let sum = 0
    for (let v = 0; v <= classes; v++) {
      const count = buckets[v]
      buckets[v] = sum
      sum += count
    }
    for (const i of source) target[buckets[key(i)]++] = i
  }
  if (longest === 1) {
    sort(a, b, 0)
    return b
  }
  for (let step = 1; step < longest; step *= 2) {
    sort(a, b, step)
    sort(b, a, 0)
    let last = -1,
      tail = -1
    classes = 0
    for (const i of a) {
      const t = i + step < ends[i] ? rank[i + step] : 0
      if (rank[i] !== last || t !== tail) classes++
      next[i] = classes
      last = rank[i]
      tail = t
    }
    ;[rank, next] = [next, rank]
    if (classes === n) break
  }
  return a
}

// Neighbouring suffixes share a prefix. Each interval of the resulting
// prefix tree represents many phrases with exactly the same occurrences.
// Keep just the best 100 per group, including every length from four up.
function frequent(words, ends, order) {
  const n = order.length,
    position = new Uint32Array(n),
    common = new Uint32Array(n)
  for (let i = 0; i < n; i++) position[order[i]] = i
  let shared = 0
  for (let i = 0; i < n; i++) {
    const k = position[i]
    if (!k) {
      shared = 0
      continue
    }
    const j = order[k - 1]
    while (i + shared < ends[i] && j + shared < ends[j] && words[i + shared] === words[j + shared])
      shared++
    common[k] = shared
    shared = Math.max(0, shared - 1)
  }
  const groups = [[], [], [], []]
  const compare = (a, b) => b.count - a.count || b.length - a.length || a.left - b.left
  function keep(left, right, length) {
    const rows = groups[Math.min(4, length) - 1],
      item = { left, count: right - left, length }
    if (rows.length === 100 && compare(item, rows[99]) >= 0) return false
    let lo = 0,
      hi = rows.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (compare(item, rows[mid]) < 0) hi = mid
      else lo = mid + 1
    }
    rows.splice(lo, 0, item)
    if (rows.length > 100) rows.pop()
    return true
  }
  const start = new Uint32Array(n + 1),
    depth = new Uint32Array(n + 1)
  let top = 0
  for (let k = 1; k <= n; k++) {
    const size = common[k] || 0
    let left = k - 1
    while (depth[top] > size) {
      const longest = depth[top]
      left = start[top--]
      const parent = Math.max(depth[top], size)
      for (let len = parent + 1; len <= Math.min(3, longest); len++) keep(left, k, len)
      // Longer phrases win frequency ties, so the first rejected length
      // rules out all shorter phrases in the same four-plus interval.
      for (let len = longest; len > Math.max(parent, 3); len--) if (!keep(left, k, len)) break
    }
    if (size > depth[top]) {
      start[++top] = left
      depth[top] = size
    }
  }
  return groups.flat()
}

const token =
  /(?:https?:\/\/|www\.)\S+|(?<![\p{L}\p{M}\p{N}_.+%'-])[\p{L}\p{M}\p{N}_.+%'-]+@[\p{L}\p{M}\p{N}.-]+|[\p{L}\p{M}\p{N}]+(?:['’‘ʼ\-‐‑][\p{L}\p{M}\p{N}]+)*/giu
export function wordStats(blocks) {
  const words = [],
    offsets = [],
    stops = [],
    sources = [],
    ends = [],
    vocab = new Set()
  let boundary = 0,
    longest = 0
  function end() {
    longest = Math.max(longest, words.length - boundary)
    while (boundary < words.length) ends[boundary++] = words.length
  }
  for (const [index, text] of blocks.entries()) {
    let last = 0
    for (const m of text.matchAll(token)) {
      const value = m[0]
      if (/\S|\n\s*\n/u.test(text.slice(last, m.index))) end()
      last = m.index + value.length
      if (value.includes('@') || /^(?:https?:\/\/|www\.)/i.test(value)) {
        end()
        continue
      }
      if (words.length >= 750000)
        throw Error('Select a shorter passage to analyze up to 750,000 words at a time.')
      const key = normalize(value.normalize('NFC'))
      words.push(key)
      vocab.add(key)
      offsets.push(m.index)
      stops.push(last)
      sources.push(index)
    }
    end()
  }
  const order = suffixes(words, ends, longest, vocab)
  const rows = frequent(words, ends, order).map(({ left, length, count }) => {
    // Find the earliest twelve examples without retaining every occurrence.
    const examples = []
    for (const i of order.subarray(left, left + count)) {
      if (examples.length === 12 && i >= examples[11]) continue
      let k = examples.length
      while (k && i < examples[k - 1]) k--
      examples.splice(k, 0, i)
      if (examples.length > 12) examples.pop()
    }
    const first = examples[0]
    // A repeated chapter can have thousands of prefixes. Send coordinates
    // and a compact label rather than a separate chapter for each result.
    const preview = words.slice(first, first + Math.min(length, 34)).join(' ')
    const clipped = length > 34 || preview.length > 200
    return {
      length,
      count,
      text: clipped ? preview.slice(0, 200) + '…' : preview,
      clipped,
      examples: examples.map((i) => ({
        block: sources[i],
        from: offsets[i],
        to: stops[i + length - 1],
      })),
    }
  })
  return { rows, words: words.length, unique: vocab.size, hasText: !!words.length }
}
