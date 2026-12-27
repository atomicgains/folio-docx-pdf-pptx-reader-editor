// Use a bounded LCS for short sequences. Large sections anchor at unique lines,
// then compare the gaps independently. A dense edit falls back to a single block
// rather than allocating a quadratic table for an untrusted document.
export function align(a, b) {
  const pairs = []
  function visit(i, end, j, stop, depth) {
    while (i < end && j < stop && a[i] === b[j]) pairs.push([i++, j++])
    const last = end
    while (i < end && j < stop && a[end - 1] === b[stop - 1]) {
      end--
      stop--
    }
    const m = end - i,
      n = stop - j
    if (m && n && m * n <= 400000) {
      const stride = n + 1,
        d = new Uint32Array((m + 1) * stride)
      for (let x = m - 1; x >= 0; x--)
        for (let y = n - 1; y >= 0; y--) {
          const t = x * stride + y
          d[t] = a[i + x] === b[j + y] ? 1 + d[t + stride + 1] : Math.max(d[t + 1], d[t + stride])
        }
      for (let x = 0, y = 0; x < m && y < n;) {
        const t = x * stride + y
        if (a[i + x] === b[j + y]) pairs.push([i + x++, j + y++])
        else if (d[t + stride] >= d[t + 1]) x++
        else y++
      }
    } else if (m && n && depth < 5) {
      const unique = new Map()
      for (let y = j; y < stop; y++) unique.set(b[y], unique.has(b[y]) ? -1 : y)
      let x0 = i,
        y0 = j
      for (let x = i; x < end; x++) {
        const y = unique.get(a[x])
        if (y >= y0) {
          visit(x0, x, y0, y, depth + 1)
          pairs.push([x, y])
          x0 = x + 1
          y0 = y + 1
        }
      }
      if (x0 > i) visit(x0, end, y0, stop, depth + 1)
    }
    for (let x = end; x < last; x++) pairs.push([x, stop + x - end])
  }
  visit(0, a.length, 0, b.length, 0)
  let i = 0,
    j = 0
  const changes = []
  for (const [x, y] of [...pairs, [a.length, b.length]]) {
    if (x !== i || y !== j) changes.push({ i, j, old: a.slice(i, x), next: b.slice(j, y) })
    i = x + 1
    j = y + 1
  }
  return changes
}
export function wordDiff(a, b) {
  const tokenize = (s) => s.match(/[\p{L}\p{M}\p{N}]+|\s+|[^\p{L}\p{M}\p{N}\s]/gu) || []
  if (a.length + b.length > 12000)
    return [
      ['del', a],
      ['ins', b],
    ]
  const before = tokenize(a),
    after = tokenize(b)
  const parts = []
  let i = 0
  for (const c of align(before, after)) {
    if (c.i > i) parts.push(['same', before.slice(i, c.i).join('')])
    if (c.old.length) parts.push(['del', c.old.join('')])
    if (c.next.length) parts.push(['ins', c.next.join('')])
    i = c.i + c.old.length
  }
  if (i < before.length) parts.push(['same', before.slice(i).join('')])
  return parts
}
export function reference({ author, title, year, where, url }, style) {
  const who = author.trim(),
    name = title.trim(),
    date = year.trim(),
    place = where.trim(),
    link = url.trim()
  const last = who.includes(',') ? who.split(',')[0] : who.split(/\s+/).at(-1)
  const tag = last || name
  const end = (s) => (s && !/[.?!]$/.test(s) ? s + '.' : s)
  const join = (xs) => xs.filter(Boolean).join(' ')
  const formatted =
    who && !who.includes(',') && who.includes(' ')
      ? last + ', ' + who.slice(0, -last.length).trim()
      : who
  const apaName = formatted.replace(
    /, (.+)$/,
    (_, first) =>
      ', ' +
      first
        .split(/\s+/)
        .map((w) => Array.from(w)[0] + '.')
        .join(' ')
  )
  if (style === 'MLA')
    return {
      cite: '(' + tag + ')',
      entry: join([end(formatted), end(name), end([place, date].filter(Boolean).join(', ')), link]),
    }
  if (style === 'Chicago')
    return {
      cite: '(' + tag + ' ' + (date || 'n.d.') + ')',
      entry: join([end(formatted), end(date || 'n.d.'), end(name), end(place), link]),
    }
  return {
    cite: '(' + tag + ', ' + (date || 'n.d.') + ')',
    entry: join([end(apaName), '(' + (date || 'n.d.') + ').', end(name), end(place), link]),
  }
}
export function transform(text, kind) {
  switch (kind) {
    case 'Uppercase':
      return text.toUpperCase()
    case 'Lowercase':
      return text.toLowerCase()
    case 'Title case':
      return text.toLowerCase().replace(/(^|[\s([{“"\/-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase())
    case 'Sentence case':
      return text
        .toLowerCase()
        .replace(/(^|[.!?]\s+|\n)([^\p{L}]*)(\p{L})/gu, (_, a, b, c) => a + b + c.toUpperCase())
    case 'Clean spacing':
      return text
        .split('\n')
        .map((l) => l.trim().replace(/[ \t]+/g, ' '))
        .join('\n')
    case 'Remove duplicate lines':
      return [...new Set(text.split('\n'))].join('\n')
    case 'Sort A to Z':
    case 'Sort Z to A': {
      const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
      return text
        .split('\n')
        .sort((a, b) => (kind === 'Sort Z to A' ? collator.compare(b, a) : collator.compare(a, b)))
        .join('\n')
    }
    default:
      return text
  }
}
