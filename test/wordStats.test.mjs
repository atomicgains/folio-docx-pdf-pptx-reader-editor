import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wordStats } from '../src/wordStats.mjs'
import { groupRows, copyTable } from '../src/phrases.mjs'

function lists(text) {
  return groupRows(wordStats(text).rows, '', false, true)
}
test('keeps just repeated words and contiguous phrases, including all lengths above four', () => {
  const text = ['Keep an eye on the tide. Keep an eye on the tide!', 'Keep an eye on the coast.']
  const groups = lists(text)
  assert.deepEqual(
    groups.map((g) => g.length),
    [6, 5, 4, 6]
  )
  const counts = Object.fromEntries(groups.flat().map((r) => [r.text, r.count]))
  assert.equal(counts['keep an eye on the tide'], 2)
  assert.equal(counts['an eye on the'], 3)
  assert.equal(counts['on the'], 3)
  assert.ok(!counts['the coast'] && !counts.coast && !counts['tide keep'])
  assert.equal(groups[3][0].text, 'keep an eye on the')
  assert.deepEqual(lists(['a b c d e']), [[], [], [], []])
  assert.deepEqual(lists([]), [[], [], [], []])
  assert.deepEqual(
    lists(['Blue', 'blue']).map((g) => g.length),
    [1, 0, 0, 0]
  )
  assert.match(copyTable(groups), /6\tkeep an eye on the tide\t2/)
})
test('offsets preserve formatting, apostrophes, accents, and original text for previews', () => {
  const input = [
    "Hi! Don’t re‑write CAFÉ. Don't re-write cafe\u0301. https://test.test/hello user@site.com",
  ]
  const r = wordStats(input)
  assert.equal(r.words, 7)
  const hit = r.rows.find((x) => x.length === 3)
  assert.equal(hit.text, "don't re-write café")
  assert.deepEqual(
    hit.examples.map((x) => input[x.block].slice(x.from, x.to)),
    ['Don’t re‑write CAFÉ', "Don't re-write cafe\u0301"]
  )
  assert.equal(lists(['red, blue red, blue'])[1].length, 0)
  assert.equal(lists(['red blue', 'red blue'])[1][0].count, 2)
  assert.equal(lists(['red blue', 'red blue'])[2].length, 0)
})
test('no phrase-length ceiling, all overlapping uses counted and only twelve previews kept', () => {
  const repeated = lists(['a '.repeat(4000)])
  assert.equal(repeated[0][0].count, 4000)
  assert.equal(repeated[2][0].count, 3998)
  assert.equal(repeated[3].length, 100)
  assert.equal(repeated[3][0].count, 3997)
  assert.equal(repeated[3][99].length, 103)
  assert.equal(repeated[3][0].examples.length, 12)
  assert.equal(repeated[0][0].examples[0].from, 0)
  assert.equal(repeated[3][99].examples[0].to, 205)
})
test('100 entries per bucket even when the highest count appears at the end', () => {
  const blocks = Array.from(
    { length: 140 },
    (_, i) => 'aa' + i + ' bb' + i + ' cc' + i + ' dd' + i + ' ee' + i
  )
  const report = lists([...blocks, ...blocks, ...Array(12).fill(blocks[139])])
  assert.deepEqual(
    report.map((g) => g.length),
    [100, 100, 100, 100]
  )
  for (const g of report) {
    assert.equal(g[0].count, 14)
    assert.equal(g.at(-1).count, 2)
    assert.equal(new Set(g.map((r) => r.text)).size, 100)
  }
})
test('prefix index agrees with exhaustive enumeration across varied short passages', () => {
  let seed = 17
  function random(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % n
  }
  for (let round = 0; round < 350; round++) {
    const blocks = Array.from({ length: 1 + random(8) }, () =>
      Array.from({ length: 1 + random(20) }, () => 'abcde'[random(5)])
    )
    const counts = new Map()
    for (const block of blocks)
      for (let i = 0; i < block.length; i++)
        for (let j = i + 1; j <= block.length; j++) {
          const phrase = block.slice(i, j).join(' ')
          counts.set(phrase, 1 + (counts.get(phrase) || 0))
        }
    const result = lists(blocks.map((b) => b.join(' ')))
    for (let i = 0; i < 4; i++) {
      const expected = [...counts.entries()]
        .filter(([k, n]) => n >= 2 && Math.min(4, k.split(' ').length) === i + 1)
        .sort(([k, n], [s, m]) => m - n || s.length - k.length || (k < s ? -1 : 1))
        .slice(0, 100)
      assert.deepEqual(
        result[i].map((r) => [r.text, r.count]),
        expected
      )
    }
  }
})
