import { wordStats } from './wordStats.mjs'
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ result: wordStats(data) })
  } catch (e) {
    self.postMessage({ error: e.message || 'Unable to count these words.' })
  }
}
