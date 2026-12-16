import { useEffect, useState } from 'react'

export default function useAudioLevel(streamRef, streamRev, active) {
  const [level, setLevel] = useState(0)

  useEffect(() => {
    const stream = streamRef.current
    const audioTracks = stream?.getAudioTracks().filter((t) => t.readyState === 'live')
    if (!active || !audioTracks?.length) {
      setLevel(0)
      return
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    let ctx
    let timer
    try {
      ctx = new AudioCtx()
      const source = ctx.createMediaStreamSource(new MediaStream(audioTracks))
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const buf = new Uint8Array(analyser.frequencyBinCount)
      timer = setInterval(() => {
        analyser.getByteTimeDomainData(buf)
        let sum = 0
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128
          sum += v * v
        }
        const rms = Math.sqrt(sum / buf.length)
        setLevel(Math.min(1, rms * 4.5))
      }, 75)
    } catch {
      setLevel(0)
    }
    return () => {
      if (timer) clearInterval(timer)
      ctx?.close?.().catch(() => {})
      setLevel(0)
    }
  }, [streamRef, streamRev, active])

  return level
}
