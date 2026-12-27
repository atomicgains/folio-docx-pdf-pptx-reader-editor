// Use elapsed time, not interval counts. Repeated visits add to the same slide.
export function timings(list, start, now) {
  let at = start,
    last = now,
    paused = false
  const ms = list.map(() => 0),
    visits = list.map((_, i) => Number(i === start))
  function sync(t) {
    if (!paused) ms[at] += Math.max(0, t - last)
    last = t
  }
  return {
    move(to, t) {
      sync(t)
      if (to !== at) {
        at = to
        visits[to]++
      }
    },
    pause(hold, t) {
      sync(t)
      paused = hold
    },
    reset(t) {
      last = t
      ms.fill(0)
      visits.fill(0)
      visits[at] = 1
      paused = true
    },
    read(t) {
      sync(t)
      return {
        total: ms.reduce((a, b) => a + b, 0),
        current: ms[at],
        rows: list.map((n, i) => ({ slide: n + 1, ms: ms[i], visits: visits[i] })),
      }
    },
  }
}
export function rehearsalText({ total, rows }) {
  return [
    'Rehearsal time: ' + (total / 1000).toFixed(1) + ' seconds',
    'Slide\tSeconds\tVisits',
    ...rows.map((r) => [r.slide, (r.ms / 1000).toFixed(1), r.visits].join('\t')),
  ].join('\r\n')
}
