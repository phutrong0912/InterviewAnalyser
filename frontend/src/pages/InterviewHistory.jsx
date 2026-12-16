import useDialogFocus from '../useDialogFocus'
import PracticeFocus from '../components/live/PracticeFocus'
import SourceStatus from '../components/SourceStatus'
import { useLanguage } from '../language'
import { useSessions } from '../useSessions'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  Search, Trash2, ArrowUpDown, Clapperboard, ArrowRight, Filter, RotateCcw,
  GitCompareArrows, Mic, X, CheckCircle2, AlertCircle, Video,
} from 'lucide-react'
import { deleteInterview, apiUrl } from '../api'
import { getLiveReport, deleteLiveSession } from '../api/live'
import EmptyState from '../components/EmptyState'
import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../components/Toast'
import { parseIso, formatDate, formatDuration, timeAgo, scoreTone } from '../utils'

function matchesDate(row, date) {
  return !date || parseIso(row.created_at)?.toDateString() === new Date(date + 'T00:00:00').toDateString()
}

function ScoreCell({ value }) {
  if (value == null) return <span className="text-[var(--text-3)]">—</span>
  const tone = scoreTone(value)
  return (
    <span className="inline-flex items-center gap-2 font-bold text-[var(--text)] tabular-nums">
      {Math.round(value)}
      <span className="w-2 h-2 rounded-full" style={{ background: tone, boxShadow: `0 0 8px ${tone}88` }} />
    </span>
  )
}

/* --------------------- Side-by-side Comparison Modal --------------------- */

function CompareModal({ a, b, onClose }) {
  const dialog = useDialogFocus(!!a && !!b, onClose)
  if (!a || !b) return null

  const metrics = [
    { label: 'Overall Score', key: 'overall_score' },
    { label: 'Communication', key: 'communication_score' },
    { label: 'Answer Quality', key: 'answer_quality_score' },
    { label: 'Clarity', key: 'clarity_score' },
    { label: 'Fluency', key: 'fluency_score' },
    { label: 'Speaking Pace', key: 'speaking_pace_score' },
    { label: 'Vocabulary', key: 'vocabulary_score' },
    { label: 'Relevance', key: 'relevance_score' },
    { label: 'Speaking Rate (WPM)', key: 'words_per_minute', neutral: true },
    { label: 'Filler Rate (/min)', key: 'filler_rate', lowerIsBetter: true, decimals: 1 },
  ]

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 anim-fade-in" ref={dialog} role="dialog" aria-modal="true" aria-label="Compare interviews">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[4px]" onClick={onClose} aria-hidden />
      <div className="modal-card relative z-10 w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden anim-fade-up">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-2)]">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg flex items-center justify-center border" style={{ background: 'var(--accent-bg)', borderColor: 'rgba(194,20,79,.3)', color: 'var(--accent)' }}>
              <GitCompareArrows size={15} aria-hidden />
            </span>
            <div>
              <h2 className="text-[15.5px] font-bold text-[var(--text)]">Side-by-Side Comparison</h2>
              <p className="text-[11.5px] text-[var(--text-3)]">Delta shows Interview B vs Interview A</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--accent-bg-2)] cursor-pointer" aria-label="Close comparison">
            <X size={16} aria-hidden />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              { tag: 'Interview A', item: a },
              { tag: 'Interview B', item: b },
            ].map(({ tag, item }) => (
              <div key={item.id} className="p-3.5 rounded-xl border border-[var(--border-2)] bg-[var(--surface-2)]">
                <p className="kicker mb-1">{tag}</p>
                <p className="text-[13.5px] font-bold text-[var(--text)] truncate">{item.title}</p>
                <p className="text-[11.5px] text-[var(--text-3)] mt-0.5">{item.target_role || 'General'} · {formatDate(item.created_at)}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[var(--border-2)] overflow-hidden">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th className="text-right">A</th>
                  <th className="text-right">B</th>
                  <th className="text-right">Delta</th>
                </tr>
              </thead>
              <tbody>
                {metrics.map((m) => {
                  const va = a[m.key]
                  const vb = b[m.key]
                  const fmt = (v) => (v == null ? '—' : m.decimals ? Number(v).toFixed(m.decimals) : Math.round(v))
                  const diff = va != null && vb != null ? Number((vb - va).toFixed(m.decimals || 0)) : null
                  const good = diff != null && diff !== 0 && !m.neutral ? (m.lowerIsBetter ? diff < 0 : diff > 0) : null
                  return (
                    <tr key={m.key}>
                      <td className="font-medium text-[var(--text-2)]">{m.label}</td>
                      <td className="text-right font-bold tabular-nums text-[var(--text)]">{fmt(va)}</td>
                      <td className="text-right font-bold tabular-nums text-[var(--text)]">{fmt(vb)}</td>
                      <td className="text-right tabular-nums">
                        {diff == null ? (
                          <span className="text-[var(--text-3)]">—</span>
                        ) : diff === 0 ? (
                          <span className="badge badge-gray">0</span>
                        ) : (
                          <span className={`badge ${good === null ? 'badge-gray' : good ? 'badge-green' : 'badge-red'}`}>
                            {diff > 0 ? `+${diff}` : diff}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/* ---------------------- Live Session Report Modal ------------------------ */

function LiveReportModal({ report, loading, onClose }) {
  const dialog = useDialogFocus(!!report || loading, onClose)
  if (!report && !loading) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 anim-fade-in" ref={dialog} role="dialog" aria-modal="true" aria-label="Live interview report">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[4px]" onClick={onClose} aria-hidden />
      <div className="modal-card relative z-10 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden anim-fade-up">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-2)]">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg flex items-center justify-center border" style={{ background: 'var(--accent-bg)', borderColor: 'rgba(194,20,79,.3)', color: 'var(--accent)' }}>
              <Mic size={15} aria-hidden />
            </span>
            <div>
              <h2 className="text-[15.5px] font-bold text-[var(--text)]">Live Interview Report {report ? `#${report.id}` : ''}</h2>
              {report?.created_at && <p className="text-[11.5px] text-[var(--text-3)]">{formatDate(report.created_at)} · {report.total_questions} questions</p>}
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--accent-bg-2)] cursor-pointer" aria-label="Close report">
            <X size={16} aria-hidden />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {loading ? (
            <div className="space-y-3">
              <div className="skeleton h-20" />
              <div className="skeleton h-32" />
            </div>
          ) : report && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Overall', val: report.overall_score },
                  { label: 'Technical', val: report.technical_score },
                  { label: 'Communication', val: report.communication_score },
                  { label: 'Speech', val: report.speech_score },
                ].map((m) => (
                  <div key={m.label} className="p-3.5 rounded-xl border border-[var(--border-2)] bg-[var(--surface-2)]">
                    <p className="kicker mb-1">{m.label}</p>
                    <p className="text-[24px] font-extrabold tabular-nums leading-none" style={{ fontFamily: 'var(--font-display)', color: m.val != null ? scoreTone(m.val) : 'var(--text)' }}>
                      {m.val != null ? Math.round(m.val) : '—'}
                    </p>
                  </div>
                ))}
              </div>

              <PracticeFocus report={report}/>
              {report.overall_feedback && (
                <p className="text-[13.5px] text-[var(--text-2)] leading-relaxed">{report.overall_feedback}</p>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-xl border border-[var(--border-2)] bg-[var(--surface-2)]">
                  <p className="text-[13px] font-bold text-[var(--text)] mb-2 flex items-center gap-1.5">
                    <CheckCircle2 size={14} className="text-[var(--success)]" aria-hidden /> Strengths
                  </p>
                  <ul className="space-y-1.5 text-[12.5px] text-[var(--text-2)]">
                    {(report.strengths || []).map((s, idx) => <li key={idx}>• {s}</li>)}
                  </ul>
                </div>
                <div className="p-4 rounded-xl border border-[var(--border-2)] bg-[var(--surface-2)]">
                  <p className="text-[13px] font-bold text-[var(--text)] mb-2 flex items-center gap-1.5">
                    <AlertCircle size={14} className="text-[var(--warn)]" aria-hidden /> Areas to improve
                  </p>
                  <ul className="space-y-1.5 text-[12.5px] text-[var(--text-2)]">
                    {(report.areas_for_improvement || []).map((s, idx) => <li key={idx}>• {s}</li>)}
                  </ul>
                </div>
              </div>

              <div className="space-y-3">
                <p className="kicker">Question-by-question</p>
                {(report.results || []).map((r, i) => (
                  <div key={i} className="p-4 rounded-xl border border-[var(--border-2)] bg-[var(--surface-2)] space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[13.5px] font-bold text-[var(--text)]">{i + 1}. {r.question}</p>
                      <span className="font-extrabold tabular-nums shrink-0" style={{ color: scoreTone(r.answer_score ?? 0) }}>
                        {Math.round(r.answer_score ?? 0)}/100
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[var(--text-2)] leading-relaxed">
                      <span className="font-semibold text-[var(--text)]">Your answer: </span>
                      {r.candidate_answer || <span className="italic text-[var(--text-3)]">(no answer captured)</span>}
                    </p>
                    {r.audio_url && (
                      <audio className="w-full" controls preload="none" src={apiUrl(r.audio_url)} aria-label={`Playback for answer ${i + 1}`} />
                    )}
                    {r.feedback && <p className="text-[12px] text-[var(--text-3)]">{r.feedback}</p>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

/* --------------------------------- Page ---------------------------------- */

export default function InterviewHistory() {
  const { t } = useLanguage()
  const toast = useToast()
  const liveId = Number(new URLSearchParams(location.search).get('live'))
  const [tab, setTab] = useState(liveId > 0 ? 'live' : 'video')
  const sources = useSessions()
  const { loading, error } = sources[tab]
  const rows = sources.video.rows
  const [date, setDate] = useState('')
  const liveRows = sources.live.rows.filter(row => matchesDate(row, date))
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('date')
  const [deleting, setDeleting] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null) // { kind: 'video' | 'live', item }
  const [compareIds, setCompareIds] = useState([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [selectedLive, openLiveSession] = useState(Number.isSafeInteger(liveId) && liveId > 0 ? liveId : null)
  const [liveReport, setLiveReport] = useState(null)
  const liveReportLoading = !!selectedLive && liveReport?.id !== selectedLive

  useEffect(() => {
    if (!selectedLive || selectedLive === liveReport?.id) return
    let active = true
    getLiveReport(selectedLive).then(rep => {
      if (rep?.id !== selectedLive) throw new Error()
      if (active) setLiveReport(rep)
    }).catch(() => {
      if (active) {
        openLiveSession(null)
        toast.error('Could not load live session report')
      }
    })
    return () => { active = false }
  }, [selectedLive, liveReport?.id, toast])

  const filtered = useMemo(() => {
    let out = rows.filter((i) => {
      const q = query.toLowerCase()
      const matchQ = !q || (i.title || '').toLowerCase().includes(q) || (i.target_role || '').toLowerCase().includes(q)
      const matchS = status === 'all' || i.status === status
      return matchQ && matchS && matchesDate(i, date)
    })
    const val = (i) => {
      if (sort === 'score') return i.overall_score ?? -1
      if (sort === 'comm') return i.communication_score ?? -1
      if (sort === 'answer') return i.answer_quality_score ?? -1
      return new Date(i.created_at).getTime()
    }
    out = out.sort((a, b) => val(b) - val(a))
    return out
  }, [rows, query, status, sort, date])

  const toggleCompare = (id) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 2) return [prev[1], id]
      return [...prev, id]
    })
  }

  const comparePair = useMemo(() => {
    if (compareIds.length !== 2) return [null, null]
    return [
      rows.find((r) => r.id === compareIds[0]) || null,
      rows.find((r) => r.id === compareIds[1]) || null,
    ]
  }, [compareIds, rows])

  const confirmRemove = async () => {
    if (!pendingDelete) return
    const { kind, item } = pendingDelete
    setDeleting(`${kind}-${item.id}`)
    try {
      if (kind === 'live') {
        await deleteLiveSession(item.id)
        toast.success(`Deleted Live Session #${item.id}`)
      } else {
        await deleteInterview(item.id)
        setCompareIds((prev) => prev.filter((x) => x !== item.id))
        toast.success(`Deleted "${item.title}"`)
      }
      setPendingDelete(null)
      sources[kind].retry()
    } catch {
      toast.error('Could not delete item. Please try again.')
    } finally {
      setDeleting(null)
    }
  }

  const hasFilters = Boolean(date || query.trim()) || status !== 'all'
  const clearFilters = () => { setDate(''); setQuery(''); setStatus('all') }
  const completed = rows.filter((i) => i.status === 'completed').length

  return (
    <div className="space-y-6 anim-fade-up">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker mb-2">{t('Archive', 'Lưu trữ')}</p>
          <h1 className="display text-[28px] sm:text-[34px] text-[var(--text)]">
            {t('Interview History', 'Lịch sử phỏng vấn')}<span className="text-[var(--accent)]">.</span>
          </h1>
          <p className="text-[13.5px] text-[var(--text-2)] mt-2">
            {sources.video.error || sources.live.error || sources.live.loading || sources.video.loading ? t('Session counts unavailable', 'Chưa tải được số lượng phiên') : rows.length || sources.live.rows.length
              ? t(
                `${rows.length} video ${rows.length === 1 ? 'analysis' : 'analyses'} (${completed} completed) · ${sources.live.rows.length} live ${sources.live.rows.length === 1 ? 'session' : 'sessions'}`,
                `${rows.length} phân tích video (${completed} hoàn thành) · ${sources.live.rows.length} phiên trực tiếp`,
              )
              : t('Track every video analysis and live mock interview', 'Theo dõi mọi bản phân tích video và buổi phỏng vấn trực tiếp')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'video' && compareIds.length === 2 && (
            <button type="button" onClick={() => setCompareOpen(true)} className="btn btn-secondary">
              <GitCompareArrows size={15} aria-hidden /> {t('Compare (2)', 'So sánh (2)')}
            </button>
          )}
          <Link to={tab === 'live' ? '/live-interview' : '/analyze'} className="btn btn-primary">
            {tab === 'live' ? t('New Live Interview', 'Phỏng vấn mới') : t('New Analysis', 'Phân tích mới')} <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </header>

      <SourceStatus sources={sources}/>
      <label className="flex flex-wrap items-center gap-3">{t('Session date', 'Ngày thực hiện')}
        <input type="date" className="max-w-full" value={date} onChange={e => setDate(e.target.value)}/>
        {date && <button className="btn btn-secondary" onClick={() => setDate('')}>{t('All dates', 'Tất cả ngày')}</button>}
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex max-sm:flex-col rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] p-1 gap-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'video'}
            onClick={() => setTab('video')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[9px] text-[13px] font-bold transition-all cursor-pointer ${
              tab === 'video' ? 'text-[#fff7f0]' : 'text-[var(--text-2)] hover:text-[var(--text)]'
            }`}
            style={tab === 'video' ? { background: 'var(--grad)', boxShadow: '0 4px 14px rgba(129,11,56,.35)' } : undefined}
          >
            <Video size={14} aria-hidden /> {t('Video Analyses', 'Phân tích Video')}
            <span className="text-[11px] opacity-80 tabular-nums">({sources.video.error || sources.video.loading ? '—' : rows.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'live'}
            onClick={() => setTab('live')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[9px] text-[13px] font-bold transition-all cursor-pointer ${
              tab === 'live' ? 'text-[#fff7f0]' : 'text-[var(--text-2)] hover:text-[var(--text)]'
            }`}
            style={tab === 'live' ? { background: 'var(--grad)', boxShadow: '0 4px 14px rgba(129,11,56,.35)' } : undefined}
          >
            <Mic size={14} aria-hidden /> {t('Live Sessions', 'Phiên trực tiếp')}
            <span className="text-[11px] opacity-80 tabular-nums">({sources.live.error || sources.live.loading ? '—' : sources.live.rows.length})</span>
          </button>
        </div>

        {tab === 'video' && completed >= 2 && (
          <p className="text-[12px] text-[var(--text-3)]">
            {compareIds.length === 0
              ? 'Select any 2 completed interviews to compare side by side.'
              : compareIds.length === 1
                ? 'Select 1 more completed interview to compare.'
                : '2 interviews selected — click Compare (2) above.'}
          </p>
        )}
      </div>

      {tab === 'video' ? (
        <>
          {/* Toolbar */}
          <div className="panel p-3 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-3)]" aria-hidden />
              <input
                type="search"
                placeholder="Search by title or role…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="!pl-10"
                aria-label="Search interviews"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>select]:!w-full">
              <Filter size={14} className="text-[var(--text-3)] hidden sm:block" aria-hidden />
              <select className="!w-auto min-w-[150px]" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
                <option value="all">All statuses</option>
                <option value="completed">Completed</option>
                <option value="processing">Processing</option>
                <option value="failed">Failed</option>
                <option value="uploaded">Uploaded</option>
              </select>
              <select className="!w-auto min-w-[160px]" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
                <option value="date">Sort · Newest</option>
                <option value="score">Sort · Overall score</option>
                <option value="comm">Sort · Communication</option>
                <option value="answer">Sort · Answer quality</option>
              </select>
            </div>
          </div>

          {/* Table / Mobile cards */}
          <div className="panel overflow-hidden">
            {error ? null : loading ? (
              <div className="p-5 space-y-3">
                {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12" />)}
              </div>
            ) : filtered.length === 0 ? (
              rows.length === 0 ? (
                <EmptyState
                  icon={Clapperboard}
                  title="No interviews yet"
                  description="Your interview history will appear here after your first analysis."
                  action={<Link to="/analyze" className="btn btn-primary">Analyze Interview <ArrowRight size={15} aria-hidden /></Link>}
                />
              ) : (
                <EmptyState
                  compact
                  icon={Search}
                  title="No matching interviews"
                  description="Try a different search term or reset your active filters."
                  action={hasFilters && (
                    <button type="button" onClick={clearFilters} className="btn btn-secondary btn-sm">
                      <RotateCcw size={13} aria-hidden /> Clear filters
                    </button>
                  )}
                />
              )
            ) : (
              <>
                {/* Mobile card list */}
                <div className="md:hidden divide-y divide-[var(--border-2)]">
                  {filtered.map((i) => (
                    <div key={i.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {i.status === 'completed' && (
                            <input
                              type="checkbox"
                              className="w-4 h-4 mt-1 shrink-0"
                              checked={compareIds.includes(i.id)}
                              onChange={() => toggleCompare(i.id)}
                              aria-label={`Select ${i.title} for comparison`}
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--text)] truncate">{i.title}</p>
                            <p className="text-[12px] text-[var(--text-3)] mt-0.5">
                              {i.target_role || 'General'} · <span title={formatDate(i.created_at)}>{timeAgo(i.created_at)}</span>
                            </p>
                          </div>
                        </div>
                        <span className={`badge shrink-0 ${i.status === 'completed' ? 'badge-green' : i.status === 'processing' ? 'badge-indigo' : i.status === 'failed' ? 'badge-red' : 'badge-gray'}`}>
                          {i.is_demo ? 'Sample' : i.status === 'completed' ? 'Completed' : i.status}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 rounded-xl p-2.5 bg-[var(--surface-2)] border border-[var(--border-2)]">
                        <div>
                          <p className="kicker">Score</p>
                          <div className="mt-1"><ScoreCell value={i.overall_score} /></div>
                        </div>
                        <div>
                          <p className="kicker">Comm</p>
                          <div className="mt-1"><ScoreCell value={i.communication_score} /></div>
                        </div>
                        <div>
                          <p className="kicker">Answers</p>
                          <div className="mt-1"><ScoreCell value={i.answer_quality_score} /></div>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        {i.status === 'completed' && (
                          <Link to={`/interview/${i.id}`} className="btn btn-secondary btn-sm flex-1 justify-center">
                            View Report <ArrowRight size={13} aria-hidden />
                          </Link>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm text-[var(--text-3)] hover:text-[var(--error)] hover:bg-[var(--error-bg)]"
                          disabled={deleting === `video-${i.id}`}
                          onClick={() => setPendingDelete({ kind: 'video', item: i })}
                          aria-label={`Delete ${i.title}`}
                        >
                          <Trash2 size={14} aria-hidden />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="hidden md:block table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th className="w-10"><span className="sr-only">Compare</span></th>
                        <th>Interview</th>
                        <th>Role</th>
                        <th>Date</th>
                        <th>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-2)] transition-colors"
                            onClick={() => setSort(sort === 'score' ? 'date' : 'score')}
                          >
                            Score <ArrowUpDown size={11} aria-hidden />
                          </button>
                        </th>
                        <th>Communication</th>
                        <th>Answer Quality</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((i) => (
                        <tr key={i.id}>
                          <td>
                            {i.status === 'completed' && (
                              <input
                                type="checkbox"
                                className="w-4 h-4"
                                checked={compareIds.includes(i.id)}
                                onChange={() => toggleCompare(i.id)}
                                aria-label={`Select ${i.title} for comparison`}
                              />
                            )}
                          </td>
                          <td className="max-w-[240px]">
                            <p className="font-semibold text-[var(--text)] truncate">{i.title}</p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className={`badge ${i.status === 'completed' ? 'badge-green' : i.status === 'processing' ? 'badge-indigo' : i.status === 'failed' ? 'badge-red' : 'badge-gray'}`}>
                                {i.status === 'completed' ? 'Completed' : i.status}
                              </span>
                              {i.is_demo && <span className="badge badge-amber">Demo</span>}
                            </div>
                          </td>
                          <td className="text-[var(--text-2)] whitespace-nowrap">{i.target_role || '—'}</td>
                          <td className="text-[var(--text-3)] whitespace-nowrap" title={formatDate(i.created_at)}>{timeAgo(i.created_at)}</td>
                          <td><ScoreCell value={i.overall_score} /></td>
                          <td><ScoreCell value={i.communication_score} /></td>
                          <td><ScoreCell value={i.answer_quality_score} /></td>
                          <td>
                            <div className="flex items-center justify-end gap-1.5">
                              {i.status === 'completed' && (
                                <Link to={`/interview/${i.id}`} className="btn btn-secondary btn-sm">View</Link>
                              )}
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm text-[var(--text-3)] hover:text-[var(--error)] hover:bg-[var(--error-bg)]"
                                disabled={deleting === `video-${i.id}`}
                                onClick={() => setPendingDelete({ kind: 'video', item: i })}
                                aria-label={`Delete ${i.title}`}
                              >
                                <Trash2 size={14} aria-hidden />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        /* ---------- Live Sessions tab ---------- */
        <div className="panel overflow-hidden">
          {error ? null : loading ? (
            <div className="p-5 space-y-3">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton h-12" />)}
            </div>
          ) : liveRows.length === 0 ? (
            <EmptyState
              icon={Mic}
              title={date ? "No completed live sessions on this date" : "No live sessions yet"}
              description="Complete a Live AI Interview to review your scores, feedback, and saved audio here."
              action={<Link to="/live-interview" className="btn btn-primary">Start Live Interview <ArrowRight size={15} aria-hidden /></Link>}
            />
          ) : (
            <div className="table-wrap live-list">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Session</th>
                    <th>Topics</th>
                    <th>Date</th>
                    <th>Overall</th>
                    <th>Technical</th>
                    <th>Speech</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {liveRows.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <p className="font-semibold text-[var(--text)]">Live Session #{s.id}</p>
                        <p className="text-[11.5px] text-[var(--text-3)] mt-0.5">
                          {s.total_questions} {s.total_questions === 1 ? 'question' : 'questions'}
                          {s.duration_s ? ` · ${formatDuration(s.duration_s)}` : ''}
                        </p>
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1 max-w-[240px]">
                          {(s.categories || []).slice(0, 2).map((c) => <span key={c} className="badge badge-violet">{c}</span>)}
                          {(s.categories || []).length > 2 && <span className="badge badge-gray">+{s.categories.length - 2}</span>}
                        </div>
                      </td>
                      <td className="text-[var(--text-3)] whitespace-nowrap" title={formatDate(s.created_at)}>{timeAgo(s.created_at)}</td>
                      <td><ScoreCell value={s.overall_score} /></td>
                      <td><ScoreCell value={s.technical_score} /></td>
                      <td><ScoreCell value={s.speech_score} /></td>
                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" onClick={() => openLiveSession(s.id)} className="btn btn-secondary btn-sm">View</button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm text-[var(--text-3)] hover:text-[var(--error)] hover:bg-[var(--error-bg)]"
                            disabled={deleting === `live-${s.id}`}
                            onClick={() => setPendingDelete({ kind: 'live', item: s })}
                            aria-label={`Delete Live Session #${s.id}`}
                          >
                            <Trash2 size={14} aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <CompareModal
        a={compareOpen ? comparePair[0] : null}
        b={compareOpen ? comparePair[1] : null}
        onClose={() => setCompareOpen(false)}
      />

      <LiveReportModal
        report={liveReport}
        loading={liveReportLoading}
        onClose={() => { setLiveReport(null); openLiveSession(null) }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete?.kind === 'live' ? `Delete Live Session #${pendingDelete.item.id}?` : `Delete "${pendingDelete?.item?.title || 'interview'}"?`}
        description="This permanently removes this session and its analysis report."
        confirmLabel="Delete"
        tone="danger"
        busy={Boolean(deleting)}
        onConfirm={confirmRemove}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
