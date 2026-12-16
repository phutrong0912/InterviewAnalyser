import { Link, useSearchParams } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Mic, MicOff, Video, VideoOff, Play, ArrowRight, Timer, Keyboard,
  Volume2, VolumeX, Loader2, AlertCircle, CheckCircle2, Sparkles,
  RotateCcw, FlipHorizontal2,
} from 'lucide-react'
import { formatTimecode } from '../utils'
import {
  getLiveDatasetInfo, startLiveSession, submitLiveAnswer,
  finishLiveSession, abandonLiveSession, saveLiveAudio,
  transcribeLiveAudio, fetchQuestionTts,
} from '../api/live'
import { useLanguage } from '../language'
import useAnswerRecorder from '../components/live/useAnswerRecorder'
import useSpeechRecognition from '../components/live/useSpeechRecognition'
import LeaveGuard from '../components/LeaveGuard'
import ConfirmDialog from '../components/ConfirmDialog'
import ResultsView from '../components/live/ResultsView'
import useAudioLevel from '../components/live/useAudioLevel'

const QUESTION_SECONDS = 120

/* ------------------------------ Setup screen ----------------------------- */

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
  const { t } = useLanguage()
  const [textOnly, setTextOnly] = useState(false)
  const probeController = useRef(null)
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
      if (signal?.aborted) return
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
        signal?.addEventListener('abort', () => {
          if (!transferredRef.current) combined.getTracks().forEach(track => track.stop())
        }, { once: true })
        gotMic = true
      } catch (e) {
        micErrName = e?.name || ''
      }

      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({ video: true })
        if (signal?.aborted) { combined.getTracks().forEach(t => t.stop()); videoOnly.getTracks().forEach((t) => t.stop()); return }
        videoOnly.getVideoTracks().forEach((t) => combined.addTrack(t))
        gotCam = true
      } catch (e) {
        camErrName = e?.name || ''
      }

      if (signal?.aborted) { combined.getTracks().forEach(t => t.stop()); return }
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
    probeController.current = controller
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
          {dataset?.source === 'cv' ? 'CV-based Interview' : 'Live AI Interview'}<span className="text-[var(--accent)]">.</span>
        </h1>
        <p className="text-[13.5px] text-[var(--text-2)] mt-3 leading-relaxed max-w-md">
          Speak or type your answers. Choose the number of questions and time per answer to fit your schedule.
        </p>

        <Link to="/career" className="btn btn-secondary btn-sm mt-3 max-w-full !whitespace-normal [overflow-wrap:anywhere]">
          {dataset?.source === 'cv' ? 'CV Studio · ' + dataset.label : 'Practice with your CV'}
        </Link>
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
                  onClick={() => probe(probeController.current.signal)}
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
              onClick={() => probe(probeController.current.signal)}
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
            <label htmlFor="live-lang" className="field-label">{t('Language', 'Ngôn ngữ')}</label>
            <select id="live-lang" value={language} onChange={(e) => onLanguageChange(e.target.value)}>
              <option value="en-US">English</option>
              <option value="vi-VN">Tiếng Việt</option>
            </select>
          </div>
          <div>
            <label htmlFor="live-diff" className="field-label">{t('Difficulty', 'Độ khó')}</label>
            <select id="live-diff" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="">{t('All levels', 'Tất cả mức độ')}</option>
              {['Easy', 'Medium', 'Hard'].map((level) => <option key={level}>{level}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="live-count" className="field-label">{t('Questions', 'Số câu hỏi')}</label>
            <select id="live-count" value={count} disabled={!count} onChange={(e) => setTotalQuestions(Number(e.target.value))}>
              {!count && <option value={0}>{t('No matching questions', 'Không có câu hỏi phù hợp')}</option>}
              {Array.from({ length: maxQuestions }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="live-time" className="field-label">{t('Time per answer', 'Thời gian mỗi câu')}</label>
            <select id="live-time" value={answerSeconds} onChange={(e) => setAnswerSeconds(Number(e.target.value))}>
              {[15, 30, 60, 90, 120, 180, 300].map((seconds) => <option key={seconds} value={seconds}>{formatTimecode(seconds)}</option>)}
            </select>
          </div>
          <fieldset className="sm:col-span-2 pt-1">
            <div className="flex items-center justify-between gap-2 mb-2">
              <legend className="field-label !mb-0">
                {t('Topics', 'Chủ đề')} <span className="normal-case tracking-normal font-medium text-[var(--text-3)]">({selected.length ? t(`${selected.length} selected`, `Đã chọn ${selected.length}`) : t('all topics', 'tất cả chủ đề')})</span>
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
            dataset?.source === 'cv' ? 'Questions use detected skills and the latest job match. Follow-ups adapt to your answers.' : 'A question from the dataset appears — read it aloud or press "Read question" to hear it.',
            { text: 'Speak or type. Local transcription runs when you review your recording.', icon: Mic },
            'Review your answer, then submit it. Scoring starts after the final question.',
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

        <label className="flex items-center gap-3 mt-4 min-h-12">
          <input type="checkbox" checked={textOnly || micState !== 'ok' || !micEnabled}
            disabled={micState !== 'ok' || !micEnabled} onChange={e => setTextOnly(e.target.checked)}/>
          Type answers without recording
        </label>
        <button
          onClick={async () => {
            if (transferredRef.current) return
            transferredRef.current = true
            const started = await onStart(streamRef.current, {
              totalQuestions: count,
              categories: selected,
              difficulty,
              answerSeconds,
              language,
              textOnly: textOnly || micState !== 'ok' || !micEnabled,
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
          {count > 0 && <span className="block">Up to {Math.ceil(count * answerSeconds / 60)} min of answer time, plus review</span>}
          {questions > 0 ? `${questions} questions available` : dataset ? 'No questions available' : 'Loading question dataset…'}
        </p>
      </div>
    </div>
  )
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
      <div className="lg:col-span-3 panel-focus p-4 sm:p-5 flex flex-col relative min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="badge badge-red"><span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" /> LIVE</span>
          <span className="badge badge-gray tabular-nums"><Timer size={11} aria-hidden /> {formatTimecode(Math.max(0, session.answer_seconds - elapsed))} left</span>
          <span className={`badge ${micBadgeClass}`}>
            {!micEnabled ? <MicOff size={11} aria-hidden /> : (listening || localRecordingActive) ? <Mic size={11} aria-hidden /> : <Mic size={11} aria-hidden />}
            {micBadgeLabel}
          </span>
        </div>

        <div className={typedMode ? "hidden" : "relative rounded-xl overflow-hidden border bg-black aspect-video min-h-[240px]"} style={{ borderColor: 'var(--border-2)' }}>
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
              aria-label="Answer transcript" value={answerText}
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
                  ? 'Listening with local Whisper AI — speak naturally, and your answer will be transcribed automatically when you click Review answer.'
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

        <div className="live-actions flex flex-wrap items-center gap-3 mt-4">
          <button type="button" onClick={() => onFinishAnswer()} className="btn btn-primary flex-1 justify-center min-w-[180px]">
            <CheckCircle2 size={16} aria-hidden /> {typedMode ? 'Submit answer' : 'Review answer'}
          </button>
          {!session.textOnly && <button type="button" onClick={onToggleTyping} className="btn btn-secondary" title="Toggle typing mode">
            <Keyboard size={15} aria-hidden /> {typedMode ? 'Speak' : 'Type'}
          </button>}
          <button type="button" onClick={onEnd} className="btn btn-ghost text-[var(--error)]">End interview</button>
        </div>
      </div>

      {/* Question panel */}
      <div className="order-first lg:col-span-2 panel p-5 sm:p-6 flex flex-col">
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
            Review your transcript before submitting. The timer stops at the limit.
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

/* --------------------------------- Page ---------------------------------- */

export default function LiveInterviewPage() {
  const { language, setLanguage } = useLanguage()
  const [params] = useSearchParams()
  const cvId = params.get('cv')
  const [phase, setPhase] = useState('setup') // setup | live | recorded | loading | results
  const [attempt, setAttempt] = useState(0)
  const [dataset, setDataset] = useState(null)
  const recording = useAnswerRecorder()
  const sr = useSpeechRecognition({ lang: language })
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
  const [confirmEnd, setConfirmEnd] = useState(false)
  const pendingAudio = useRef(null)
  const [reviewingAudio, setReviewingAudio] = useState(false)
  const mounted = useRef(false)
  const ttsVersion = useRef(0)
  const submittingRef = useRef(false)
  const timedOutRef = useRef(false)
  const pausesAtStartRef = useRef({ count: 0, seconds: 0 })

  useEffect(() => {
    let active = true
    setDataset(null)
    getLiveDatasetInfo(language, cvId).then((data) => { if (active) setDataset(data) }).catch(() => {
      if (active) setDataset({ failed: true })
    })
    return () => { active = false }
  }, [language, attempt, cvId])

  const question = session?.questions?.[qIndex]
  useEffect(() => {
    if (phase !== 'setup') window.scrollTo(0, 0)
  }, [phase, qIndex])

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
      if (!mounted.current) { s.getTracks().forEach(t => t.stop()); return }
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
        if (!mounted.current) { audioStream.getTracks().forEach(t => t.stop()); return }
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
    const capturing = phase === 'live' && !typedMode && micEnabled
    streamRef.current?.getAudioTracks().forEach(t => { t.enabled = capturing })
  }, [micEnabled, streamRev, phase, typedMode])

  const stopTts = useCallback(() => {
    ttsVersion.current++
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
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      stopTts()
      stopCamera()
      clearInterval(timerRef.current)
    }
  }, [stopTts, stopCamera])

  const handleStart = useCallback(async (probeStream, options) => {
    setStarting(true)
    setError('')
    try {
      const s = await startLiveSession({ ...options, cvId })
      if (!mounted.current) return false
      const nextCam = !options.textOnly && options.initialCamEnabled
      const nextMic = !options.textOnly && options.initialMicEnabled
      const nextMirror = options.initialMirrored ?? true
      setSession({ ...s, textOnly: options.textOnly, recordAudio: options.recordAudio })
      setQIndex(0)
      setTypedValue('')
      setTypedMode(options.textOnly)
      setCamError('')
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
      if (options.textOnly) {
        probeStream?.getTracks().forEach(track => track.stop())
      } else if (probeStream && probeStream.active) {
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
      if (!mounted.current) probeStream?.getTracks().forEach(track => track.stop())
      setStarting(false)
    }
  }, [ensureCamera, sr, stopTts, cvId])

  // Records the finished answer. NO evaluation happens here — per-answer
  // All answers are evaluated together after the final question.
  const finishAnswer = useCallback(async (skipAudio = false) => {
    if (phase !== 'live' || !session || !question || submittingRef.current) return
    submittingRef.current = true
    stopTts()
    setError('')
    setPhase('loading')
    setLoadingMsg(typedMode ? 'Saving your answer…' : 'Preparing your transcript…')
    let finalText = (typedMode ? typedValue : srTextRef.current).trim()
    let pauseCount = Math.max(0, sr.pauses.current.count - pausesAtStartRef.current.count)
    let pauseSeconds = Math.max(0, sr.pauses.current.seconds - pausesAtStartRef.current.seconds)
    try {
      const blob = await recording.stop() || pendingAudio.current?.blob
      if (!mounted.current) return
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
      if (!mounted.current) return
      if (!typedMode) {
        setReviewingAudio(!!blob)
        pendingAudio.current = { blob, pauseCount, pauseSeconds, duration: elapsed }
        setTypedValue(finalText)
        setTypedMode(true)
        timedOutRef.current = true
        if (!finalText) setError('No transcript captured. Type your answer or record again.')
        setPhase('live')
        return
      }
      if (!finalText) {
        setError('Enter an answer before submitting.')
        setPhase('live')
        return
      }
      const res = await submitLiveAnswer(session.session_id, {
        questionId: question.question_id,
        transcript: finalText,
        durationS: pendingAudio.current?.duration ?? elapsed,
        pauseCount: pendingAudio.current?.pauseCount ?? pauseCount,
        pauseSecondsTotal: pendingAudio.current?.pauseSeconds ?? pauseSeconds,
      })
      if (blob && !skipAudio && session.recordAudio) {
        try { await saveLiveAudio(session.session_id, question.question_id, blob) }
        catch { setError('Answer saved. Audio upload failed.') }
      }
      if (res?.follow_up?.question_id && typeof res.follow_up.question === 'string') {
        setSession(prev => prev && prev.session_id === session.session_id ? {
          ...prev, questions: prev.questions.map(q => q.question_id === res.follow_up.question_id
            ? { ...q, question: res.follow_up.question } : q),
        } : prev)
      }
      // Server-confirmed record count (includes this answer).
      pendingAudio.current = null
      setReviewingAudio(false)
      setAnsweredCount(res?.answered_count ?? qIndex + 1)
      setPhase('recorded')
    } catch (e) {
      setError(e?.response?.data?.detail || 'Could not record the answer. Please try again.')
      setPhase('live')
    } finally {
      submittingRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, session, question, typedMode, typedValue, elapsed, qIndex, language, stopTts])

  const startEvaluation = useCallback(async () => {
    if (!session || submittingRef.current) return
    submittingRef.current = true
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
    } finally { submittingRef.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, stopCamera])

  const nextQuestion = useCallback(() => {
    if (!session) return
    setError('')
    const isLast = qIndex + 1 >= session.questions.length
    if (isLast) {
      startEvaluation()
    } else {
      stopTts()
      recording.reset()
      setElapsed(0)
      setQIndex((i) => i + 1)
      setTypedValue('')
      setTypedMode(session.textOnly)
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
    pendingAudio.current = null
    setReviewingAudio(false)
    setError('')
    setPhase('setup')
    setSession(null)
    setQIndex(0)
    setTypedValue('')
    setReport(null)
    setAnsweredCount(0)
  }, [session, report, stopCamera, stopTts, sr, recording])

  // Speech recognition for the whole live phase (rules of hooks: called
  // unconditionally at the top level of the component).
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
    if (phase !== 'live' || pendingAudio.current) return
    timerRef.current = setInterval(() => setElapsed(Math.min(
      session.answer_seconds, Math.floor((Date.now() - startAtRef.current) / 1000),
    )), 250)
    return () => clearInterval(timerRef.current)
  }, [phase, session, typedMode])

  const startRecording = recording.start
  useEffect(() => {
    if (phase === 'live' && !typedMode && (session?.recordAudio || useLocalStt)) {
      startRecording(streamRef.current)
    }
  }, [phase, session, typedMode, streamRev, useLocalStt, startRecording])

  useEffect(() => {
    if (phase === 'live' && elapsed >= session.answer_seconds && !timedOutRef.current) {
      timedOutRef.current = true
      if (!typedMode) void finishAnswer()
      else setError('Time is up. Review and submit your answer.')
    }
  }, [elapsed, phase, session, finishAnswer, typedMode])

  const readAloud = useCallback(async () => {
    if (!question) return
    if (ttsState === 'playing' || ttsState === 'loading') {
      stopTts()
      return
    }
    stopTts()
    const version = ttsVersion.current
    setTtsState('loading')
    setTtsError('')
    try {
      const blob = await fetchQuestionTts(question.question, language)
      if (version !== ttsVersion.current) return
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
      if (version !== ttsVersion.current) return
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
    return <>{dataset?.failed && <p role="alert">{cvId ? 'CV unavailable. Choose a saved report in CV Studio.' : 'Could not load questions.'} <button className="btn btn-secondary" onClick={() => setAttempt(n => n + 1)}>Retry</button></p>}<SetupScreen dataset={dataset} language={language} onLanguageChange={setLanguage} onStart={handleStart} starting={starting} error={error} /></>
  }

  if (!session || !question) {
    return (
      <div className="panel p-10 flex flex-col items-center justify-center gap-4 min-h-[300px]">
        <span className="skeleton w-10 h-10 rounded-full" />
        <p className="text-[13px] text-[var(--text-3)]">Preparing your session…</p>
      </div>
    )
  }

  const guard = <>
    <LeaveGuard when message="Your unfinished interview will not appear in History. Leave anyway?"/>
    <ConfirmDialog open={confirmEnd} title="End interview?" description="This discards the unfinished interview and its draft."
      onCancel={() => setConfirmEnd(false)} onConfirm={() => { setConfirmEnd(false); endInterview() }}/>
  </>
  if (phase === 'live') {
    return (<>{guard}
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
        onToggleTyping={() => {
          if (!typedMode) return finishAnswer()
          if (typedValue && !window.confirm('Record again and replace this draft?')) return
          pendingAudio.current = null
          setReviewingAudio(false)
          timedOutRef.current = false
          startAtRef.current = Date.now()
          setElapsed(0)
          sr.reset()
          setTypedMode(false)
          setTypedValue('')
          setError('')
        }}
        onTypedChange={setTypedValue}
        speechError={error || recording.error || sr.error}
        onSkipAudio={error && typedMode && reviewingAudio ? () => finishAnswer(true) : undefined}
        ttsState={ttsState}
        ttsError={ttsError}
        onReadAloud={readAloud}
        onFinishAnswer={finishAnswer}
        onEnd={() => setConfirmEnd(true)}
      /></>
    )
  }

  if (phase === 'recorded') {
    return (
      <>{guard}{error && <p role="alert">{error}</p>}<AnswerRecorded
        index={qIndex}
        total={session.questions.length}
        category={question.category}
        answeredCount={answeredCount}
        onNext={nextQuestion}
        onEnd={() => setConfirmEnd(true)}
      /></>
    )
  }

  if (phase === 'results' && report) {
    return <ResultsView report={report} onRestart={endInterview} />
  }

  // loading (recording an answer / evaluating the whole interview)
  return (
    <div className="panel p-10 flex flex-col items-center justify-center gap-4 min-h-[300px]">
      <span className="skeleton w-10 h-10 rounded-full" />
      {guard}<p className="text-[13px] text-[var(--text-3)]">{loadingMsg}</p>
      {phase === 'loading' && loadingMsg.startsWith('Evaluating') && (
        <p className="text-[11.5px] text-[var(--text-3)]">This runs once, over every recorded answer.</p>
      )}
    </div>
  )
}
