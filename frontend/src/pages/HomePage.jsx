import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, Award, Target, Clapperboard, TrendingUp, TrendingDown, Minus,
  Video, Upload, Mic, FileVideo, History, MessagesSquare, RotateCcw,
} from 'lucide-react'
import { getDashboard, getInterviews } from '../api'
import { listLiveSessions } from '../api/live'
import { greeting, timeAgo, scoreTone } from '../utils'
import EmptyState from '../components/EmptyState'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

/* One statistic, sitting directly on the panel grid rather than in its own card. */
function StatCell({ label, value, icon: Icon, tone, hint }) {
  return (
    <div className="relative p-4 sm:p-5 flex flex-col justify-center">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <p className="kicker">{label}</p>
        <Icon size={15} style={{ color: tone || 'var(--accent-2)' }} aria-hidden />
      </div>
      <p
        className="text-[30px] leading-none font-extrabold tracking-tight tabular-nums"
        style={{ fontFamily: 'var(--font-display)', color: tone || 'var(--text)' }}
      >
        {value}
      </p>
      {hint && <p className="text-[11.5px] text-[var(--text-3)] mt-2">{hint}</p>}
    </div>
  )
}

function OverviewSkeleton() {
  return (
    <div className="grid grid-cols-2">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="p-4 sm:p-5">
          <div className="skeleton h-2.5 w-20 mb-4" />
          <div className="skeleton h-7 w-16" />
        </div>
      ))}
    </div>
  )
}

export default function HomePage() {
  const [dash, setDash] = useState(null)
  const [interviews, setInterviews] = useState([])
  const [liveSessions, setLiveSessions] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [d, list, live] = await Promise.all([
          getDashboard().catch(() => null),
          getInterviews(0, 12).catch(() => ({ interviews: [] })),
          listLiveSessions().catch(() => ({ sessions: [] })),
        ])
        if (!active) return
        setDash(d)
        setInterviews(list.interviews || [])
        setLiveSessions(live.sessions || [])
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  // Unify completed Video Analyses + Live Sessions for KPIs & trend
  // Note: /api/live-interviews already returns completed sessions (no `status` field in payload).
  const completedVideos = interviews.filter((i) => i.status === 'completed' && i.overall_score != null)
  const completedLive = liveSessions.filter((s) => (s.status || 'completed') === 'completed' && s.overall_score != null)

  const unifiedCompleted = [
    ...completedVideos.map((i) => ({
      key: `v-${i.id}`,
      kind: 'video',
      score: Number(i.overall_score),
      created_at: i.created_at,
    })),
    ...completedLive.map((s) => ({
      key: `l-${s.id}`,
      kind: 'live',
      score: Number(s.overall_score),
      created_at: s.created_at,
    })),
  ].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))

  const totalCompleted = unifiedCompleted.length
  const hasData = totalCompleted > 0 || (dash?.total_interviews || 0) > 0

  const avgScore = totalCompleted > 0
    ? Math.round(unifiedCompleted.reduce((acc, x) => acc + x.score, 0) / totalCompleted)
    : dash?.average_score != null
      ? Math.round(dash.average_score)
      : null

  const latestScore = totalCompleted > 0
    ? Math.round(unifiedCompleted[unifiedCompleted.length - 1].score)
    : dash?.latest_score != null
      ? Math.round(dash.latest_score)
      : null

  const imp = totalCompleted >= 2
    ? Math.round(unifiedCompleted[unifiedCompleted.length - 1].score - unifiedCompleted[0].score)
    : dash?.improvement ?? null

  const sessionsHint = (() => {
    const v = completedVideos.length
    const l = completedLive.length
    if (v > 0 && l > 0) return `${v} video · ${l} live`
    if (l > 0) return `${l} live ${l === 1 ? 'session' : 'sessions'}`
    return 'Completed recordings'
  })()

  const trend = unifiedCompleted.map((item) => ({
    name: new Date(item.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    score: Math.round(item.score),
    mode: item.kind === 'live' ? 'Live Interview' : 'Video Analysis',
  }))

  // Unified recent activity (videos + live sessions), newest first
  const recent = [
    ...interviews.map((i) => ({
      key: `video-${i.id}`,
      id: i.id,
      kind: 'video',
      title: i.title,
      role: i.target_role || i.interview_type || 'General',
      created_at: i.created_at,
      score: i.overall_score,
      status: i.status,
    })),
    ...liveSessions.map((s) => ({
      key: `live-${s.id}`,
      id: s.id,
      kind: 'live',
      title: `Live Session #${s.id}`,
      role: (s.categories || [])[0] || `${s.total_questions || 1}Q Interview`,
      created_at: s.created_at,
      score: s.overall_score,
      status: s.status || 'completed',
    })),
  ]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 6)

  const ImpIcon = imp > 0 ? TrendingUp : imp < 0 ? TrendingDown : Minus
  const impTone = imp > 0 ? 'var(--success)' : imp < 0 ? 'var(--error)' : undefined
  const latestTone = latestScore != null ? scoreTone(latestScore) : undefined

  return (
    <div className="space-y-6 anim-fade-up">
      {/* ---------- Hero ---------- */}
      <section
        className="relative overflow-hidden rounded-[20px] border border-[var(--border)] px-5 sm:px-8 py-8 sm:py-10"
        style={{
          background:
            'radial-gradient(760px 300px at 88% -30%, var(--hero-glow), transparent 62%),' +
            'radial-gradient(500px 260px at 0% 120%, var(--hero-glow-2), transparent 66%),' +
            'linear-gradient(180deg, rgba(255,255,255,.035), rgba(255,255,255,0) 45%), var(--surface)',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        <span className="glow-burgundy -top-24 -right-16 w-72 h-72 opacity-70" aria-hidden />
        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="kicker mb-3">Interview Intelligence</p>
            <h1 className="display text-[34px] sm:text-[44px] lg:text-[50px] text-[var(--text)]">
              {greeting().replace('.', '')}
              <span className="text-[var(--accent)]">.</span>
            </h1>
            <p className="text-[14.5px] text-[var(--text-2)] mt-3 max-w-lg leading-relaxed">
              Analyze a recorded mock interview across speech, communication, answer quality and delivery —
              then get a specific plan for what to fix next.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link to="/live-interview" className="cta-shine inline-flex items-center gap-2">
              <Mic size={15} aria-hidden /> Start Live Interview
            </Link>
            <Link to={hasData ? '/progress' : '/analyze'} className="btn btn-secondary">
              {hasData ? 'View Progress' : 'Upload Recording'} <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {/* ---------- Bento: start workflows + overview ---------- */}
      <div className="grid lg:grid-cols-5 gap-5 items-stretch">
        <div className="lg:col-span-3 min-w-0">
          <div className="panel-focus p-5 sm:p-6 h-full relative overflow-hidden flex flex-col">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div className="min-w-0">
                <p className="kicker mb-1">Practice Modes</p>
                <h2 className="text-[17px] font-bold text-[var(--text)] tracking-tight">Choose how you want to train</h2>
                <p className="text-[12.5px] text-[var(--text-3)] mt-1">Record a live mock interview, analyze an existing video, or coach with AI.</p>
              </div>
              <span
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border"
                style={{ background: 'var(--grad)', borderColor: 'rgba(255,255,255,.14)', color: '#fff7f0', boxShadow: '0 8px 22px rgba(129,11,56,.4)' }}
                aria-hidden
              >
                <Video size={18} />
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 flex-1">
              {/* ---- OPTION 1: Video Upload ---- */}
              <div className="rounded-xl border p-4 flex flex-col min-w-0 card-hover" style={{ borderColor: 'var(--border-2)', background: 'var(--surface-2)' }}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center border shrink-0"
                    style={{ background: 'var(--accent-bg)', borderColor: 'rgba(194,20,79,.28)', color: 'var(--accent)' }}
                    aria-hidden
                  >
                    <Upload size={17} />
                  </span>
                  <span className="badge badge-gray">STAR · Speech</span>
                </div>
                <h3 className="text-[14.5px] font-bold text-[var(--text)]">Upload Video</h3>
                <p className="text-[12.5px] text-[var(--text-2)] mt-1 mb-4 leading-relaxed flex-1">
                  Analyze a recorded interview for pace, filler words, STAR structure and delivery.
                </p>
                <Link to="/analyze" className="btn btn-secondary btn-sm w-full justify-center">
                  Upload Video <ArrowRight size={14} aria-hidden />
                </Link>
              </div>

              {/* ---- OPTION 2: Live AI Interview ---- */}
              <div
                className="rounded-xl border p-4 flex flex-col min-w-0 relative overflow-hidden group card-hover"
                style={{
                  borderColor: 'rgba(194,20,79,.36)',
                  background: 'linear-gradient(160deg, rgba(129,11,56,.22), rgba(84,26,26,.16))',
                }}
              >
                <span className="glow-burgundy -top-12 -right-8 w-40 h-40 opacity-40 group-hover:opacity-70 transition-opacity" aria-hidden />
                <div className="flex items-center justify-between gap-2 mb-3 relative">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center border shrink-0"
                    style={{ background: 'var(--grad)', borderColor: 'rgba(255,255,255,.16)', color: '#fff7f0', boxShadow: '0 6px 18px rgba(129,11,56,.45)' }}
                    aria-hidden
                  >
                    <Mic size={17} />
                  </span>
                  <span className="badge badge-indigo">Real-time Mic</span>
                </div>
                <h3 className="text-[14.5px] font-bold text-[var(--text)] relative">Live Interview</h3>
                <p className="text-[12.5px] text-[var(--text-2)] mt-1 mb-4 leading-relaxed flex-1 relative">
                  Answer curated questions live with your microphone and receive instant scoring.
                </p>
                <Link to="/live-interview" className="btn btn-primary btn-sm w-full justify-center relative">
                  Start Live <ArrowRight size={14} aria-hidden />
                </Link>
              </div>
            </div>

            {/* Quick AI Coach bar */}
            <Link
              to="/coach"
              className="mt-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--border-2)] bg-[var(--surface-2)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)] transition-colors group min-w-0"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                  style={{ background: 'var(--accent-bg)', borderColor: 'rgba(194,20,79,.26)', color: 'var(--accent)' }}
                  aria-hidden
                >
                  <MessagesSquare size={15} />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[var(--text)] truncate">Need quick feedback before recording?</p>
                  <p className="text-[11.5px] text-[var(--text-3)] truncate">Practice answers and reduce filler words with AI Coach.</p>
                </div>
              </div>
              <span className="text-[12px] font-bold text-[var(--accent)] inline-flex items-center gap-1 shrink-0">
                Open Coach <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-2 min-w-0">
          <div className="panel h-full overflow-hidden flex flex-col">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-2)]">
              <div>
                <h2 className="text-[15px] font-bold text-[var(--text)]">Performance Overview</h2>
                <p className="text-[11.5px] text-[var(--text-3)] mt-0.5">Across video analyses &amp; live sessions</p>
              </div>
              {hasData && <Link to="/progress" className="text-[12px] font-semibold text-[var(--accent)] hover:underline">Details</Link>}
            </div>

            {loading ? (
              <OverviewSkeleton />
            ) : hasData ? (
              <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-2)] [&>*:nth-child(1)]:border-t-0 [&>*:nth-child(2)]:border-t-0 flex-1">
                <StatCell
                  label="Average Score"
                  value={avgScore != null ? avgScore : '—'}
                  icon={Award}
                  hint="Across all sessions"
                />
                <StatCell
                  label="Completed"
                  value={totalCompleted}
                  icon={Clapperboard}
                  hint={sessionsHint}
                />
                <StatCell
                  label="Latest Score"
                  value={latestScore != null ? latestScore : '—'}
                  icon={Target}
                  tone={latestTone}
                  hint="Most recent result"
                />
                <StatCell
                  label="Improvement"
                  value={imp != null ? `${imp > 0 ? '+' : ''}${imp}` : '—'}
                  icon={ImpIcon}
                  tone={impTone}
                  hint={imp != null ? (imp > 0 ? 'Trending up' : imp < 0 ? 'Trending down' : 'Holding steady') : 'Need 2+ sessions'}
                />
              </div>
            ) : (
              <EmptyState
                compact
                icon={Award}
                title="No interview data yet"
                description="Complete a video analysis or live interview to start tracking performance."
                action={<Link to="/live-interview" className="btn btn-primary btn-sm">Start Live Interview <ArrowRight size={14} aria-hidden /></Link>}
              />
            )}
          </div>
        </div>
      </div>

      {/* ---------- Recent activity ---------- */}
      <div className="panel overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[var(--border-2)]">
          <div className="flex items-center gap-3">
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
              style={{ background: 'var(--accent-bg)', borderColor: 'rgba(194,20,79,.26)', color: 'var(--accent)' }}
              aria-hidden
            >
              <History size={16} />
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-[var(--text)]">Recent Activity</h2>
              {!loading && recent.length > 0 && (
                <p className="text-[11.5px] text-[var(--text-3)] mt-0.5">
                  {recent.length === 1 ? 'Your latest session' : `${recent.length} most recent video & live sessions`}
                </p>
              )}
            </div>
          </div>
          <Link to="/history" className="btn btn-ghost btn-sm">
            View all <ArrowRight size={14} aria-hidden />
          </Link>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2].map((i) => <div key={i} className="skeleton h-11" />)}
          </div>
        ) : recent.length === 0 ? (
          <EmptyState
            compact
            icon={FileVideo}
            title="No interviews yet"
            description="Your completed video analyses and live sessions will appear here."
            action={<Link to="/analyze" className="btn btn-primary btn-sm">Analyze Interview <ArrowRight size={14} aria-hidden /></Link>}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Role / Topic</th>
                  <th>Date</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((i) => (
                  <tr key={i.key}>
                    <td className="max-w-[260px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`badge shrink-0 ${i.kind === 'live' ? 'badge-indigo' : 'badge-gray'}`}>
                          {i.kind === 'live' ? 'Live' : 'Video'}
                        </span>
                        <span className="font-semibold text-[var(--text)] truncate">{i.title}</span>
                      </div>
                    </td>
                    <td className="text-[var(--text-2)] max-w-[180px] truncate">{i.role || '—'}</td>
                    <td className="text-[var(--text-3)] whitespace-nowrap">{timeAgo(i.created_at)}</td>
                    <td>
                      {i.score != null ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="font-bold text-[var(--text)] tabular-nums">{Math.round(i.score)}</span>
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ background: scoreTone(i.score), boxShadow: `0 0 8px ${scoreTone(i.score)}88` }}
                            aria-hidden
                          />
                        </span>
                      ) : <span className="text-[var(--text-3)]">—</span>}
                    </td>
                    <td>
                      <span className={`badge ${i.status === 'completed' ? 'badge-green' : i.status === 'processing' ? 'badge-indigo' : i.status === 'failed' ? 'badge-red' : 'badge-gray'}`}>
                        {i.status === 'completed' ? 'Completed' : i.status === 'failed' ? 'Failed' : i.status}
                      </span>
                    </td>
                    <td className="text-right">
                      {i.status === 'completed' && i.kind === 'video' ? (
                        <Link to={`/interview/${i.id}`} className="btn btn-secondary btn-sm">View Report</Link>
                      ) : i.kind === 'live' ? (
                        <Link to="/history" className="btn btn-secondary btn-sm">View in History</Link>
                      ) : i.status === 'failed' ? (
                        <Link to="/analyze" className="btn btn-ghost btn-sm text-[var(--text-2)]">
                          <RotateCcw size={13} aria-hidden /> Retry
                        </Link>
                      ) : (
                        <span className="text-[12px] text-[var(--text-3)]">In progress</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---------- Trend ---------- */}
      {hasData && trend.length > 1 && (
        <div className="panel p-5">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-[15px] font-bold text-[var(--text)]">Performance Trend</h2>
              <p className="text-[12px] text-[var(--text-3)] mt-0.5">Overall score across your completed video &amp; live sessions</p>
            </div>
            {(() => {
              const up = trend[trend.length - 1].score > trend[0].score
              const down = trend[trend.length - 1].score < trend[0].score
              return (
                <span className={`badge ${up ? 'badge-green' : down ? 'badge-red' : 'badge-gray'}`}>
                  {up ? <TrendingUp size={11} aria-hidden /> : down ? <TrendingDown size={11} aria-hidden /> : <Minus size={11} aria-hidden />}
                  {up ? 'Improving' : down ? 'Declining' : 'Stable'}
                </span>
              )
            })()}
          </div>
          <ResponsiveContainer width="100%" height={235}>
            <AreaChart data={trend} margin={{ top: 8, right: 12, bottom: 0, left: -24 }}>
              <defs>
                <linearGradient id="homeTrend" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#c2144f" stopOpacity={0.34} />
                  <stop offset="100%" stopColor="#c2144f" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-2)" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: 'var(--text-3)', fontSize: 11.5 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-3)', fontSize: 11.5 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border-strong)', borderRadius: 12, fontSize: 12.5, boxShadow: 'var(--shadow-md)' }}
                labelStyle={{ color: 'var(--text-2)', fontWeight: 600 }}
                itemStyle={{ color: 'var(--text)' }}
                formatter={(val, _name, props) => [`${val}/100`, props?.payload?.mode || 'Score']}
              />
              <Area
                type="monotone"
                dataKey="score"
                stroke="#c2144f"
                strokeWidth={2.5}
                fill="url(#homeTrend)"
                dot={{ r: 4, fill: 'var(--surface)', stroke: '#c2144f', strokeWidth: 2 }}
                activeDot={{ r: 5.5, fill: '#c2144f', stroke: 'var(--surface)', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
