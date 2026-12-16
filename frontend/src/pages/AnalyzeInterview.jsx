import LeaveGuard from '../components/LeaveGuard'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  ArrowRight, Check, Sparkles, Microscope, MessagesSquare, ListChecks, Gauge, Volume2, Timer,
  Mic, Eye, AlertCircle, ChevronRight, ClipboardList,
} from 'lucide-react'
import api, { uploadInterview, analyzeInterview, getInterviews } from '../api'
import { useLanguage } from '../language'
import UploadPanel from '../components/UploadPanel'
import { takePendingFile } from '../uploadStore'
import { timeAgo, scoreTone } from '../utils'

const TYPES = ['General', 'HR', 'Behavioral', 'Technical', 'Mixed']
const ROLES = ['Software Engineer', 'Data Analyst', 'ML Engineer', 'Cybersecurity Analyst', 'Product Manager', 'Other']
const LEVELS = ['Student', 'Entry Level', 'Mid Level', 'Experienced']

const SCOPE = [
  { icon: Mic, label: 'Speech' },
  { icon: MessagesSquare, label: 'Communication' },
  { icon: ListChecks, label: 'Answers' },
  { icon: Gauge, label: 'Pacing' },
  { icon: Volume2, label: 'Filler Words' },
  { icon: Timer, label: 'Pauses' },
  { icon: Sparkles, label: 'Vocabulary' },
  { icon: Eye, label: 'Delivery' },
]

const PIPELINE = [
  { label: 'Video Processing', desc: 'Validating & decoding your recording' },
  { label: 'Audio Extraction', desc: 'Isolating the audio track' },
  { label: 'Transcription', desc: 'Converting speech to text with timestamps' },
  { label: 'Speech Analysis', desc: 'Measuring pace, fillers & pauses' },
  { label: 'NLP Analysis', desc: 'Evaluating vocabulary, clarity & structure' },
  { label: 'Answer Analysis', desc: 'Scoring question responses & STAR structure' },
  { label: 'Video Analysis', desc: 'Reviewing observable delivery signals' },
  { label: 'Scoring & Report', desc: 'Computing scores and building your report' },
]

export default function AnalyzeInterview() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [file, setFile] = useState(null)
  const [meta, setMeta] = useState(() => {
    let def = {}
    try { def = JSON.parse(localStorage.getItem('iq-defaults') || '{}') } catch {}
    return {
      interview_type: def.interview_type || 'General',
      target_role: 'Software Engineer',
      experience_level: def.experience_level || 'Mid Level',
      job_description: '',
    }
  })
  const [phase, setPhase] = useState('setup') // setup | uploading | processing | done | error
  const [error, setError] = useState('')
  const [stageIdx, setStageIdx] = useState(null)
  const [uploaded, setUploaded] = useState(null)
  const request = useRef(null)
  const replace = () => {
    setUploaded(null)
    setFile(null)
    setPhase('setup')
    setError('')
  }
  const [recent, setRecent] = useState([])
  const timerRef = useRef(null)

  useEffect(() => {
    const pending = takePendingFile()
    if (pending) setFile(pending)
    getInterviews(0, 4).then((d) => setRecent((d.interviews || []).filter((i) => i.status === 'completed'))).catch(() => {})
    return () => { request.current?.abort(); clearInterval(timerRef.current) }
  }, [])

  const canStart = !!file && ['setup', 'error'].includes(phase)

  const startAnalysis = async () => {
    if (!canStart || request.current) return
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setError('')
    setStageIdx(null)
    setPhase(uploaded ? 'processing' : 'uploading')
    try {
      const up = uploaded || await uploadInterview(file, { title: file.name.replace(/\.[^.]+$/, ''), ...meta }, signal)
      if (signal.aborted) return
      setUploaded(up)
      setPhase('processing')
      let polling = false
      timerRef.current = setInterval(async () => {
        if (polling) return
        polling = true
        try {
          const { data } = await api.get(`/interviews/${up.id}/analysis-progress`, { signal })
          if (Number.isInteger(data.stage) && PIPELINE[data.stage]) setStageIdx(data.stage)
        } catch { /* Only repeat the status read. */ }
        finally { polling = false }
      }, 1500)
      if (uploaded) {
        const { data } = await api.get(`/interviews/${up.id}/analysis-progress`, { signal })
        if (data.status === 'completed') return navigate('/interview/' + up.id)
        if (data.stage != null) throw new Error('Analysis is still running.')
      }
      await analyzeInterview(up.id, signal)
      if (!signal.aborted) navigate('/interview/' + up.id)
    } catch (e) {
      if (signal.aborted) return
      const detail = e.response?.data?.detail
      setError((typeof detail === 'string' ? detail : e.message) + ' Check your connection and History before retrying. Your file is still selected.')
      setPhase('error')
    } finally {
      clearInterval(timerRef.current)
      controller.abort()
      request.current = null
    }
  }

  /* ---------- Processing screen ---------- */
  if (phase === 'uploading' || phase === 'processing') {
    return (
      <div className="max-w-3xl mx-auto anim-fade-up py-4">
        <LeaveGuard when allowReport message="Leaving stops tracking this upload. Server processing may continue. Check History before retrying."/>
        <div className="text-center mb-8">
          <span className="badge badge-indigo mb-4 px-3.5 py-1.5">
            <span className="relative flex w-2 h-2">
              <span className="absolute inset-0 rounded-full bg-[var(--accent)]" style={{ animation: 'pulseRing 1.6s infinite' }} />
              <span className="relative w-2 h-2 rounded-full bg-[var(--accent)]" style={{ animation: 'pulseDot 1.2s infinite' }} />
            </span>
            {phase === 'uploading' ? 'Uploading video' : 'Analysis in progress'}
          </span>
          <h1 className="display text-[30px] sm:text-[38px] text-[var(--text)]">
            {phase === 'uploading' ? 'Uploading your interview' : 'Analyzing interview'}
            <span className="text-[var(--accent)]">.</span>
          </h1>
          <p className="text-[13.5px] text-[var(--text-3)] mt-3">
            This may take a few moments depending on the video length.
          </p>
        </div>

        <div className="panel-focus p-5 sm:p-6">
          <div className="flex items-center gap-4 pb-5 mb-4 border-b border-[var(--border-2)]">
            <div className="flex items-end gap-1 h-8 shrink-0" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className="eq-bar h-full" style={{ animationDelay: `${i * 0.12}s` }} />
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold text-[var(--text)] truncate">
                {phase === 'uploading' ? 'Uploading video file…' : PIPELINE[stageIdx]?.label || 'Waiting for server status…'}
              </p>
              <p className="text-[12px] text-[var(--text-3)] truncate">
                {phase === 'uploading' ? 'Preparing the recording for analysis' : PIPELINE[stageIdx]?.desc}
              </p>
            </div>
          </div>
          <ul className="space-y-1">
            {PIPELINE.map((step, i) => {
              const state = phase === 'uploading'
                ? 'pending'
                : i < stageIdx ? 'done' : i === stageIdx ? 'active' : 'pending'
              return (
                <li
                  key={step.label}
                  className={`flex items-start gap-3 px-3.5 py-2.5 rounded-lg transition-colors border ${
                    state === 'active' ? 'border-[var(--accent)]/30 bg-[var(--accent-bg)]' : 'border-transparent'
                  }`}
                >
                  <span className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                    state === 'done' ? 'bg-[var(--success-bg)] text-[var(--success)]'
                    : state === 'active' ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-3)] text-[var(--text-3)]'
                  }`}>
                    {state === 'done' ? <Check size={12} strokeWidth={3} />
                      : state === 'active' ? <span className="w-2 h-2 rounded-full bg-white" style={{ animation: 'pulseDot 1s infinite' }} />
                      : <span className="w-1.5 h-1.5 rounded-full bg-current opacity-40" />}
                  </span>
                  <div className="min-w-0">
                    <p className={`text-[13.5px] font-semibold ${state === 'pending' ? 'text-[var(--text-3)]' : 'text-[var(--text)]'}`}>{step.label}</p>
                    {state === 'active' && <p className="text-[12px] text-[var(--accent)] mt-0.5">{step.desc}</p>}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        <p className="text-center text-[12px] text-[var(--text-3)] mt-5 flex items-center justify-center gap-1.5">
          <ClipboardList size={13} /> Keep this tab open. Results will open automatically.
        </p>
      </div>
    )
  }

  /* ---------- Setup + upload workspace ---------- */
  return (
    <div className="space-y-6 anim-fade-up">
      {/* Page purpose */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker mb-2">{t('New Analysis', 'Phân tích mới')}</p>
          <h1 className="display text-[28px] sm:text-[34px] text-[var(--text)]">
            {t('Analyze an interview', 'Phân tích buổi phỏng vấn')}<span className="text-[var(--accent)]">.</span>
          </h1>
          <p className="text-[13.5px] text-[var(--text-2)] mt-2 max-w-xl">
            {t('Upload a recorded mock interview and add context so the analysis can judge relevance and structure properly.', 'Tải lên video phỏng vấn thử và thêm bối cảnh để hệ thống đánh giá sát nội dung và cấu trúc trả lời.')}
          </p>
        </div>
        <span className="badge badge-gray">{t('MP4 · MOV · WebM · up to 500 MB', 'MP4 · MOV · WebM · tối đa 500 MB')}</span>
      </header>

      <LeaveGuard when={!!file} message={t('Leaving clears your selected file and interview details.', 'Rời trang sẽ xóa tệp đã chọn và thông tin phỏng vấn.')}/>
      {error && (
        <div
          role="alert"
          className="rounded-xl px-4 py-3.5 text-[13px] flex items-start gap-3 border"
          style={{ borderColor: 'rgba(239,106,95,.35)', background: 'var(--error-bg)', color: 'var(--error)' }}
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="font-bold">{t('Analysis could not be completed', 'Không thể hoàn tất phân tích')}</p>
            <p className="mt-0.5 opacity-90">{error}</p>
          </div>
          <button className="btn btn-secondary btn-sm shrink-0" onClick={() => setPhase('setup')}>{t('Back', 'Quay lại')}</button>
        </div>
      )}

      <div className="grid lg:grid-cols-5 gap-5 items-start">
        {/* LEFT — upload workspace */}
        <div className="lg:col-span-3 space-y-5">
          <div className="panel-focus p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="text-[17px] font-bold text-[var(--text)] tracking-tight">
                  {file ? t('Video Preview', 'Xem trước video') : t('Upload Workspace', 'Tải video lên')}
                </h2>
                <p className="text-[12.5px] text-[var(--text-3)] mt-1">
                  {file ? t('Review your recording before starting the analysis.', 'Kiểm tra lại video trước khi bắt đầu phân tích.') : t('Drop in the recording you want analyzed.', 'Kéo thả video phỏng vấn bạn muốn phân tích.')}
                </p>
              </div>
              {file && (
                <button onClick={replace} className="btn btn-secondary btn-sm shrink-0">{t('Replace Video', 'Đổi video')}</button>
              )}
            </div>

            <p className="mb-3">{t('Spoken language · Automatically detected by Whisper · Up to 500 MB', 'Ngôn ngữ nói · Tự động nhận diện bằng Whisper · Tối đa 500 MB')}</p>
            <UploadPanel file={file} onFile={setFile} onClear={replace} />

          </div>

          {/* Analysis scope */}
          <div className="panel p-5">
            <h2 className="text-[14px] font-bold text-[var(--text)] mb-1">{t('What gets analyzed', 'Các tiêu chí được phân tích')}</h2>
            <p className="text-[12px] text-[var(--text-3)] mb-4">{t('Every dimension below is measured from your recording and transcript.', 'Mọi chỉ số dưới đây đều được đo từ video và bản ghi lời thoại của bạn.')}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SCOPE.map((s) => (
                <div key={s.label} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-[var(--text-2)] border border-[var(--border-2)] bg-[var(--surface-2)]">
                  <s.icon size={14} className="text-[var(--accent)] shrink-0" />
                  <span className="truncate">{s.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT — configuration */}
        <div className="lg:col-span-2 space-y-5 lg:sticky lg:top-24">
          <div className="panel p-5">
            <h2 className="text-[15px] font-bold text-[var(--text)] flex items-center gap-2 mb-1">
              <Microscope size={16} className="text-[var(--accent)]" /> {t('Interview Configuration', 'Cấu hình phỏng vấn')}
            </h2>
            <p className="text-[12.5px] text-[var(--text-3)] mb-5">{t('Context helps the analysis evaluate relevance and structure.', 'Bối cảnh giúp hệ thống đánh giá độ phù hợp và cấu trúc câu trả lời.')}</p>

            {uploaded && <p>{t('Retry uses the saved configuration. Replace the video to change it.', 'Thử lại sẽ dùng cấu hình đã lưu. Đổi video nếu muốn thay đổi.')}</p>}
            <fieldset disabled={!!uploaded} className="space-y-4">
              <div>
                <label className="field-label" htmlFor="it-type">{t('Interview Type', 'Loại phỏng vấn')}</label>
                <select id="it-type" value={meta.interview_type} onChange={(e) => setMeta({ ...meta, interview_type: e.target.value })}>
                  {TYPES.map((typeOpt) => <option key={typeOpt}>{typeOpt}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="it-role">{t('Target Role', 'Vị trí ứng tuyển')}</label>
                <select id="it-role" value={ROLES.includes(meta.target_role) ? meta.target_role : 'Other'} onChange={(e) => setMeta({ ...meta, target_role: e.target.value === 'Other' ? '' : e.target.value })}>
                  {ROLES.map((r) => <option key={r}>{r}</option>)}
                  <option value="">{t('Custom…', 'Tùy chỉnh…')}</option>
                </select>
                {!ROLES.includes(meta.target_role) && (
                  <input
                    type="text"
                    placeholder={t('Enter target role (e.g. DevOps Engineer)', 'Nhập vị trí mục tiêu (vd: DevOps Engineer)')}
                    value={meta.target_role}
                    onChange={(e) => setMeta({ ...meta, target_role: e.target.value })}
                    className="mt-2"
                  />
                )}
              </div>
              <div>
                <label className="field-label" htmlFor="it-level">{t('Experience Level', 'Cấp độ kinh nghiệm')}</label>
                <select id="it-level" value={meta.experience_level} onChange={(e) => setMeta({ ...meta, experience_level: e.target.value })}>
                  {LEVELS.map((l) => <option key={l}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="it-jd">
                  {t('Job Description', 'Mô tả công việc (JD)')} <span className="normal-case tracking-normal text-[var(--text-3)] font-medium">{t('(optional)', '(không bắt buộc)')}</span>
                </label>
                <textarea
                  id="it-jd"
                  placeholder={t('Paste the job description — relevant skills in your answers will be detected.', 'Dán mô tả công việc — các kỹ năng liên quan trong câu trả lời sẽ được nhận diện.')}
                  value={meta.job_description}
                  onChange={(e) => setMeta({ ...meta, job_description: e.target.value })}
                  rows={3}
                />
              </div>
            </fieldset>

            <button className="btn btn-primary btn-lg w-full justify-center mt-6" disabled={!canStart} onClick={startAnalysis}>
              {t('Start Analysis', 'Bắt đầu phân tích')} <ArrowRight size={17} />
            </button>
            {!file && (
              <p className="text-center text-[12px] text-[var(--text-3)] mt-3">{t('Upload a video to enable analysis', 'Tải video lên để bắt đầu phân tích')}</p>
            )}
          </div>
        </div>
      </div>

      {/* Recent interviews */}
      {recent.length > 0 && (
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[var(--border-2)]">
            <div>
              <h2 className="text-[15px] font-bold text-[var(--text)]">Recent Interviews</h2>
              <p className="text-[12px] text-[var(--text-3)] mt-0.5">Pick up where you left off.</p>
            </div>
            <Link to="/history" className="btn btn-ghost btn-sm">View history <ArrowRight size={14} /></Link>
          </div>
          <div className="divide-y divide-[var(--border-2)]">
            {recent.map((i) => (
              <Link key={i.id} to={`/interview/${i.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-[var(--accent-bg)] transition-colors group">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: i.overall_score != null ? scoreTone(i.overall_score) : 'var(--border)', boxShadow: i.overall_score != null ? `0 0 8px ${scoreTone(i.overall_score)}88` : undefined }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-[var(--text)] truncate">{i.title}</p>
                  <p className="text-[12px] text-[var(--text-3)] mt-0.5">{i.target_role || 'General'} · {timeAgo(i.created_at)}</p>
                </div>
                {i.overall_score != null && (
                  <span className="font-bold text-[var(--text)] tabular-nums">
                    {Math.round(i.overall_score)}<span className="text-[var(--text-3)] text-[12px] font-medium">/100</span>
                  </span>
                )}
                <ChevronRight size={15} className="text-[var(--text-3)] group-hover:text-[var(--accent)] transition-colors" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
