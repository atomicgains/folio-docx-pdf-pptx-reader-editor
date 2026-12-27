import React, { useEffect, useRef, useState } from 'react'
import { Play, Pause, Square } from 'lucide-react'

// Some browser voices upload speech requests. Only offer installed voices that
// explicitly identify as local. Stop playback before releasing a document.
export default function Reading({ text }) {
  const synth = window.speechSynthesis
  const [voices, setVoices] = useState([]),
    [voice, setVoice] = useState(''),
    [rate, setRate] = useState('1')
  const [status, setStatus] = useState(''),
    [index, setIndex] = useState(-1),
    [paused, pause] = useState(false)
  const active = useRef(null)
  const [parts] = useState(
    () => text.match(/[^\n]{1,180}(?:\s|$)|[^\n]{1,180}/gu)?.filter((s) => s.trim()) || []
  )
  useEffect(() => {
    if (!synth) return
    const update = () => setVoices(synth.getVoices().filter((v) => v.localService === true))
    update()
    synth.addEventListener('voiceschanged', update)
    return () => {
      synth.removeEventListener('voiceschanged', update)
      if (active.current) {
        active.current = null
        synth.cancel()
      }
    }
  }, [synth])
  function stop() {
    if (active.current) {
      active.current = null
      synth.cancel()
    }
    setIndex(-1)
    pause(false)
  }
  function play(i) {
    if (i >= parts.length) {
      stop()
      return
    }
    const installed =
      voices.find((v) => v.voiceURI === voice) ||
      voices.find((v) => v.lang.startsWith('en')) ||
      voices[0]
    if (!installed?.localService) return
    const line = new SpeechSynthesisUtterance(parts[i])
    line.voice = installed
    line.lang = installed.lang
    line.rate = Number(rate)
    line.onend = () => {
      if (active.current === line) play(i + 1)
    }
    line.onerror = () => {
      if (active.current === line) {
        stop()
        setStatus('This voice is unavailable. Try a different installed voice.')
      }
    }
    active.current = line
    setIndex(i)
    setStatus('')
    synth.speak(line)
  }
  if (!parts.length) return <p>No readable text found.</p>
  if (!voices.length)
    return (
      <p>No offline voices found. Install a system voice or use a browser with local speech support.</p>
    )
  return (
    <div className="agStack">
      <div className="agRow">
        <label>
          On-device voice
          <select value={voice} disabled={index !== -1} onChange={(e) => setVoice(e.target.value)}>
            <option value="">Automatic</option>
            {voices.map((v, i) => (
              <option key={v.voiceURI + i} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </label>
        <label>
          Speed
          <select value={rate} disabled={index !== -1} onChange={(e) => setRate(e.target.value)}>
            {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="agReading">{parts[Math.max(0, index)]}</p>
      <div className="agRow">
        {index < 0 ? (
          <button type="button" className="primary" onClick={() => play(0)}>
            <Play size={16} /> Read aloud
          </button>
        ) : (
          <>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                if (paused) synth.resume()
                else synth.pause()
                pause(!paused)
              }}
            >
              {paused ? <Play size={16} /> : <Pause size={16} />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button type="button" className="secondary" onClick={stop}>
              <Square size={16} /> Stop
            </button>
            <small>
              {index + 1} / {parts.length}
            </small>
          </>
        )}
      </div>
      {status && <p role="alert">{status}</p>}
    </div>
  )
}
