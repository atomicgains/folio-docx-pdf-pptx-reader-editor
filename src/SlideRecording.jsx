import React, { useState, useEffect, useRef } from 'react'
import { download } from '../mobile/files'

// Capture exactly one canvas. Never request desktop capture, camera, microphone
// or speaker notes. Stop and release every track on exit, error or the size cap.
function recordingType() {
  if (!window.MediaRecorder?.isTypeSupported || !HTMLCanvasElement.prototype.captureStream) return ''
  return (
    ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) ||
    ''
  )
}
export default function SlideRecording({ panel, ratio, loaded, onState }) {
  const [type] = useState(recordingType)
  const session = useRef(null)
  const [active, setActive] = useState(false),
    [error, fail] = useState(''),
    [file, save] = useState(null)
  useEffect(
    () => () => {
      session.current?.dispose()
      session.current = null
    },
    []
  )
  if (!type) return null
  function begin() {
    if (session.current || !loaded) return
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(64, Math.round(Math.min(1280, ratio * 1280) / 2) * 2)
    canvas.height = Math.max(64, Math.round(Math.min(1280, 1280 / ratio) / 2) * 2)
    const ctx = canvas.getContext('2d')
    let timer,
      stream,
      recorder,
      bytes = 0,
      closed = false
    const chunks = []
    function dispose() {
      if (closed) return
      closed = true
      clearInterval(timer)
      if (recorder?.state === 'recording') recorder.stop()
      stream?.getTracks().forEach((t) => t.stop())
      canvas.width = canvas.height = 1
    }
    function done(message) {
      dispose()
      session.current = null
      setActive(false)
      onState(false)
      if (message) fail(message)
    }
    function paint() {
      const root = panel.current
      if (!root || closed) return
      const blank = root.querySelector('.agBlank')
      if (blank) {
        ctx.fillStyle = blank.style.background
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        return
      }
      const img = root.querySelector('.agFrame img'),
        ink = root.querySelector('.agFrame canvas')
      if (!img?.naturalWidth || !ink) return
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      ctx.drawImage(ink, 0, 0, canvas.width, canvas.height)
      const pointer = root.querySelector('.agDot')
      if (pointer && !pointer.hidden && pointer.style.display === 'block') {
        ctx.beginPath()
        ctx.arc(
          (parseFloat(pointer.style.left) * canvas.width) / 100,
          (parseFloat(pointer.style.top) * canvas.height) / 100,
          7,
          0,
          Math.PI * 2
        )
        ctx.fillStyle = 'red'
        ctx.fill()
        ctx.strokeStyle = 'white'
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }
    try {
      fail('')
      stream = canvas.captureStream(12)
      recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 1800000 })
      recorder.ondataavailable = (e) => {
        if (!closed && e.data.size) {
          chunks.push(e.data)
          bytes += e.data.size
          if (bytes > (__MOBILE__ ? 24 : 96) * 1024 * 1024 && recorder.state === 'recording') {
            fail('The recording reached the size limit. Save this part before starting another.')
            recorder.stop()
          }
        }
      }
      recorder.onerror = () => {
        if (!closed) done('This device could not record the slide canvas.')
      }
      recorder.onstop = () => {
        if (closed) return
        if (!bytes) {
          done('The recording was empty. Try a longer recording.')
          return
        }
        const mime = type.split(';')[0]
        save(new File(chunks, 'Presentation.' + mime.split('/')[1], { type: mime }))
        done()
      }
      recorder.start(1000)
      paint()
      timer = setInterval(paint, 85)
      session.current = {
        dispose,
        stop() {
          if (recorder.state === 'recording') recorder.stop()
        },
      }
      setActive(true)
      onState(true)
    } catch {
      done('The local video encoder is unavailable.')
    }
  }
  return (
    <>
      {active ? (
        <button className="agRec" onClick={() => session.current?.stop()}>
          Stop recording
        </button>
      ) : file ? (
        <>
          <button onClick={() => download(file)}>Save video</button>
          <button
            onClick={() => {
              save(null)
              fail('')
            }}
          >
            New recording
          </button>
        </>
      ) : (
        <button
          disabled={!loaded}
          onClick={begin}
          title="Record the slides and ink without audio or notes"
        >
          Record slides
        </button>
      )}
      {error && <span role="alert">{error}</span>}
    </>
  )
}
