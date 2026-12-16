import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Mic, Video, MessagesSquare } from 'lucide-react'
import { AreaChart, Area, ResponsiveContainer, Tooltip, YAxis } from 'recharts'
import UploadPanel from '../components/UploadPanel'
import MetricCard from '../components/MetricCard'
import SourceStatus from '../components/SourceStatus'
import { setPendingFile } from '../uploadStore'
import { useSessions } from '../useSessions'
import { summarize } from '../sessions'
import { formatDate, parseIso } from '../utils'

function destination(row) {
  return row.live ? '/history?live=' + row.id : '/interview/' + row.id
}

function Trend({ name, rows }) {
  const { scored, average, completed } = summarize(rows)
  const series = scored.slice(0, 10).reverse()
  return <section className="grid sm:grid-cols-2 items-center gap-4">
    <MetricCard title={name + ' average · all time'} value={average} display={average?.toFixed(1)} bar={false}
      caption={scored.length + ' scored · ' + completed.length + ' completed'} icon={name === 'Live' ? Mic : Video} />
    {series.length > 1 ? <div className="min-w-0">
      <p className="text-sm">Last {series.length} scored · {series[0].overall_score} → {series.at(-1).overall_score}</p>
      <ResponsiveContainer width="100%" height={80}>
        <AreaChart data={series}>
          <YAxis hide domain={[0,100]} />
          <Tooltip labelFormatter={i => formatDate(series[i]?.created_at)} contentStyle={{background:'var(--surface)'}} />
          <Area dataKey="overall_score" name={name} stroke="var(--accent-strong)" fill="var(--accent-bg)" isAnimationActive={false}/>
        </AreaChart>
      </ResponsiveContainer>
    </div> : <p>Complete {series.length ? 'one more' : 'two'} scored {name.toLowerCase()} {series.length ? 'session' : 'sessions'} to see a trend.</p>}
  </section>
}

export default function HomePage() {
  const navigate = useNavigate()
  const sources = useSessions()
  const available = Object.entries(sources).filter(([, source]) => !source.error && !source.loading)
  const recent = available.flatMap(([, source]) => summarize(source.rows).completed)
    .sort((a,b) => parseIso(b.created_at) - parseIso(a.created_at)).slice(0,5)
  const latest = available.length === 2 && recent[0]
  const Heading = latest ? 'h2' : 'h1'
  return <div className="space-y-7 anim-fade-up">
    {sources.live.error && sources.video.error && <p role="alert">Session history is unavailable. You can still choose a practice mode.</p>}
    <SourceStatus sources={sources}/>
    {latest && <section className="panel-focus p-6 space-y-4">
      <p className="kicker">Next step · {formatDate(latest.created_at)}</p>
      <h1 className="display text-3xl break-words">{latest.live ? 'Live interview' : latest.title} · {latest.overall_score == null ? 'Unscored' : latest.overall_score + '/100'}</h1>
      <p>Review your last feedback and rehearse one answer with AI Coach.</p>
      <Link className="btn btn-primary" to={destination(latest)}>Review and practice <ArrowRight size={16}/></Link>
    </section>}
    {recent.length > 0 && <div className="grid xl:grid-cols-2 gap-6">
      {available.map(([key, source]) => <Trend key={key} name={key === 'video' ? 'Video' : 'Live'} rows={source.rows}/>)}
    </div>}
    <div className="grid md:grid-cols-[1.15fr_1fr] gap-6">
      <section className="panel-focus p-6 sm:p-10 flex flex-col justify-center items-start gap-5">
        <p className="kicker">Live interview</p>
        <Heading className="display text-3xl sm:text-5xl">Ready for a practice round?</Heading>
        <p className="text-[var(--text-2)] max-w-md">Choose a topic and answer by voice or text. Get a score and feedback for each answer.</p>
        <Link className="btn btn-primary" to="/live-interview"><Mic size={18}/> Start live interview</Link>
        <Link className="btn btn-ghost" to="/coach"><MessagesSquare size={16}/> Practice with AI Coach</Link>
      </section>
      <section className="space-y-3">
        <h2 className="display text-xl"><Link to="/analyze">Analyze an existing video →</Link></h2>
        <p className="text-[var(--text-2)]">Get a transcript, delivery feedback and a PDF report.</p>
        <UploadPanel compact onFile={file => { setPendingFile(file); navigate('/analyze') }}/>
      </section>
    </div>
    {recent.length > 0 && <section>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3"><h2 className="display text-xl">Recently completed</h2>
        <Link className="btn btn-secondary" to="/progress">Progress</Link><Link className="btn btn-secondary" to="/history">Full history</Link></div>
      {recent.map(row => <Link key={destination(row)} to={destination(row)} className="flex items-center gap-4 py-4 border-t border-[var(--border)]">
        {row.live ? <Mic size={18}/> : <Video size={18}/>}
        <span className="flex-1 truncate">{row.live ? 'Live interview #' + row.id : row.title}<small className="block">{formatDate(row.created_at)}</small></span>
        <strong>{row.overall_score ?? 'Unscored'}</strong><ArrowRight size={16}/>
      </Link>)}
    </section>}
  </div>
}
