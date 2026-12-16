import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Mic, Video, MessagesSquare } from 'lucide-react'
import { AreaChart, Area, ResponsiveContainer, Tooltip, YAxis } from 'recharts'
import UploadPanel from '../components/UploadPanel'
import MetricCard from '../components/MetricCard'
import SourceStatus from '../components/SourceStatus'
import { setPendingFile } from '../uploadStore'
import { useSessions } from '../useSessions'
import { summarize } from '../sessions'
import { useLanguage } from '../language'
import { formatDate, parseIso } from '../utils'

function destination(row) {
  return row.live ? '/history?live=' + row.id : '/interview/' + row.id
}

function Trend({ name, rows }) {
  const { t } = useLanguage()
  const { scored, average, completed } = summarize(rows)
  const series = scored.slice(0, 10).reverse()
  const label = name === 'Live' ? t('Live', 'Trực tiếp') : 'Video'
  return <section className="grid sm:grid-cols-2 items-center gap-4">
    <MetricCard title={t(name + ' average · all time', `Điểm TB ${label} · toàn thời gian`)} value={average} display={average?.toFixed(1)} bar={false}
      caption={t(`${scored.length} scored · ${completed.length} completed`, `${scored.length} đã chấm · ${completed.length} hoàn thành`)} icon={name === 'Live' ? Mic : Video} />
    {series.length > 1 ? <div className="min-w-0">
      <p className="text-sm">{t(`Last ${series.length} scored`, `${series.length} phiên gần nhất`)} · {series[0].overall_score} → {series.at(-1).overall_score}</p>
      <ResponsiveContainer width="100%" height={80}>
        <AreaChart data={series}>
          <YAxis hide domain={[0,100]} />
          <Tooltip labelFormatter={i => formatDate(series[i]?.created_at)} contentStyle={{background:'var(--surface)'}} />
          <Area dataKey="overall_score" name={label} stroke="var(--accent-strong)" fill="var(--accent-bg)" isAnimationActive={false}/>
        </AreaChart>
      </ResponsiveContainer>
    </div> : <p>{t(`Complete ${series.length ? 'one more' : 'two'} scored ${name.toLowerCase()} ${series.length ? 'session' : 'sessions'} to see a trend.`, `Hoàn thành thêm ${series.length ? '1' : '2'} phiên ${label.toLowerCase()} có điểm để xem xu hướng.`)}</p>}
  </section>
}

export default function HomePage() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const sources = useSessions()
  const available = Object.entries(sources).filter(([, source]) => !source.error && !source.loading)
  const recent = available.flatMap(([, source]) => summarize(source.rows).completed)
    .sort((a,b) => parseIso(b.created_at) - parseIso(a.created_at)).slice(0,5)
  const latest = available.length === 2 && recent[0]
  const Heading = latest ? 'h2' : 'h1'
  return <div className="space-y-7 anim-fade-up">
    {sources.live.error && sources.video.error && <p role="alert">{t('Session history is unavailable. You can still choose a practice mode.', 'Không thể tải lịch sử phiên. Bạn vẫn có thể chọn chế độ luyện tập.')}</p>}
    <SourceStatus sources={sources}/>
    {latest && <section className="panel-focus p-6 space-y-4">
      <p className="kicker">{t('Next step', 'Bước tiếp theo')} · {formatDate(latest.created_at)}</p>
      <h1 className="display text-3xl break-words">{latest.live ? t('Live interview', 'Phỏng vấn trực tiếp') : latest.title} · {latest.overall_score == null ? t('Unscored', 'Chưa chấm') : latest.overall_score + '/100'}</h1>
      <p>{t('Review your last feedback and rehearse one answer with AI Coach.', 'Xem lại nhận xét gần nhất và luyện thêm 1 câu trả lời cùng Cố vấn AI.')}</p>
      <Link className="btn btn-primary" to={destination(latest)}>{t('Review and practice', 'Xem lại & luyện tập')} <ArrowRight size={16}/></Link>
    </section>}
    {recent.length > 0 && <div className="grid xl:grid-cols-2 gap-6">
      {available.map(([key, source]) => <Trend key={key} name={key === 'video' ? 'Video' : 'Live'} rows={source.rows}/>)}
    </div>}
    <div className="grid md:grid-cols-[1.15fr_1fr] gap-6">
      <section className="panel-focus p-6 sm:p-10 flex flex-col justify-center items-start gap-5">
        <p className="kicker">{t('Live interview', 'Phỏng vấn trực tiếp')}</p>
        <Heading className="display text-3xl sm:text-5xl">{t('Ready for a practice round?', 'Sẵn sàng cho vòng luyện tập?')}</Heading>
        <p className="text-[var(--text-2)] max-w-md">{t('Choose a topic and answer by voice or text. Get a score and feedback for each answer.', 'Chọn chủ đề và trả lời bằng giọng nói hoặc văn bản. Nhận điểm số và góp ý cho từng câu trả lời.')}</p>
        <Link className="btn btn-primary" to="/live-interview"><Mic size={18}/> {t('Start live interview', 'Bắt đầu phỏng vấn trực tiếp')}</Link>
        <Link className="btn btn-ghost" to="/coach"><MessagesSquare size={16}/> {t('Practice with AI Coach', 'Luyện cùng Cố vấn AI')}</Link>
      </section>
      <section className="space-y-3">
        <h2 className="display text-xl"><Link to="/analyze">{t('Analyze an existing video →', 'Phân tích video có sẵn →')}</Link></h2>
        <p className="text-[var(--text-2)]">{t('Get a transcript, delivery feedback and a PDF report.', 'Nhận bản ghi lời thoại, nhận xét cách trình bày và báo cáo PDF.')}</p>
        <UploadPanel compact onFile={file => { setPendingFile(file); navigate('/analyze') }}/>
      </section>
    </div>
    {recent.length > 0 && <section>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3"><h2 className="display text-xl">{t('Recently completed', 'Hoàn thành gần đây')}</h2>
        <Link className="btn btn-secondary" to="/progress">{t('Progress', 'Tiến độ')}</Link><Link className="btn btn-secondary" to="/history">{t('Full history', 'Toàn bộ lịch sử')}</Link></div>
      {recent.map(row => <Link key={destination(row)} to={destination(row)} className="flex items-center gap-4 py-4 border-t border-[var(--border)]">
        {row.live ? <Mic size={18}/> : <Video size={18}/>}
        <span className="flex-1 truncate">{row.live ? t('Live interview #', 'Phỏng vấn trực tiếp #') + row.id : row.title}<small className="block">{formatDate(row.created_at)}</small></span>
        <strong>{row.overall_score ?? t('Unscored', 'Chưa chấm')}</strong><ArrowRight size={16}/>
      </Link>)}
    </section>}
  </div>
}
