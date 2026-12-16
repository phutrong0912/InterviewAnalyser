import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, FileText, Upload, Plus, Printer, Trash2, Target, Mic, ListChecks } from 'lucide-react'
import api from '../api'
import { accountError } from '../account'
import { useLanguage } from '../language'
import { formatDateTime } from '../utils'
import ScoreRing from '../components/ScoreRing'
import ConfirmDialog from '../components/ConfirmDialog'
import './career.css'

const list = value => Array.isArray(value) ? value : []
const valid = row => row?.id && row.analysis?.scores && Number.isFinite(row.analysis.score)

function Tags({ items, empty, tone = 'gray' }) {
  return <div className="flex flex-wrap gap-2">
    {list(items).length ? items.map(skill => <span key={skill} className={'badge badge-' + tone}>{skill}</span>) : <p>{empty}</p>}
  </div>
}

function InputCV({ submit, busy }) {
  const { t } = useLanguage()
  const [paste, setPaste] = useState(false)
  const [file, setFile] = useState(null)
  const [text, setText] = useState('')
  return <form className="panel p-5 sm:p-7 space-y-5" onSubmit={event => {
    event.preventDefault()
    const body = new FormData(event.currentTarget)
    if (!paste && file) body.set('file', file)
    submit(body)
  }}>
    <div>
      <p className="kicker mb-2">{t('CV Analyzer', 'Phân tích CV')}</p>
      <h2 className="display text-2xl">{t('Review a new version', 'Đánh giá phiên bản mới')}</h2>
    </div>
    <label className="block">{t('Version name', 'Tên phiên bản')}
      <input required maxLength={80} name="label" className="mt-2" placeholder={t('Backend engineer · December', 'Backend Engineer · Tháng 12')}/>
    </label>
    <div className="flex flex-wrap gap-2">
      {[t('Upload file', 'Tải tệp lên'), t('Paste text', 'Dán nội dung')].map((name, i) => <button key={i} type="button" aria-pressed={paste === !!i}
        className={'btn btn-sm ' + (paste === !!i ? 'btn-primary' : 'btn-secondary')} onClick={() => setPaste(!!i)}>{name}</button>)}
    </div>
    {paste ? <textarea aria-label="CV text" name="text" required maxLength={50000} rows={10} placeholder={t('Paste your CV in English or Vietnamese…', 'Dán nội dung CV bằng Tiếng Anh hoặc Tiếng Việt…')}
      value={text} onChange={e => setText(e.target.value)}/> :
      <label className="cv-upload" onDragOver={e => e.preventDefault()} onDrop={e => {
        e.preventDefault()
        if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0])
      }}>
        <input type="file" className="sr-only" aria-label={t('Choose CV', 'Chọn CV')} accept=".docx,.pdf" onChange={e => setFile(e.target.files[0])}/>
        <Upload size={26} className="text-[var(--accent)]"/>
        <strong>{file?.name || t('Choose a CV or drop it here', 'Chọn tệp CV hoặc kéo thả vào đây')}</strong>
        <span>{t('Text PDF up to 10 pages or DOCX · 5 MB', 'PDF văn bản tối đa 10 trang hoặc DOCX · 5 MB')}</span>
      </label>}
    {file?.size > 5242880 && !paste && <p role="alert">{t('Choose a file under 5 MB.', 'Chọn tệp dưới 5 MB.')}</p>}
    <p className="cv-note">{t('Your account keeps the version name, analysis and latest match. We discard the original CV and job description after processing. Use pasted text for scans.', 'Tài khoản chỉ lưu tên phiên bản, bản phân tích và lần đối chiếu gần nhất. Tệp CV và JD gốc sẽ được xóa ngay sau khi xử lý.')}</p>
    <button className="btn btn-primary w-full" disabled={busy || (!paste && (!file || file.size > 5242880))}>
      {busy ? t('Reviewing…', 'Đang phân tích…') : t('Analyze CV', 'Phân tích CV')} <ArrowRight size={16}/>
    </button>
  </form>
}

function Review({ data }) {
  return <>
    <section className="panel p-5 sm:p-7">
      <div className="flex flex-col sm:flex-row gap-6 items-center">
        <ScoreRing score={data.score} label="CV score" showLabel={false} size={146}/>
        <div className="space-y-3 flex-1 w-full">
          {Object.entries(data.scores).map(([label, value]) => <div key={label}>
            <div className="flex justify-between text-sm mb-1"><span>{label}</span><strong>{value}</strong></div>
            <div className="bar-track"><div className="bar-fill" style={{width: value + '%', background:'var(--grad)'}}/></div>
          </div>)}
        </div>
      </div>
      <p className="cv-note mt-5">{data.words} words · Equal-weight checklist based on text, headings, dates, skills and evidence. ATS readability is an estimate. Visual layout and full grammar are not assessed.</p>
      <h3 className="font-bold mt-5 mb-3">Detected skills</h3>
      <Tags items={data.skills} empty="No known skills detected. Try naming specific tools."/>
    </section>
    <section className="panel p-5 sm:p-7 space-y-3">
      <h2 className="display text-xl">Editing checklist</h2>
      {list(data.tips).length ? <ul className="pl-5 list-disc space-y-2">{data.tips.map(tip => <li key={tip}>{tip}</li>)}</ul> :
        <p>All checks passed. Verify every claim before applying.</p>}
      <p className="kicker pt-2">Example bullet · fill in verified facts</p>
      <p className="border-l-2 border-[var(--accent)] pl-4">{data.rewrite}</p>
    </section>
  </>
}

function JobMatch({ match, submit, busy, years, degree }) {
  const [jd, setJd] = useState('')
  return <section className="panel p-5 sm:p-7 space-y-4">
    <h2 className="display text-xl flex items-center gap-2"><Target size={20}/> Job Matching</h2>
    <form className="space-y-3 print:hidden" onSubmit={e => {
      e.preventDefault()
      submit({description:jd}, () => setJd(''))
    }}>
      <textarea required aria-label="Job description" minLength={20} maxLength={20000} rows={5} value={jd}
        onChange={e => setJd(e.target.value)} placeholder="Paste the job description, including skills and experience…"/>
      <button disabled={busy || jd.trim().length < 20} className="btn btn-primary">{busy ? 'Working…' : 'Compare with CV'}</button>
      <p className="cv-note">Each comparison replaces the last match for this version.</p>
    </form>
    {match && <div aria-live="polite" className="space-y-3 border-t border-[var(--border)] pt-4">
      <h3 className="display text-2xl">{match.score}% match</h3>
      <p>Skill coverage {match.coverage}% · Experience {match.experience == null ? 'not compared' : years + ' / ' + match.years + ' years'}</p>
      <p className="cv-note">All recognized skills in the listing count equally, including optional ones. Explicit years count for 20% when available on both sides. This is a keyword estimate.</p>
      <h4 className="font-bold">In both</h4>
      <Tags items={match.matched} tone="green" empty="No overlapping skills detected."/>
      <h4 className="font-bold">Missing from CV</h4>
      <Tags items={match.missing} tone="amber" empty="All recognized skills are present."/>
      <h4 className="font-bold">Education & additional keywords</h4>
      <p>CV · {degree || 'Degree not detected'} · Job · {match.degree || 'Degree not detected'}</p>
      {match.degree_match != null && <p>{match.degree_match ? 'Detected degree meets the listed level.' : 'Review the listed degree requirement.'}</p>}
      <p className="cv-note">Additional checks do not affect the score. Confirm the context before editing.</p>
      {!!list(match.shared_terms).length && <p>Shared terms · {match.shared_terms.join(', ')}</p>}
      {!!list(match.missing_terms).length && <p>Job terms to review · {match.missing_terms.join(', ')}</p>}
      {!!list(match.missing).length && <p>Show proof of any skills you already have. For the remaining gaps, try these practice tasks.</p>}
      {list(match.plan).map(task => <p key={task} className="cv-note">{task}</p>)}
    </div>}
  </section>
}

export default function CareerPage() {
  const [rows, setRows] = useState([])
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [more, setMore] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const current = rows.find(row => row.id === id)

  useEffect(() => {
    const controller = new AbortController()
    api.get('/cvs', {signal:controller.signal}).then(({data}) => {
      if (!Array.isArray(data)) throw new Error()
      setRows(data.filter(valid))
      setMore(data.length === 20)
    }).catch(() => {
      if (!controller.signal.aborted) setError('Could not load your versions.')
    }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [attempt])

  function select(key) {
    setId(key)
    setError('')
    window.scrollTo(0, 0)
  }

  async function run(operation, done) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { data } = await operation()
      done(data)
    } catch (e) {
      setError(accountError(e, 'Could not complete this request. Please try again.'))
      window.scrollTo(0, 0)
    } finally {
      setBusy(false)
      setConfirm(false)
    }
  }

  function save(data) {
    if (!valid(data)) throw new Error()
    setRows(prev => prev.some(r => r.id === data.id) ? prev.map(r => r.id === data.id ? data : r) : [data, ...prev])
  }

  return <div className="cv-studio space-y-6 anim-fade-up">
    <div className="flex flex-wrap justify-between gap-4 items-center">
      <div>
        <p className="kicker mb-2">Career preparation</p>
        <h1 className="display text-4xl">CV Studio<span className="text-[var(--accent)]">.</span></h1>
      </div>
      {current && <button disabled={busy} className="btn btn-secondary" onClick={() => select('')}><Plus size={16}/> New CV</button>}
    </div>
    <div className="grid lg:grid-cols-[minmax(0,1fr)_310px] gap-5 items-start">
      <div className="space-y-5 min-w-0">
        {error && <div role="alert" className="panel p-4 text-[var(--error)]">{error}
          {error === 'Could not load your versions.' && <button className="btn btn-secondary" onClick={() => {
            setError(''); setBusy(true); setAttempt(n => n+1)
          }}>Retry</button>}
        </div>}
        {!current ? <InputCV busy={busy} submit={body => run(() => api.post('/cvs', body), data => { save(data); select(data.id) })}/> :
          <div key={id} className="space-y-5">
            <div className="flex flex-wrap gap-3 items-center">
              <h2 className="display text-2xl flex-1 min-w-36">{current.label}</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => window.print()}><Printer size={15}/> Print / PDF</button>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setConfirm(true)}><Trash2 size={15}/> Delete</button>
            </div>
            <Review data={current.analysis}/>
            <JobMatch match={current.match} years={current.analysis.years} degree={current.analysis.degree} busy={busy} submit={(body, clear) =>
              run(() => api.post('/cvs/' + id + '/match', body), data => { save(data); clear() })}/>
            <section className="panel-focus p-6 space-y-3 print:hidden">
              <h2 className="display text-xl">CV-based Interview</h2>
              <p>Practice in English or Vietnamese using detected skills and your latest job match. Answers and questions stay in Live history.</p>
              {!busy && <Link to={'/live-interview?cv=' + id} className="btn btn-primary"><Mic size={16}/> Practice this CV</Link>}
            </section>
          </div>}
      </div>
      <aside className="space-y-4 print:hidden min-w-0">
        {!current && <section className="panel-focus p-5 space-y-4">
          <p className="kicker">Your next steps</p>
          {[[ListChecks,'Find weak spots','Review six CV checks and a writing example.'],[Target,'Match a job','Compare listed skills and years of experience.'],[Mic,'Rehearse answers','Try a live interview based on your skills.']].map(([Icon,title,detail]) =>
            <div key={title} className="flex items-start gap-3"><Icon className="text-[var(--accent)] shrink-0" size={18}/><div><strong>{title}</strong><p className="cv-note">{detail}</p></div></div>)}
        </section>}
        <section className="panel p-5 space-y-3">
          <h2 className="display text-lg flex gap-2 items-center"><FileText size={18}/> Saved versions</h2>
          {!rows.length && <p className="cv-note">{busy ? 'Loading…' : 'Your first review will appear here.'}</p>}
          {rows.map(row => <button key={row.id} disabled={busy} className="cv-version" aria-pressed={id === row.id} onClick={() => select(row.id)}>
            <span className="min-w-0"><strong>{row.label}</strong><small className="block cv-note">{formatDateTime(row.created_at)}</small></span>
            <span className="badge badge-gray">{row.analysis.score}</span>
          </button>)}
          {more && <button className="btn btn-secondary" disabled={busy} onClick={() => run(() => api.get('/cvs', {params:{offset:rows.length}}), data => {
            setRows([...rows, ...list(data).filter(valid)])
            setMore(data.length === 20)
          })}>Older versions</button>}
        </section>
      </aside>
    </div>
    {confirm && <ConfirmDialog open busy={busy} title="Delete CV report?" description="This removes the analysis and latest job match. Existing Live interviews are kept." confirmLabel="Delete"
      onCancel={() => setConfirm(false)} onConfirm={() => run(() => api.delete('/cvs/' + id), () => {
        setRows(rows.filter(row => row.id !== id))
        select('')
      })}/>}
  </div>
}
