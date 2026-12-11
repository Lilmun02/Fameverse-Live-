import React, { useEffect, useRef, useState } from 'react'

export default function PrivateGiftPreview({ preview, close }) {
  const video = useRef(null)
  const audio = useRef(null)
  const [failure, setFailure] = useState('')
  const playing = useRef(0)
  const { plan } = preview

  useEffect(() => () => { playing.current++ }, [])

  function stop() {
    playing.current++
    video.current?.pause()
    audio.current?.pause()
  }

  async function play() {
    stop()
    const ticket = playing.current
    const player = video.current
    const track = audio.current
    setFailure('')
    player.currentTime = 0
    if (track) track.currentTime = 0
    player.muted = !plan.embeddedAudio
    try {
      await Promise.all([player.play(), track?.play()])
    } catch {
      if (ticket !== playing.current) return
      stop()
      setFailure('This browser could not play the preview. Check the source format and try again.')
    }
  }

  function tick() {
    const elapsed = video.current.currentTime
    if (elapsed * 1000 >= plan.durationMs) stop()
    else if (audio.current) {
      if (elapsed * 1000 >= plan.audioEndMs) audio.current.pause()
      else if (!audio.current.paused && Math.abs(audio.current.currentTime - elapsed) > 0.2) {
        audio.current.currentTime = elapsed
      }
    }
  }

  return <section aria-label="Private gift preview">
    <h3>Private preview</h3>
    {preview.thumbnail && <img src={preview.thumbnail} alt="Gift thumbnail" width="80" />}
    <video ref={video} src={preview.video} playsInline preload="metadata" width="240" onTimeUpdate={tick}
      onPause={() => audio.current?.pause()} onEnded={stop} onWaiting={() => audio.current?.pause()}
      onPlaying={() => {
        const track = audio.current
        if (!track?.paused || !playing.current || video.current.currentTime * 1000 >= plan.audioEndMs) return
        track.currentTime = video.current.currentTime
        track.play().catch(() => {
          stop()
          setFailure('The audio track could not resume.')
        })
      }} />
    {preview.audio && <audio ref={audio} src={preview.audio} preload="metadata" />}
    {failure && <p role="alert">{failure}</p>}
    <p>Playback target: {plan.durationMs} ms. Browser preview does not replace Android and iPhone acceptance.</p>
    <button type="button" onClick={play}>Play preview</button>
    <button type="button" onClick={stop}>Stop preview</button>
    <button type="button" onClick={() => { stop(); close() }}>Close preview</button>
  </section>
}
