import { Link } from 'react-router-dom'
import { ArrowRight, AlertCircle, CheckCircle2, Gauge, Home as HomeIcon, ListChecks, MessageSquareText, RotateCcw } from 'lucide-react'
import { scoreTone, formatDuration } from '../../utils'
import { apiUrl } from '../../api'
import ScoreRing from '../ScoreRing'
import MetricCard from '../MetricCard'
import PracticeFocus from './PracticeFocus'

export default function ResultsView({ report, onRestart }) {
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
            <PracticeFocus report={report}/>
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
          <p className="text-[12px] text-[var(--text-3)] mt-0.5">Your answer and the scoring reference</p>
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
                  {r.ml_prediction?.available && Number.isFinite(r.ml_prediction.predicted_score) && (
                    <p className="mt-3 text-xs text-[var(--text-2)]">
                      {r.ml_prediction.model_type} · {r.ml_prediction.predicted_score}/100
                      {r.ml_prediction.model_version === 'practice-en-1' ? ' · Experimental baseline (30 examples)' : ' · ML estimate'}
                      {' · Excluded from final score'}
                    </p>
                  )}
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
