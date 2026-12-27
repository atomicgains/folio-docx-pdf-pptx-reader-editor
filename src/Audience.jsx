import React, { useState, useRef, useEffect } from 'react'
import { download } from '../mobile/files'

// Mirror only the slide and its annotations. Never capture the window or speaker notes.
export function paintSlide(root, canvas) {
  const ctx = canvas.getContext('2d')
  if (!root) return
  const blank = root.querySelector('.agBlank')
  if (blank) {
    ctx.fillStyle = blank.style.background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    return
  }
  const img = root.querySelector('.agFrame img'),
    ink = root.querySelector('.agFrame canvas')
  if (!img?.naturalWidth || !ink) {
    ctx.fillStyle = 'black'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    return
  }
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

// Use the browser's own video window. No new window permission, camera,
// remote receiver or bridge from another origin is needed.
export default function Audience({ panel, ratio, loaded, index }) {
  const active = useRef(null)
  const [show, setShow] = useState(false),
    [error, fail] = useState('')
  const supported =
    document.pictureInPictureEnabled &&
    HTMLVideoElement.prototype.requestPictureInPicture &&
    HTMLCanvasElement.prototype.captureStream
  useEffect(() => () => active.current?.dispose(), [])
  function frame() {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(Math.min(1680, ratio * 1680)))
    canvas.height = Math.max(1, Math.round(Math.min(1680, 1680 / ratio)))
    paintSlide(panel.current, canvas)
    return canvas
  }
  async function toggle() {
    if (active.current) {
      active.current.dispose()
      setShow(false)
      return
    }
    fail('')
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    let stream,
      timer,
      done = false
    function dispose() {
      if (done) return
      done = true
      clearInterval(timer)
      if (document.pictureInPictureElement === video) document.exitPictureInPicture().catch(() => {})
      stream?.getTracks().forEach((t) => t.stop())
      video.pause()
      video.srcObject = null
      active.current = null
    }
    active.current = { dispose }
    try {
      const canvas = frame()
      stream = canvas.captureStream(15)
      video.srcObject = stream
      timer = setInterval(() => paintSlide(panel.current, canvas), 70)
      video.onleavepictureinpicture = () => {
        if (!done) {
          dispose()
          setShow(false)
        }
      }
      video.onpause = () => {
        if (!done && document.pictureInPictureElement === video)
          video.play().catch(() => {
            dispose()
            setShow(false)
          })
      }
      await video.play()
      if (done) return
      await video.requestPictureInPicture()
      if (done) {
        if (document.pictureInPictureElement === video) document.exitPictureInPicture().catch(() => {})
        return
      }
      setShow(true)
    } catch {
      if (!done) {
        dispose()
        setShow(false)
        fail('This device could not open a floating slide window.')
      }
    }
  }
  function snapshot() {
    fail('')
    frame().toBlob((blob) => {
      if (blob) download(new File([blob], 'Slide-' + (index + 1) + '.png', { type: 'image/png' }))
      else fail('Unable to save this slide.')
    }, 'image/png')
  }
  return (
    <>
      {supported && (
        <button
          aria-pressed={show}
          disabled={!loaded && !show}
          onClick={toggle}
          title="Move the floating slide window to a second display"
        >
          {show ? 'Close audience view' : 'Audience view'}
        </button>
      )}
      <button disabled={!loaded} title="Save a PNG with ink and no speaker notes" onClick={snapshot}>
        Save slide with ink
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  )
}
