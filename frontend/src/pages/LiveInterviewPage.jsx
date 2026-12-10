import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Mic, MicOff, Video, VideoOff, Play, ArrowRight, Timer, Keyboard,
  Volume2, VolumeX, Loader2, AlertCircle, CheckCircle2, ListChecks, MessageSquareText, Sparkles,
  RotateCcw, Home as HomeIcon, Gauge, FlipHorizontal2,
} from 'lucide-react'
import { scoreTone, formatTimecode, formatDuration } from '../utils'
import { apiUrl } from '../api'
import {
  getLiveDatasetInfo, startLiveSession, submitLiveAnswer,
  finishLiveSession, abandonLiveSession, saveLiveAudio,
  transcribeLiveAudio, fetchQuestionTts,
} from '../api/live'
import { preferredLanguage } from '../language'
import useAnswerRecorder from '../components/live/useAnswerRecorder'
import useSpeechRecognition from '../components/live/useSpeechRecognition'
import ScoreRing from '../components/ScoreRing'
import MetricCard from '../components/MetricCard'
import EmptyState from '../components/EmptyState'

const QUESTION_SECONDS = 120

/* ------------------------------ Setup screen ----------------------------- */

function DevicePill({ ok, icon: Icon, label, detail }) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl border" style={{ borderColor: 'var(--border-2)', background: 'var(--surface-2)' }}>
      <span
        className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 border"
        style={{ background: ok ? 'var(--success-bg)' : 'var(--error-bg)', borderColor: 'transparent', color: ok ? 'var(--success)' : 'var(--error)' }}
      >
        <Icon size={16} />
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-[var(--text)]">{label}</p>
        <p className="text-[11.5px] text-[var(--text-3)] truncate">{detail}</p>
      </div>
      <span className={`ml-auto badge ${ok ? 'badge-green' : 'badge-red'}`}>{ok ? 'Ready' : 'Blocked'}</span>
    </div>
  )
}

function MediaControlBar({ camEnabled, micEnabled, mirrored, camDisabled, micDisabled, onToggleCam, onToggleMic, onToggleMirror }) {
  return (
    <div
      className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-2.5 py-2 rounded-full border"
      style={{
        background: 'rgba(10, 6, 8, .78)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        borderColor: 'rgba(255, 255, 255, .14)',
        boxShadow: '0 10px 28px rgba(0, 0, 0, .55)',
      }}
      role="toolbar"
      aria-label="Camera and microphone controls"
    >
      <button
        type="button"
        onClick={onToggleCam}
        disabled={camDisabled}
        aria-pressed={!camEnabled}
        aria-label={camEnabled ? 'Turn off camera' : 'Turn on camera'}
        title={camEnabled ? 'Turn off camera' : 'Turn on camera'}
        className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full text-[12.5px] font-semibold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
          camEnabled
            ? 'bg-white/10 text-[#f6efe6] hover:bg-white/20'
            : 'bg-[#ef6a5f] text-[#1a0705] hover:brightness-105'
        }`}
      >
        {camEnabled ? <Video size={15} aria-hidden /> : <VideoOff size={15} aria-hidden />}
        <span>{camEnabled ? 'Cam on' : 'Cam off'}</span>
      </button>

      <button
        type="button"
        onClick={onToggleMic}
        disabled={micDisabled}
        aria-pressed={!micEnabled}
        aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
        title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
        className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full text-[12.5px] font-semibold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
          micEnabled
            ? 'bg-white/10 text-[#f6efe6] hover:bg-white/20'
            : 'bg-[#ef6a5f] text-[#1a0705] hover:brightness-105'
        }`}
      >
        {micEnabled ? <Mic size={15} aria-hidden /> : <MicOff size={15} aria-hidden />}
        <span>{micEnabled ? 'Mic on' : 'Muted'}</span>
      </button>

      <button
        type="button"
        onClick={onToggleMirror}
        disabled={!camEnabled || camDisabled}
        aria-pressed={mirrored}
        aria-label={mirrored ? 'Disable mirror preview' : 'Enable mirror preview'}
        title={mirrored ? 'Mirrored view (click to flip)' : 'Unmirrored view (click to mirror)'}
        className={`inline-flex items-center justify-center w-10 h-10 rounded-full transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
          mirrored
            ? 'bg-[var(--accent-bg)] text-[#f6efe6] border border-[var(--accent)]/50 hover:bg-[var(--accent)]/30'
            : 'bg-white/10 text-[#d6c9bc] hover:bg-white/20'
        }`}
      >
        <FlipHorizontal2 size={15} aria-hidden />
      </button>
    </div>
  )
}

function SetupScreen({ dataset, language, onLanguageChange, onStart, starting, error }) {
  const [totalQuestions, setTotalQuestions] = useState(6)
  const [categories, setCategories] = useState([])
  const [difficulty, setDifficulty] = useState('')
  const [answerSeconds, setAnswerSeconds] = useState(QUESTION_SECONDS)
  const [recordAudio, setRecordAudio] = useState(true)
  const [camEnabled, setCamEnabled] = useState(true)
  const [micEnabled, setMicEnabled] = useState(true)
  const [mirrored, setMirrored] = useState(true)
  const datasetCategories = Array.isArray(dataset?.categories) ? dataset.categories : []
  const selected = categories.filter((category) => datasetCategories.includes(category))
  const filters = Array.isArray(dataset?.filters) ? dataset.filters : []
  const available = filters.filter((q) => (!selected.length || selected.includes(q.category))
    && (!difficulty || q.difficulty.toLowerCase() === difficulty.toLowerCase())).length
  const maxQuestions = Math.min(40, available)
  const count = Math.min(totalQuestions, maxQuestions)

  const [camState, setCamState] = useState('idle') // idle | ok | missing | denied
  const [micState, setMicState] = useState('idle') // idle | ok | missing | denied
  const [mediaHint, setMediaHint] = useState('')
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  // When Start is pressed the probe stream is handed to the interview page so
  // the whole session uses exactly ONE camera stream (no second getUserMedia).
  const transferredRef = useRef(false)

  const probe = useCallback(async (signal) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamState('denied')
      setMicState('denied')
      setMediaHint('Your browser or embedded view does not allow camera/microphone access. Open this page in Chrome/Edge over HTTPS, or use Type mode.')
      return
    }
    // Stop any previous partial stream before re-probing
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCamState('idle')
    setMicState('idle')
    setMediaHint('')

    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      if (signal?.aborted) { s.getTracks().forEach((track) => track.stop()); return }
      streamRef.current = s
      if (videoRef.current) {
        videoRef.current.srcObject = s
        videoRef.current.play?.().catch(() => {})
      }
      setCamState('ok')
      setMicState('ok')
      return
    } catch {
      // Try microphone and camera independently so users without a webcam
      // (or with only one device permitted) still get full working hardware.
      let gotMic = false
      let gotCam = false
      let camErrName = ''
      let micErrName = ''
      const combined = new MediaStream()
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (signal?.aborted) { audioOnly.getTracks().forEach((t) => t.stop()); return }
        audioOnly.getAudioTracks().forEach((t) => combined.addTrack(t))
        gotMic = true
      } catch (e) {
        micErrName = e?.name || ''
      }

      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({ video: true })
        if (signal?.aborted) { videoOnly.getTracks().forEach((t) => t.stop()); return }
        videoOnly.getVideoTracks().forEach((t) => combined.addTrack(t))
        gotCam = true
      } catch (e) {
        camErrName = e?.name || ''
      }

      if (combined.getTracks().length > 0) {
        streamRef.current = combined
        if (gotCam && videoRef.current) {
          videoRef.current.srcObject = combined
          videoRef.current.play?.().catch(() => {})
        }
      }

      const camMissing = camErrName === 'NotFoundError' || camErrName === 'DevicesNotFoundError' || camErrName === 'OverconstrainedError'
      const micMissing = micErrName === 'NotFoundError' || micErrName === 'DevicesNotFoundError' || micErrName === 'OverconstrainedError'
      setCamState(gotCam ? 'ok' : camMissing ? 'missing' : 'denied')
      setMicState(gotMic ? 'ok' : micMissing ? 'missing' : 'denied')

      if (!gotCam) {
        if (camMissing && gotMic) {
          setMediaHint('Your microphone is ready — you can run the full voice interview without video.')
        } else if (camMissing) {
          setMediaHint('No camera or microphone was detected on this device. Connect a device or use Type mode.')
        } else if (camErrName === 'NotAllowedError' || camErrName === 'PermissionDeniedError') {
          setMediaHint(
            gotMic
              ? 'Camera permission is blocked. Your microphone is ready, or allow camera access in browser settings and click Retry.'
              : 'Browser blocked permission. Click the camera/lock icon in your browser address bar to Allow, then click Retry.'
          )
        } else {
          setMediaHint('Camera is unavailable or in use by another app. Close other video apps and click Retry.')
        }
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    probe(controller.signal)
    return () => {
      controller.abort()
      if (!transferredRef.current) streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [probe])

  // Sync setup cam/mic toggles onto live tracks immediately
  useEffect(() => {
    streamRef.current?.getVideoTracks().forEach((t) => { t.enabled = camEnabled })
  }, [camEnabled, camState])

  useEffect(() => {
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = micEnabled })
  }, [micEnabled, micState])

  const questions = dataset?.total_questions ?? 0

  return (
    <div className="grid lg:grid-cols-5 gap-5 items-stretch anim-fade-up">
      <div className="lg:col-span-3 panel-focus p-5 sm:p-7 relative overflow-hidden">
        <span className="glow-burgundy -top-20 -right-16 w-64 h-64 opacity-60" aria-hidden />
        <p className="kicker mb-2">Live Session</p>
        <h1 className="display text-[28px] sm:text-[36px] text-[var(--text)]">
          Live AI Interview<span className="text-[var(--accent)]">.</span>
        </h1>
        <p className="text-[13.5px] text-[var(--text-2)] mt-3 leading-relaxed max-w-md">
          Answer real dataset questions with your microphone. Each spoken answer is transcribed
          and recorded — after the final question, all answers are evaluated together into a
          full performance report.
        </p>

        <div className="relative mt-6 rounded-xl overflow-hidden border bg-black aspect-video" style={{ borderColor: 'var(--border-2)' }}>
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className={`w-full h-full object-cover transition-opacity duration-200 ${mirrored ? '-scale-x-100' : ''} ${camEnabled && camState === 'ok' ? 'opacity-100' : 'opacity-0'}`}
            aria-label="Camera preview"
          />
          {(!camEnabled || camState === 'denied' || camState === 'missing') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 text-center p-6 bg-[#0b0709]">
              <span className="w-12 h-12 rounded-2xl flex items-center justify-center border border-white/10 bg-white/5 text-[#d6c9bc]">
                <VideoOff size={22} aria-hidden />
              </span>
              <p className="text-[13.5px] font-semibold text-[#f6efe6]">
                {camState === 'missing' ? 'No camera detected' : camState === 'denied' ? 'Camera access blocked' : 'Camera is off'}
              </p>
              <p className="text-[12px] text-[#d6c9bc]/80 max-w-sm leading-relaxed">
                {camState === 'missing' || camState === 'denied'
                  ? (mediaHint || 'You can still continue with microphone or typed answers.')
                  : 'Turn your camera back on anytime before or during the interview.'}
              </p>
              {(camState === 'denied' || camState === 'missing') && (
                <button
                  type="button"
                  onClick={() => probe()}
                  className="btn btn-secondary btn-sm mt-1"
                >
                  <RotateCcw size={13} aria-hidden /> {camState === 'missing' ? 'Re-check devices' : 'Retry Camera & Mic'}
                </button>
              )}
            </div>
          )}
          <MediaControlBar
            camEnabled={camEnabled && camState === 'ok'}
            micEnabled={micEnabled && micState === 'ok'}
            mirrored={mirrored}
            camDisabled={camState === 'denied' || camState === 'missing'}
            micDisabled={micState === 'denied' || micState === 'missing'}
            onToggleCam={() => setCamEnabled((v) => !v)}
            onToggleMic={() => setMicEnabled((v) => !v)}
            onToggleMirror={() => setMirrored((v) => !v)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span className={`badge ${camState === 'denied' ? 'badge-red' : camState === 'missing' ? 'badge-gray' : !camEnabled ? 'badge-gray' : camState === 'ok' ? 'badge-green' : 'badge-gray'}`}>
            {camEnabled && camState === 'ok' ? <Video size={11} aria-hidden /> : <VideoOff size={11} aria-hidden />}
            {camState === 'missing' ? 'No camera' : camState === 'denied' ? 'Camera blocked' : !camEnabled ? 'Camera off' : camState === 'ok' ? 'Camera ready' : 'Checking camera…'}
          </span>
          <span className={`badge ${micState === 'denied' ? 'badge-red' : micState === 'missing' ? 'badge-gray' : !micEnabled ? 'badge-amber' : micState === 'ok' ? 'badge-green' : 'badge-gray'}`}>
            {micEnabled && micState === 'ok' ? <Mic size={11} aria-hidden /> : <MicOff size={11} aria-hidden />}
            {micState === 'missing' ? 'No microphone' : micState === 'denied' ? 'Microphone blocked' : !micEnabled ? 'Microphone muted' : micState === 'ok' ? 'Microphone ready' : 'Checking mic…'}
          </span>
          {(camState === 'denied' || micState === 'denied' || camState === 'missing' || micState === 'missing') && (
            <button
              type="button"
              onClick={() => probe()}
              className="badge badge-indigo cursor-pointer hover:opacity-90"
            >
              <RotateCcw size={11} aria-hidden /> Retry access
            </button>
          )}
          {camEnabled && camState === 'ok' && (
            <span className="badge badge-gray">
              <FlipHorizontal2 size={11} aria-hidden /> {mirrored ? 'Mirrored' : 'Original'}
            </span>
          )}
        </div>

        <div className="mt-6 grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="live-lang" className="field-label">Language</label>
            <select id="live-lang" value={language} onChange={(e) => onLanguageChange(e.target.value)}>
              <option value="en-US">English</option>
              <option value="vi-VN">Tiếng Việt</option>
            </select>
          </div>
          <div>
            <label htmlFor="live-diff" className="field-label">Difficulty</label>
            <select id="live-diff" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="">All levels</option>
              {['Easy', 'Medium', 'Hard'].map((level) => <option key={level}>{level}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="live-count" className="field-label">Questions</label>
            <select id="live-count" value={count} disabled={!count} onChange={(e) => setTotalQuestions(Number(e.target.value))}>
              {!count && <option value={0}>No matching questions</option>}
              {Array.from({ length: maxQuestions }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="live-time" className="field-label">Time per answer</label>
            <select id="live-time" value={answerSeconds} onChange={(e) => setAnswerSeconds(Number(e.target.value))}>
              {[15, 30, 60, 90, 120, 180, 300].map((seconds) => <option key={seconds} value={seconds}>{formatTimecode(seconds)}</option>)}
            </select>
          </div>
          <fieldset className="sm:col-span-2 pt-1">
            <div className="flex items-center justify-between gap-2 mb-2">
              <legend className="field-label !mb-0">
                Topics <span className="normal-case tracking-normal font-medium text-[var(--text-3)]">({selected.length ? `${selected.length} selected` : 'all topics'})</span>
              </legend>
              {selected.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCategories([])}
                  className="text-[11.5px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {datasetCategories.map((category) => {
                const active = selected.includes(category)
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategories(active ? selected.filter((c) => c !== category) : [...selected, category])}
                    className={`chip ${active ? 'chip-active' : ''}`}
                  >
                    {active && <CheckCircle2 size={13} className="text-[var(--accent)] shrink-0" aria-hidden />}
                    {category}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <label className="sm:col-span-2 flex items-center gap-3 p-3 rounded-xl border border-[var(--border-2)] bg-[var(--surface-2)] hover:border-[var(--border-strong)] transition-colors cursor-pointer">
            <input type="checkbox" className="w-4 h-4 shrink-0" checked={recordAudio} onChange={(e) => setRecordAudio(e.target.checked)} />
            <span className="text-[13px] font-medium text-[var(--text-2)]">
              Save microphone audio for playback in the final report
            </span>
          </label>
        </div>
      </div>

      <div className="lg:col-span-2 panel p-5 sm:p-6 flex flex-col">
        <h2 className="text-[15px] font-bold text-[var(--text)]">How it works</h2>
        <ol className="mt-4 space-y-3.5 flex-1">
          {[
            'A question from the dataset appears — read it aloud or press "Read question" to hear it.',
            { text: 'Answer with your microphone; live transcription appears as you speak.', icon: Mic },
            'Press "Finish answer" — your answer is recorded and the next question begins. Nothing is scored yet.',
            'After the final question, view your scores, feedback and any saved recordings.',
          ].map((step, i) => {
            const StepIcon = typeof step === 'object' ? step.icon : null
            const text = typeof step === 'object' ? step.text : step
            return (
              <li key={i} className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold border tabular-nums" style={{ borderColor: 'rgba(194,20,79,.35)', background: 'var(--accent-bg)', color: 'var(--accent)' }}>{i + 1}</span>
                <p className="text-[13px] text-[var(--text-2)] leading-relaxed">
                  {text}
                  {StepIcon && <StepIcon size={12} className="inline mx-1 -mt-0.5 text-[var(--accent)]" aria-hidden />}
                </p>
              </li>
            )
          })}
        </ol>

        {error && (
          <p role="alert" className="text-[12.5px] text-[var(--error)] flex items-center gap-1.5 mt-4">
            <AlertCircle size={13} aria-hidden /> {error}
          </p>
        )}

        <button
          onClick={async () => {
            transferredRef.current = true
            const started = await onStart(streamRef.current, {
              totalQuestions: count,
              categories: selected,
              difficulty,
              answerSeconds,
              language,
              recordAudio,
              initialCamEnabled: camEnabled,
              initialMicEnabled: micEnabled,
              initialMirrored: mirrored,
            })
            if (!started) transferredRef.current = false
          }}
          disabled={starting || !count}
          className="btn btn-primary btn-lg w-full justify-center mt-6"
        >
          {starting ? 'Preparing questions…' : <><Play size={16} /> Start Interview</>}
        </button>
        <p className="text-[11.5px] text-[var(--text-3)] mt-3 text-center">
          {questions > 0 ? `${questions} questions available in the dataset` : dataset ? 'No questions available' : 'Loading question dataset…'}
        </p>
      </div>
    </div>
  )
}

function useAudioLevel(streamRef, streamRev, active) {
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

/* ------------------------------ Live screen ------------------------------ */

function LiveScreen({
  session, index, question, videoRef, answerText, interim, listening, localStt, isRecording, audioLevel, elapsed,
  camError, camEnabled, micEnabled, mirrored, onToggleCam, onToggleMic, onToggleMirror,
  typedMode, onToggleTyping, onTypedChange, speechError,
  ttsState, ttsError, onReadAloud, onFinishAnswer, onSkipAudio, onEnd,
}) {
  const qNum = index + 1
  const total = session.questions.length
  const localRecordingActive = localStt && !typedMode && micEnabled && isRecording

  const micBadgeClass = !micEnabled
    ? 'badge-red'
    : typedMode
      ? 'badge-gray'
      : listening || localRecordingActive
        ? 'badge-green'
        : 'badge-gray'

  const micBadgeLabel = !micEnabled
    ? 'Mic muted'
    : typedMode
      ? 'Typing mode'
      : listening
        ? 'Listening'
        : localRecordingActive
          ? 'Recording · Local AI'
          : 'Mic ready'

  return (
    <div className="grid lg:grid-cols-5 gap-5 items-stretch anim-fade-up">
      {/* Camera + controls */}
      <div className="lg:col-span-3 panel-focus p-4 sm:p-5 flex flex-col relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="badge badge-red"><span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" /> LIVE</span>
          <span className="badge badge-gray tabular-nums"><Timer size={11} aria-hidden /> {formatTimecode(Math.max(0, session.answer_seconds - elapsed))} left</span>
          <span className={`badge ${micBadgeClass}`}>
            {!micEnabled ? <MicOff size={11} aria-hidden /> : (listening || localRecordingActive) ? <Mic size={11} aria-hidden /> : <Mic size={11} aria-hidden />}
            {micBadgeLabel}
          </span>
        </div>

        <div className="relative rounded-xl overflow-hidden border bg-black aspect-video min-h-[240px]" style={{ borderColor: 'var(--border-2)' }}>
          <video
            ref={videoRef}
            id="live-cam"
            autoPlay
            muted
            playsInline
            className={`w-full h-full object-cover transition-opacity duration-200 ${mirrored ? '-scale-x-100' : ''} ${!camError && camEnabled ? 'opacity-100' : 'opacity-0'}`}
          />
          {(camError || !camEnabled) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 text-center p-6 bg-[#0b0709]">
              <span className="w-12 h-12 rounded-2xl flex items-center justify-center border border-white/10 bg-white/5 text-[#d6c9bc]">
                <VideoOff size={22} aria-hidden />
              </span>
              <p className="text-[13.5px] font-semibold text-[#f6efe6]">
                {camError ? 'Camera unavailable' : 'Camera is off'}
              </p>
              <p className="text-[12px] text-[#d6c9bc]/75 max-w-xs">
                {camError || 'Your interview continues with audio and transcript. Click "Cam off" below to turn it back on.'}
              </p>
            </div>
          )}
          <MediaControlBar
            camEnabled={!camError && camEnabled}
            micEnabled={micEnabled}
            mirrored={mirrored}
            camDisabled={Boolean(camError)}
            micDisabled={false}
            onToggleCam={onToggleCam}
            onToggleMic={onToggleMic}
            onToggleMirror={onToggleMirror}
          />
        </div>

        {/* Transcript */}
        <div className="mt-3 rounded-xl border p-3.5 min-h-[86px]" style={{ borderColor: 'var(--border-2)', background: 'var(--surface-2)' }}>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <p className="kicker">{localStt && !typedMode ? 'Microphone capture · Local Whisper AI' : 'Live transcript'}</p>
            {!micEnabled && !typedMode && (
              <span className="text-[11px] font-semibold text-[var(--warn)]">Mic muted — unmute or switch to Type</span>
            )}
          </div>
          {typedMode ? (
            <textarea
              value={answerText}
              onChange={(e) => onTypedChange(e.target.value)}
              placeholder="Type your answer here…"
              className="w-full min-h-[64px] text-[13.5px]"
              autoFocus
            />
          ) : localStt ? (
            <div className="flex items-center gap-3.5 py-1">
              <div className="flex items-center gap-1 h-7 shrink-0" aria-hidden>
                {[0.45, 0.75, 1.0, 0.85, 0.65, 0.9, 0.5].map((weight, i) => {
                  const activeLevel = micEnabled && isRecording ? Math.max(0.18, Math.min(1, audioLevel * weight * 1.4 + 0.16)) : 0.15
                  return (
                    <span
                      key={i}
                      className="w-1 rounded-full transition-all duration-100"
                      style={{
                        height: `${Math.round(activeLevel * 24)}px`,
                        background: micEnabled && isRecording ? 'var(--accent)' : 'var(--border-strong)',
                      }}
                    />
                  )
                })}
              </div>
              <p className="text-[13px] text-[var(--text-2)] leading-relaxed">
                {micEnabled
                  ? 'Listening with local Whisper AI — speak naturally, and your answer will be transcribed automatically when you click Finish answer.'
                  : 'Microphone is muted. Unmute to continue recording or click Type to enter your answer.'}
              </p>
            </div>
          ) : (
            <p className="text-[13.5px] text-[var(--text)] leading-relaxed">
              {answerText || (
                <span className="text-[var(--text-3)]">
                  {micEnabled ? 'Start speaking…' : 'Microphone is muted.'}
                </span>
              )}
              {interim && <span className="text-[var(--text-3)]"> {interim}</span>}
            </p>
          )}
          {onSkipAudio && <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={onSkipAudio}>Submit without audio</button>}
          {speechError && (
            <p className="text-[11.5px] text-[var(--warn)] mt-2 flex items-center gap-1.5">
              <AlertCircle size={12} aria-hidden /> {speechError}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-4">
          <button type="button" onClick={() => onFinishAnswer()} className="btn btn-primary flex-1 justify-center min-w-[180px]">
            <CheckCircle2 size={16} aria-hidden /> Finish answer
          </button>
          <button type="button" onClick={onToggleTyping} className="btn btn-secondary" title="Toggle typing mode">
            <Keyboard size={15} aria-hidden /> {typedMode ? 'Speak' : 'Type'}
          </button>
          <button type="button" onClick={onEnd} className="btn btn-ghost text-[var(--error)]">End interview</button>
        </div>
      </div>

      {/* Question panel */}
      <div className="lg:col-span-2 panel p-5 sm:p-6 flex flex-col">
        <div className="flex items-center justify-between gap-3">
          <p className="kicker">Question {qNum} of {total}</p>
          <span className="badge badge-violet">{question.category}</span>
        </div>

        <blockquote className="mt-5 relative pl-4 border-l-2" style={{ borderColor: 'var(--accent)' }}>
          <p className="text-[19px] sm:text-[21px] font-bold text-[var(--text)] leading-snug" style={{ fontFamily: 'var(--font-display)' }}>
            {question.question}
          </p>
        </blockquote>
        <p className="text-[11.5px] text-[var(--text-3)] mt-2">Difficulty: {question.difficulty}</p>

        <div className="mt-4 flex flex-col items-start gap-2">
          <button
            type="button"
            onClick={onReadAloud}
            disabled={ttsState === 'loading'}
            className={`btn btn-sm ${ttsState === 'playing' ? 'btn-primary' : 'btn-secondary'}`}
          >
            {ttsState === 'loading' ? (
              <><Loader2 size={14} className="animate-spin" aria-hidden /> Loading voice…</>
            ) : ttsState === 'playing' ? (
              <><VolumeX size={14} aria-hidden /> Stop reading</>
            ) : (
              <><Volume2 size={14} aria-hidden /> Read question aloud</>
            )}
          </button>
          {ttsError && (
            <p role="alert" className="text-[11.5px] text-[var(--warn)] flex items-center gap-1.5">
              <AlertCircle size={12} aria-hidden /> {ttsError}
            </p>
          )}
        </div>

        {/* progress dots */}
        <div className="mt-auto pt-6">
          <div className="flex items-center gap-1.5">
            {session.questions.map((_, i) => (
              <span
                key={i}
                className="h-1.5 rounded-full transition-all duration-300"
                style={{
                  flex: 1,
                  background: i < qNum ? 'var(--accent)' : 'var(--surface-3)',
                  boxShadow: i < qNum ? '0 0 8px rgba(194,20,79,.5)' : 'none',
                }}
              />
            ))}
          </div>
          <p className="text-[11.5px] text-[var(--text-3)] mt-3">
            Your answer is being transcribed live — press “Finish answer” when you're done.
          </p>
        </div>
      </div>
    </div>
  )
}

/* ------------------------- Answer recorded screen ------------------------ */

/**
 * Shown between questions instead of a per-answer score: answers are only
 * recorded here — the full evaluation runs once, after the last question.
 */
function AnswerRecorded({ index, total, category, answeredCount, onNext, onEnd }) {
  const qNum = index + 1
  const isLast = qNum >= total
  return (
    <div className="max-w-3xl mx-auto anim-fade-up">
      <div className="panel-focus p-5 sm:p-7 relative overflow-hidden">
        <span className="glow-burgundy -top-20 -right-20 w-64 h-64 opacity-50" aria-hidden />
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <span
            className="w-[140px] h-[140px] rounded-full flex items-center justify-center shrink-0 border-4"
            style={{ borderColor: 'var(--success)', background: 'var(--success-bg)', color: 'var(--success)' }}
          >
            <CheckCircle2 size={56} />
          </span>
          <div className="flex-1 text-center sm:text-left">
            <p className="kicker mb-1.5">Answer {qNum} of {total} recorded</p>
            <h2 className="text-[22px] font-extrabold text-[var(--text)] tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
              {isLast ? 'All questions answered.' : 'Answer saved.'}
            </h2>
            <p className="text-[13px] text-[var(--text-2)] mt-2 leading-relaxed">
              {isLast
                ? (total === 1
                  ? 'That was the final question. Your answer will now be evaluated into your complete interview report.'
                  : `That was the final question. All ${total} answers will now be evaluated together into your complete interview report.`)
                : 'Scores are withheld until the end — after the last question, all your answers are evaluated together into one complete report.'}
            </p>
            <div className="flex flex-wrap gap-2 mt-3 justify-center sm:justify-start">
              <span className="badge badge-green"><CheckCircle2 size={11} /> {answeredCount} of {total} answers recorded</span>
              <span className="badge badge-violet">{category}</span>
            </div>
          </div>
        </div>

        {/* progress dots */}
        <div className="mt-6 flex items-center gap-1.5">
          {Array.from({ length: total }).map((_, i) => (
            <span
              key={i}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{
                flex: 1,
                background: i < qNum ? 'var(--accent)' : 'var(--surface-3)',
                boxShadow: i < qNum ? '0 0 8px rgba(194,20,79,.5)' : 'none',
              }}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-6">
          <button onClick={onNext} className="btn btn-primary btn-lg flex-1 justify-center min-w-[180px]">
            {isLast ? <>Evaluate interview <Sparkles size={15} /></> : <>Next question <ArrowRight size={15} /></>}
          </button>
          <button onClick={onEnd} className="btn btn-ghost text-[var(--error)]">End interview</button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------ Results view ----------------------------- */

function ResultsView({ report, onRestart }) {
  const tone = (s) => scoreTone(s)
  return (
    <div className="space-y-5 anim-fade-up">
      {/* Hero */}
      <div className="panel-focus p-5 sm:p-8 relative overflow-hidden">
        <span className="glow-burgundy -top-24 -right-16 w-72 h-72 opacity-60" aria-hidden />
        <div className="flex flex-col md:flex-row items-center gap-8">
          <ScoreRing score={report.overall_score} size={190} label="Overall score" />
          <div className="flex-1 min-w-0">
            <p className="kicker mb-2">Live Interview Report</p>
            <h1 className="display text-[28px] sm:text-[38px] text-[var(--text)]">Session complete<span className="text-[var(--accent)]">.</span></h1>
            <p className="text-[14px] text-[var(--text-2)] mt-3 leading-relaxed max-w-xl">{report.overall_feedback}</p>
            <div className="flex flex-wrap gap-2 mt-4">
              {report.categories.map((c) => <span key={c} className="badge badge-violet">{c}</span>)}
            </div>
          </div>
        </div>
      </div>

      {/* Dimension cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <MetricCard title="Technical Answer" value={report.technical_score} icon={ListChecks} caption="How closely answers matched the reference content" />
        <MetricCard title="Communication" value={report.communication_score} icon={MessageSquareText} caption="Structure, clarity and confident phrasing" />
        <MetricCard title="Speech Delivery" value={report.speech_score} icon={Gauge} caption="Filler words and speaking pace" />
      </div>

      {/* Speech metrics strip */}
      <div className="panel p-5">
        <h2 className="text-[15px] font-bold text-[var(--text)] mb-4">Speech metrics</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Speaking speed', value: `${report.words_per_minute ?? 0} WPM` },
            { label: 'Filler words', value: report.fillers_total ?? 0 },
            { label: 'Pauses', value: report.pauses_total ?? 0 },
            { label: 'Answer time', value: formatDuration(report.duration_s) },
          ].map((m) => (
            <div key={m.label} className="p-3.5 rounded-xl border" style={{ borderColor: 'var(--border-2)', background: 'var(--surface-2)' }}>
              <p className="kicker mb-1.5">{m.label}</p>
              <p className="text-[20px] font-extrabold text-[var(--text)] tabular-nums" style={{ fontFamily: 'var(--font-display)' }}>{m.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Strengths & improvements */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="panel p-5">
          <h2 className="text-[15px] font-bold text-[var(--text)] mb-3 flex items-center gap-2"><CheckCircle2 size={16} className="text-[var(--success)]" /> Strengths</h2>
          <ul className="space-y-2.5">
            {report.strengths.map((s, i) => (
              <li key={i} className="text-[13px] text-[var(--text-2)] flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ background: 'var(--success)' }} /> {s}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel p-5">
          <h2 className="text-[15px] font-bold text-[var(--text)] mb-3 flex items-center gap-2"><AlertCircle size={16} className="text-[var(--warn)]" /> Areas for improvement</h2>
          <ul className="space-y-2.5">
            {report.areas_for_improvement.map((s, i) => (
              <li key={i} className="text-[13px] text-[var(--text-2)] flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ background: 'var(--warn)' }} /> {s}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Question-by-question */}
      <div className="panel overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-2)]">
          <h2 className="text-[15px] font-bold text-[var(--text)]">Question-by-question</h2>
          <p className="text-[12px] text-[var(--text-3)] mt-0.5">Your answer vs the dataset reference</p>
        </div>
        <div className="divide-y" style={{ borderColor: 'var(--border-2)' }}>
          {report.results.map((r, i) => (
            <details key={i} className="group">
              <summary className="flex items-center gap-3.5 px-5 py-4 cursor-pointer list-none hover:bg-[var(--accent-bg-2)] transition-colors">
                <span className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0 border" style={{ borderColor: 'var(--border-2)', color: tone(r.answer_score), background: 'var(--surface-2)' }}>
                  {i + 1}
                </span>
                <p className="text-[13.5px] font-semibold text-[var(--text)] flex-1 min-w-0 truncate">{r.question}</p>
                <span className="badge badge-gray hidden sm:inline-flex">{r.category}</span>
                <span className="font-extrabold tabular-nums" style={{ color: tone(r.answer_score) }}>{r.answer_score.toFixed(0)}</span>
                <ArrowRight size={14} className="text-[var(--text-3)] rotate-90 group-open:-rotate-90 transition-transform" />
              </summary>
              <div className="px-5 pb-5 pt-1 grid md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--border-2)', background: 'var(--surface-2)' }}>
                  <p className="kicker mb-2">Your answer</p>
                  <p className="text-[13px] text-[var(--text-2)] leading-relaxed">{r.candidate_answer || <span className="italic text-[var(--text-3)]">(no answer captured)</span>}</p>
                  {r.audio_url && <audio className="mt-2 w-full" controls preload="none" src={apiUrl(r.audio_url)} aria-label={`Playback for answer ${i + 1}`} />}
                </div>
                <div className="p-4 rounded-xl border" style={{ borderColor: 'rgba(194,20,79,.25)', background: 'var(--accent-bg)' }}>
                  <p className="kicker mb-2">Expected answer</p>
                  <p className="text-[13px] text-[var(--text-2)] leading-relaxed">{r.expected_answer}</p>
                </div>
                <div className="md:col-span-2 flex flex-wrap gap-2">
                  {r.keywords_hit?.map((k) => <span key={k} className="badge badge-green">{k}</span>)}
                  {r.keywords_missed?.map((k) => <span key={k} className="badge badge-gray">{k}</span>)}
                </div>
                <p className="md:col-span-2 text-[12.5px] text-[var(--text-2)] leading-relaxed">{r.feedback}</p>
              </div>
            </details>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 justify-center pt-2">
        <button onClick={onRestart} className="btn btn-primary"><RotateCcw size={15} /> New live interview</button>
        <Link to="/" className="btn btn-secondary"><HomeIcon size={15} /> Back to dashboard</Link>
      </div>
    </div>
  )
}

/* --------------------------------- Page ---------------------------------- */

export default function LiveInterviewPage() {
  const [phase, setPhase] = useState('setup') // setup | live | recorded | loading | results
  const [dataset, setDataset] = useState(null)
  const [language, setLanguage] = useState(preferredLanguage)
  const recording = useAnswerRecorder()
  const [session, setSession] = useState(null)
  const [qIndex, setQIndex] = useState(0)
  const [answeredCount, setAnsweredCount] = useState(0)
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)

  // live state
  const [typedMode, setTypedMode] = useState(false)
  const [typedValue, setTypedValue] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [camError, setCamError] = useState('')
  const [camEnabled, setCamEnabled] = useState(true)
  const [micEnabled, setMicEnabled] = useState(true)
  const [mirrored, setMirrored] = useState(true)
  const [ttsState, setTtsState] = useState('idle') // idle | loading | playing
  const [ttsError, setTtsError] = useState('')
  const [loadingMsg, setLoadingMsg] = useState('Working…')
  // Bumped whenever the shared stream is (re)acquired so the video-attach
  // effect re-runs even if phase/qIndex did not change (async getUserMedia).
  const [streamRev, setStreamRev] = useState(0)

  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const ttsAudioRef = useRef(null)
  const ttsUrlRef = useRef('')
  const startAtRef = useRef(0)
  const timerRef = useRef(null)
  const submittingRef = useRef(false)
  const timedOutRef = useRef(false)
  const pausesAtStartRef = useRef({ count: 0, seconds: 0 })

  useEffect(() => {
    let active = true
    setDataset(null)
    getLiveDatasetInfo(language).then((data) => { if (active) setDataset(data) }).catch(() => {
      if (active) setDataset({ total_questions: 0, categories: [] })
    })
    return () => { active = false }
  }, [language])

  const question = session?.questions?.[qIndex]

  /**
   * ONE MediaStream for the whole session.
   *
   * - Acquired once (or adopted from the setup screen's probe) and kept in
   *   streamRef — never re-requested per question, never released between
   *   questions.
   * - Kept alive across live → recorded → live phase transitions; only
   *   stopped after the final evaluation completes, on explicit exit, or on
   *   unmount.
   */
  const ensureCamera = useCallback(async () => {
    if (streamRef.current?.active) return streamRef.current
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      streamRef.current = s
      // If the user revokes the camera mid-session (browser UI), degrade
      // gracefully instead of showing a frozen preview.
      s.getVideoTracks().forEach((t) => {
        t.addEventListener('ended', () => {
          if (streamRef.current === s) setCamError('Camera was disconnected — the session continues with audio and transcript only.')
        })
      })
      setCamError('')
      setStreamRev((v) => v + 1)
      return s
    } catch (e) {
      const name = e?.name || ''
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true })
        streamRef.current = audioStream
        setStreamRev((v) => v + 1)
      } catch { /* Text mode is still available. */ }
      setCamError(
        name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError'
          ? 'No camera was found — the session continues with audio and transcript only.'
          : name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Camera access was blocked — the session continues with audio and transcript only. Re-enable the camera in your browser settings to appear on video.'
            : 'Camera unavailable — the session continues with audio and transcript only.'
      )
      return null
    }
  }, [])

  // Keep the <video> element connected to the ONE shared stream across
  // re-renders, question changes and phase transitions (live ↔ recorded).
  // React remounts the element when these views swap; srcObject does not
  // survive that, so reattach it here.
  useEffect(() => {
    const el = videoRef.current
    const stream = streamRef.current
    if (el && stream && stream.active && el.srcObject !== stream) {
      el.srcObject = stream
      el.play?.().catch(() => { /* autoplay guard — muted+playsInline is allowed */ })
    }
  }, [phase, qIndex, streamRev])

  // Sync live cam/mic toggles onto active MediaStream tracks
  useEffect(() => {
    streamRef.current?.getVideoTracks().forEach((t) => { t.enabled = camEnabled })
  }, [camEnabled, streamRev])

  useEffect(() => {
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = micEnabled })
  }, [micEnabled, streamRev])

  const stopTts = useCallback(() => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause()
      ttsAudioRef.current.onended = null
      ttsAudioRef.current.onerror = null
      ttsAudioRef.current = null
    }
    if (ttsUrlRef.current) {
      URL.revokeObjectURL(ttsUrlRef.current)
      ttsUrlRef.current = ''
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    setTtsState('idle')
    setTtsError('')
  }, [])

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  // Final safety net: never leak camera or audio when leaving the page.
  useEffect(() => () => {
    stopTts()
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    clearInterval(timerRef.current)
  }, [stopTts])

  const handleStart = useCallback(async (probeStream, options) => {
    setStarting(true)
    setError('')
    try {
      const s = await startLiveSession(options)
      const nextCam = options.initialCamEnabled ?? true
      const nextMic = options.initialMicEnabled ?? true
      const nextMirror = options.initialMirrored ?? true
      setSession({ ...s, recordAudio: options.recordAudio })
      setQIndex(0)
      setTypedValue('')
      setTypedMode(false)
      setCamEnabled(nextCam)
      setMicEnabled(nextMic)
      setMirrored(nextMirror)
      stopTts()
      sr.reset()
      setReport(null)
      setAnsweredCount(0)
      setPhase('live')
      // Adopt the setup screen's probe stream when it is still alive — exactly
      // one camera stream for the entire session. Otherwise request one.
      if (probeStream && probeStream.active) {
        probeStream.getVideoTracks().forEach((t) => { t.enabled = nextCam })
        probeStream.getAudioTracks().forEach((t) => { t.enabled = nextMic })
        streamRef.current = probeStream
        probeStream.getVideoTracks().forEach((t) => {
          t.addEventListener('ended', () => {
            if (streamRef.current === probeStream) setCamError('Camera was disconnected — the session continues with audio and transcript only.')
          })
        })
        setCamError('')
        setStreamRev((v) => v + 1)
      } else {
        await ensureCamera()
      }
      return true
    } catch (e) {
      setError(e?.response?.data?.detail || 'Could not start the session. Is the backend running?')
      return false
    } finally {
      setStarting(false)
    }
  }, [ensureCamera])

  // Records the finished answer. NO evaluation happens here — per-answer
  // All answers are evaluated together after the final question.
  const finishAnswer = useCallback(async (skipAudio = false) => {
    if (!session || !question || submittingRef.current) return
    submittingRef.current = true
    stopTts()
    setError('')
    setPhase('loading')
    setLoadingMsg('Recording your answer…')
    let finalText = (typedMode ? typedValue : srTextRef.current).trim()
    let pauseCount = Math.max(0, sr.pauses.current.count - pausesAtStartRef.current.count)
    let pauseSeconds = Math.max(0, sr.pauses.current.seconds - pausesAtStartRef.current.seconds)
    try {
      const blob = await recording.stop()
      // When browser Web Speech API was unavailable/network-blocked, transcribe
      // the recorded microphone audio locally with faster-whisper.
      if (!typedMode && !finalText && blob && blob.size > 0) {
        setLoadingMsg('Transcribing your spoken answer with local Whisper AI…')
        try {
          const stt = await transcribeLiveAudio(blob, language)
          if (stt?.text) finalText = stt.text.trim()
          if (typeof stt?.pause_count === 'number') pauseCount = stt.pause_count
          if (typeof stt?.pause_seconds_total === 'number') pauseSeconds = stt.pause_seconds_total
        } catch {
          // Proceed even if local transcription fails; audio can still be saved.
        }
        setLoadingMsg('Saving your answer…')
      }
      const res = await submitLiveAnswer(session.session_id, {
        questionId: question.question_id,
        transcript: finalText,
        durationS: elapsed,
        pauseCount,
        pauseSecondsTotal: pauseSeconds,
      })
      if (blob && !skipAudio && session.recordAudio) {
        await saveLiveAudio(session.session_id, question.question_id, blob)
      }
      // Server-confirmed record count (includes this answer).
      setAnsweredCount(res?.answered_count ?? qIndex + 1)
      setPhase('recorded')
    } catch (e) {
      setError(e?.response?.data?.detail || 'Could not record the answer. Please try again.')
      setPhase('live')
    } finally {
      submittingRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, question, typedMode, typedValue, elapsed, qIndex, language, stopTts])

  const startEvaluation = useCallback(async () => {
    if (!session) return
    // The last answer was already persisted server-side before the
    // "recorded" screen appeared (finishAnswer awaited submitLiveAnswer), so
    // /finish always evaluates the complete set — no React state races.
    setPhase('loading')
    setLoadingMsg(`Evaluating all ${session.questions.length} answers…`)
    try {
      const rep = await finishLiveSession(session.session_id)
      setReport(rep)
      setPhase('results')
      // Camera + mic are released ONLY now — after the complete evaluation.
      stopCamera()
      clearInterval(timerRef.current)
    } catch (e) {
      setError(e?.response?.data?.detail || 'Could not evaluate the interview. Please try again.')
      setPhase('recorded')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, stopCamera])

  const nextQuestion = useCallback(() => {
    if (!session) return
    const isLast = qIndex + 1 >= session.questions.length
    if (isLast) {
      startEvaluation()
    } else {
      stopTts()
      recording.reset()
      setElapsed(0)
      setQIndex((i) => i + 1)
      setTypedValue('')
      setTypedMode(false)
      sr.reset()
      pausesAtStartRef.current = { ...sr.pauses.current }
      setPhase('live')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, qIndex, startEvaluation, stopTts])

  const endInterview = useCallback(async () => {
    stopTts()
    recording.reset()
    stopCamera()
    clearInterval(timerRef.current)
    sr.stop()
    if (session && !report) {
      try { await abandonLiveSession(session.session_id) } catch { /* best effort */ }
    }
    setPhase('setup')
    setSession(null)
    setQIndex(0)
    setTypedValue('')
    setReport(null)
    setAnsweredCount(0)
  }, [session, report, stopCamera, stopTts])

  // Speech recognition for the whole live phase (rules of hooks: called
  // unconditionally at the top level of the component).
  const sr = useSpeechRecognition({ lang: language })
  const useLocalStt = !sr.supported || sr.networkFallback
  const audioLevel = useAudioLevel(streamRef, streamRev, phase === 'live' && !typedMode && micEnabled && useLocalStt)
  // Latest transcript via ref so memoized callbacks never read a stale sr.
  const srTextRef = useRef('')
  srTextRef.current = [sr.text, sr.interim].filter(Boolean).join(' ')

  useEffect(() => {
    if (phase === 'live' && !typedMode && micEnabled && !useLocalStt) sr.start()
    else sr.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, typedMode, micEnabled, useLocalStt])

  useEffect(() => {
    if (!question) return
    stopTts()
    timedOutRef.current = false
    startAtRef.current = Date.now()
    setElapsed(0)
  }, [question, stopTts])

  useEffect(() => {
    if (phase !== 'live') return
    timerRef.current = setInterval(() => setElapsed(Math.min(
      session.answer_seconds, Math.floor((Date.now() - startAtRef.current) / 1000),
    )), 250)
    return () => clearInterval(timerRef.current)
  }, [phase, session])

  useEffect(() => {
    if (phase === 'live' && !typedMode && (session?.recordAudio || useLocalStt)) {
      recording.start(streamRef.current)
    }
  }, [phase, session, typedMode, streamRev, useLocalStt, recording.start])

  useEffect(() => {
    if (phase === 'live' && elapsed >= session.answer_seconds && !timedOutRef.current) {
      timedOutRef.current = true
      void finishAnswer()
    }
  }, [elapsed, phase, session, finishAnswer])

  const readAloud = useCallback(async () => {
    if (!question) return
    if (ttsState === 'playing' || ttsState === 'loading') {
      stopTts()
      return
    }
    stopTts()
    setTtsState('loading')
    setTtsError('')
    try {
      const blob = await fetchQuestionTts(question.question, language)
      const url = URL.createObjectURL(blob)
      ttsUrlRef.current = url
      const audio = new Audio(url)
      ttsAudioRef.current = audio
      audio.onended = () => stopTts()
      audio.onerror = () => {
        stopTts()
        setTtsError('Could not play question audio.')
      }
      await audio.play()
      setTtsState('playing')
    } catch {
      stopTts()
      // Fallback to browser SpeechSynthesis only when real voices are installed.
      const voices = 'speechSynthesis' in window ? window.speechSynthesis.getVoices() : []
      if (voices.length > 0) {
        window.speechSynthesis.cancel()
        const u = new SpeechSynthesisUtterance(question.question)
        u.lang = language
        u.rate = 0.95
        u.onend = () => setTtsState('idle')
        u.onerror = () => setTtsState('idle')
        setTtsState('playing')
        window.speechSynthesis.speak(u)
      } else {
        setTtsError('Voice playback unavailable right now. Please try again.')
      }
    }
  }, [question, language, ttsState, stopTts])

  if (phase === 'setup') {
    return <SetupScreen dataset={dataset} language={language} onLanguageChange={setLanguage} onStart={handleStart} starting={starting} error={error} />
  }

  if (!session || !question) {
    return (
      <div className="panel p-10 flex flex-col items-center justify-center gap-4 min-h-[300px]">
        <span className="skeleton w-10 h-10 rounded-full" />
        <p className="text-[13px] text-[var(--text-3)]">Preparing your session…</p>
      </div>
    )
  }

  if (phase === 'live') {
    return (
      <LiveScreen
        session={session}
        index={qIndex}
        question={question}
        videoRef={videoRef}
        answerText={typedMode ? typedValue : sr.text}
        interim={sr.interim}
        listening={sr.listening && micEnabled && !useLocalStt}
        localStt={useLocalStt}
        isRecording={recording.isRecording}
        audioLevel={audioLevel}
        elapsed={elapsed}
        camError={camError}
        camEnabled={camEnabled}
        micEnabled={micEnabled}
        mirrored={mirrored}
        onToggleCam={() => setCamEnabled((v) => !v)}
        onToggleMic={() => setMicEnabled((v) => !v)}
        onToggleMirror={() => setMirrored((v) => !v)}
        typedMode={typedMode}
        onToggleTyping={() => { if (!typedMode) { sr.stop(); void recording.stop() } setTypedMode(!typedMode) }}
        onTypedChange={setTypedValue}
        speechError={error || recording.error || sr.error}
        onSkipAudio={error ? () => finishAnswer(true) : undefined}
        ttsState={ttsState}
        ttsError={ttsError}
        onReadAloud={readAloud}
        onFinishAnswer={finishAnswer}
        onEnd={endInterview}
      />
    )
  }

  if (phase === 'recorded') {
    return (
      <AnswerRecorded
        index={qIndex}
        total={session.questions.length}
        category={question.category}
        answeredCount={answeredCount}
        onNext={nextQuestion}
        onEnd={endInterview}
      />
    )
  }

  if (phase === 'results' && report) {
    return <ResultsView report={report} onRestart={endInterview} />
  }

  // loading (recording an answer / evaluating the whole interview)
  return (
    <div className="panel p-10 flex flex-col items-center justify-center gap-4 min-h-[300px]">
      <span className="skeleton w-10 h-10 rounded-full" />
      <p className="text-[13px] text-[var(--text-3)]">{loadingMsg}</p>
      {phase === 'loading' && loadingMsg.startsWith('Evaluating') && (
        <p className="text-[11.5px] text-[var(--text-3)]">This runs once, over every recorded answer.</p>
      )}
    </div>
  )
}
