import { formatDate } from '../utils'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TrendingUp, TrendingDown, Clapperboard, Award, ArrowRight, LineChart as LineChartIcon, Minus } from 'lucide-react'
import { useSessions } from '../useSessions'
import { summarize } from '../sessions'
import { useLanguage } from '../language'
import SourceStatus from '../components/SourceStatus'
import EmptyState from '../components/EmptyState'
import { LineChart, Line, AreaChart, Area, ReferenceLine, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

function Kpi({ label, value, sub, icon: Icon, tone }) {
  return (
    <div className="px-5 py-4">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <p className="kicker">{label}</p>
        <Icon size={15} style={{ color: tone || 'var(--accent-2)' }} />
      </div>
      <p className="text-[28px] font-extrabold tracking-tight leading-none tabular-nums" style={{ fontFamily: 'var(--font-display)', color: tone || 'var(--text)' }}>
        {value}
      </p>
      {sub && <p className="text-[11.5px] text-[var(--text-3)] mt-2 truncate">{sub}</p>}
    </div>
  )
}

const tooltipStyle = {
  background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12.5, boxShadow: 'var(--shadow-md)',
}

function TrendCard({ title, subtitle, data, lines, domain, height = 190 }) {
  return (
    <div className="panel p-5">
      <p className="text-[14px] font-bold text-[var(--text)]">{title}</p>
      <p className="text-[11.5px] text-[var(--text-3)] mt-0.5 mb-3">{subtitle}</p>
      <p>First → latest · {data[0][lines[0].key] ?? '—'} → {data.at(-1)[lines[0].key] ?? '—'}</p>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -22 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-2)" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis domain={domain || [0, 100]} tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'var(--text-2)', fontWeight: 600 }} itemStyle={{ color: 'var(--text)' }} />
          {lines.map((l) => (
            <Line
              key={l.key}
              type="monotone"
              dataKey={l.key}
              name={l.name}
              stroke={l.color}
              strokeWidth={2.2}
              dot={{ r: 3.5, strokeWidth: 0, fill: l.color }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export default function ProgressPage() {
  const { t } = useLanguage()
  const sources = useSessions()
  const [choice, setChoice] = useState(null)
  const live = choice ?? (!sources.video.loading && !summarize(sources.video.rows).scored.length && !!sources.live.rows.length)
  const { loading, rows, error } = live ? sources.live : sources.video
  const target = live ? '/live-interview' : '/analyze'
  const controls = <div className="space-y-3 mb-6">
    <SourceStatus sources={sources}/>
    <div className="flex gap-3 flex-wrap">
      <button aria-pressed={!live} className={'btn ' + (!live ? 'btn-primary' : 'btn-secondary')} onClick={() => setChoice(false)}>Video</button>
      <button aria-pressed={live} className={'btn ' + (live ? 'btn-primary' : 'btn-secondary')} onClick={() => setChoice(true)}>{t('Live', 'Trực tiếp')}</button>
      <Link className="btn btn-secondary" to={target}>{t('Practice again', 'Luyện tập lại')}</Link>
    </div>
  </div>
  if (error) return controls
  if (loading) {
    return (
      <div className="space-y-6 py-2">
        <div className="skeleton h-9 w-56" />
        <div className="skeleton h-24 w-full" />
        <div className="skeleton h-72 w-full" />
      </div>
    )
  }

  const list = summarize(rows).scored.slice(0,30).reverse()
  if (!list.length) {
    return (
      <div className="max-w-xl mx-auto anim-fade-up">
        {controls}<header className="mb-6">
          <p className="kicker mb-2">{t('Progress', 'Tiến độ')}</p>
          <h1 className="display text-[28px] sm:text-[34px] text-[var(--text)]">{t('Your Progress', 'Tiến độ của bạn')}<span className="text-[var(--accent)]">.</span></h1>
          <p className="text-[13.5px] text-[var(--text-2)] mt-2">{t('See how your interview performance changes over time.', 'Theo dõi sự tiến bộ trong kỹ năng phỏng vấn theo thời gian.')}</p>
        </header>
        <div className="panel">
          <EmptyState
            icon={LineChartIcon}
            title={t('No progress data yet', 'Chưa có dữ liệu tiến độ')}
            description={live ? t('Finish a live interview to track your scores.', 'Hoàn thành một phiên phỏng vấn trực tiếp để theo dõi điểm số.') : t('Analyze a recording with clear speech. Sample reports are excluded.', 'Phân tích một video có âm thanh rõ ràng để theo dõi điểm số.')}
            action={<Link to={target} className="btn btn-primary">{t('Start practice', 'Bắt đầu luyện tập')} <ArrowRight size={15} /></Link>}
          />
        </div>
      </div>
    )
  }

  const scores = list.map((i) => i.overall_score)
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length
  const best = Math.max(...scores)
  const first = scores[0]
  const last = scores[scores.length - 1]
  const improvement = Number((last - first).toFixed(1))
  const ImpIcon = improvement > 0 ? TrendingUp : improvement < 0 ? TrendingDown : Minus
  const impTone = improvement > 0 ? 'var(--success)' : improvement < 0 ? 'var(--error)' : undefined

  const series = list.map((i, idx) => ({
    name: `#${idx + 1}`,
    full: i.title || 'Live #' + i.id,
    score: i.overall_score,
    comm: i.communication_score != null ? Math.round(i.communication_score) : null,
    technical: i.technical_score,
    delivery: i.speech_score,
    answer: i.answer_quality_score != null ? Math.round(i.answer_quality_score) : null,
    filler: i.filler_rate != null ? Math.round(i.filler_rate * 10) / 10 : null,
    pace: i.words_per_minute != null ? Math.round(i.words_per_minute) : null,
  }))

  return (
    <div className="space-y-6 anim-fade-up">
      {controls}<header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker mb-2">{t('Progress', 'Tiến độ')}</p>
          <h1 className="display text-[28px] sm:text-[34px] text-[var(--text)]">
            {t('Your Progress', 'Tiến độ của bạn')}<span className="text-[var(--accent)]">.</span>
          </h1>
          <p className="text-[13.5px] text-[var(--text-2)] mt-2">
            {t(`Latest ${list.length} scored ${live ? 'live' : 'video'} ${list.length === 1 ? 'session' : 'sessions'}`, `${list.length} phiên ${live ? 'trực tiếp' : 'video'} có điểm gần nhất`)} · {formatDate(list[0].created_at)} – {formatDate(list.at(-1).created_at)}
            {list.length === 1 && t(' · Complete another session in this mode to measure change.', ' · Hoàn thành thêm 1 phiên ở chế độ này để đo mức tiến bộ.')}
          </p>
        </div>
        <Link to="/history" className="btn btn-secondary">
          {t('Full history', 'Toàn bộ lịch sử')} <ArrowRight size={15} />
        </Link>
      </header>

      {/* Metric band */}
      <div className="panel overflow-hidden">
        <div className="grid grid-cols-2 xl:grid-cols-4 divide-x divide-y xl:divide-y-0 divide-[var(--border-2)] [&>*]:border-t-0">
          <Kpi label={t('Interviews', 'Số phiên')} value={list.length} sub={t('Scored sessions', 'Phiên đã chấm điểm')} icon={Clapperboard} />
          <Kpi label={t('Average Score', 'Điểm trung bình')} value={avg.toFixed(1)} sub={t(`Across ${list.length} ${list.length === 1 ? 'interview' : 'interviews'}`, `Trên ${list.length} buổi phỏng vấn`)} icon={TrendingUp} />
          <Kpi label={t('Best Score', 'Điểm cao nhất')} value={best} sub={series.find((s) => s.score === best)?.full || ''} icon={Award} tone="var(--success)" />
          <Kpi
            label={t('Improvement', 'Tiến bộ')}
            value={list.length < 2 ? "—" : `${improvement > 0 ? '+' : ''}${improvement.toFixed(1)}`}
            sub={t(`First ${first} → Latest ${last}`, `Đầu tiên ${first} → Gần nhất ${last}`)}
            icon={ImpIcon}
            tone={impTone}
          />
        </div>
      </div>

      {/* Main trend — the page's focal visual */}
      <div className="panel-focus p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-[16px] font-bold text-[var(--text)]">Overall Performance Trend</h2>
            <p className="text-[12px] text-[var(--text-3)] mt-0.5">Overall score by interview — first analysis on the left</p>
          </div>
          <span className={`badge ${improvement > 0 ? 'badge-green' : improvement < 0 ? 'badge-red' : 'badge-gray'}`}>
            <ImpIcon size={11} />
            {list.length < 2 ? 'Baseline' : improvement > 0 ? 'Improving' : improvement < 0 ? 'Declining' : 'Stable'}
          </span>
        </div>
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={series} margin={{ top: 10, right: 12, bottom: 0, left: -22 }}>
            <defs>
              <linearGradient id="overallAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c2144f" stopOpacity={0.34} />
                <stop offset="95%" stopColor="#c2144f" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-2)" vertical={false} />
            <XAxis dataKey="name" tick={{ fill: 'var(--text-3)', fontSize: 11.5 }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-3)', fontSize: 11.5 }} axisLine={false} tickLine={false} />
            <ReferenceLine
              y={80}
              stroke="var(--success)"
              strokeDasharray="4 4"
              strokeOpacity={0.55}
              label={{ value: 'Strong · 80', position: 'insideTopRight', fill: 'var(--success)', fontSize: 11 }}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: 'var(--text-2)', fontWeight: 600 }}
              itemStyle={{ color: 'var(--text)' }}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.full || ''}
            />
            <Area
              type="monotone"
              isAnimationActive={false}
              dataKey="score"
              name="Overall Score"
              stroke="#c2144f"
              strokeWidth={2.6}
              fill="url(#overallAreaFill)"
              dot={{ r: 4, fill: 'var(--surface)', stroke: '#c2144f', strokeWidth: 2 }}
              activeDot={{ r: 6, fill: '#c2144f', stroke: '#fff7f0', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Secondary trends */}
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
        <TrendCard title="Communication" subtitle="Score per interview" data={series} lines={[{ key: 'comm', name: 'Communication', color: '#c2144f' }]} />
        {live ? <>
          <TrendCard title="Technical" subtitle="Score per interview" data={series} lines={[{ key: 'technical', name: 'Technical', color: 'var(--accent-2)' }]} />
          <TrendCard title="Delivery" subtitle="Score per interview" data={series} lines={[{ key: 'delivery', name: 'Delivery', color: 'var(--accent-strong)' }]} />
        </> : <><TrendCard title="Answer Quality" subtitle="Score per interview" data={series} lines={[{ key: 'answer', name: 'Answers', color: '#dcc3aa' }]} />
        <TrendCard
          title="Filler Words"
          subtitle="Fillers per minute — lower is better"
          data={series}
          lines={[{ key: 'filler', name: 'Filler rate (/min)', color: '#e2a552' }]}
          domain={[0, 'auto']}
        />
        </>}
        <TrendCard
          title="Speaking Pace"
          subtitle="Words per minute"
          data={series}
          lines={[{ key: 'pace', name: 'WPM', color: '#b08963' }]}
          domain={[0, 'auto']}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border-strong)] px-5 py-4">
        <p className="text-[12.5px] text-[var(--text-2)]">{live ? 'Review your recorded answers and feedback.' : 'Want to compare two interviews side by side?'}</p>
        <Link to="/history" className="btn btn-secondary btn-sm">Open History <ArrowRight size={14} /></Link>
      </div>
    </div>
  )
}
