import { useCallback, useEffect, useRef, useState } from 'react'

export default function useAnswerRecorder() {
  const current = useRef(null)
  const [error, setError] = useState('')
  const [isRecording, setIsRecording] = useState(false)

  const stop = useCallback(() => {
    const recording = current.current
    current.current = null
    setIsRecording(false)
    if (!recording) return Promise.resolve(null)
    if (recording.recorder.state !== 'inactive') recording.recorder.stop()
    return recording.result
  }, [])

  const reset = useCallback(() => {
    void stop()
    current.current = null
    setIsRecording(false)
    setError('')
  }, [stop])

  const start = useCallback((stream) => {
    if (current.current) return
    const tracks = stream?.getAudioTracks().filter((track) => track.readyState === 'live')
    if (!tracks?.length) return
    try {
      const recorder = new MediaRecorder(new MediaStream(tracks))
      const chunks = []
      const result = new Promise((resolve) => {
        recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data) }
        recorder.onstop = () => {
          setIsRecording(false)
          resolve(chunks.length ? new Blob(chunks, { type: recorder.mimeType }) : null)
        }
        recorder.onerror = () => {
          setIsRecording(false)
          setError('Audio recording failed. You can still submit the transcript.')
          resolve(null)
        }
      })
      recorder.start(500)
      current.current = { recorder, result }
      setIsRecording(true)
      setError('')
    } catch {
      setIsRecording(false)
      setError('Audio recording is unavailable in this browser. You can still submit the transcript.')
    }
  }, [])

  useEffect(() => () => { void stop(); current.current = null }, [stop])

  return { start, stop, reset, error, isRecording }
}
