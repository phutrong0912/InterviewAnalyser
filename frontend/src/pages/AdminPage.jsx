import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Activity, BookOpen, CalendarDays, LayoutDashboard, RefreshCw, Search, ShieldCheck, Users } from 'lucide-react'
import { useAuth } from '../account'
import { formatDateTime } from '../utils'
import api from '../api'
import EmptyState from '../components/EmptyState'
import Overview from '../components/admin/Overview'
import Accounts from '../components/admin/Accounts'
import QuestionBank from '../components/admin/QuestionBank'
import Monitoring from '../components/admin/Monitoring'
import './admin.css'

const pages = {
  overview: ['Overview', LayoutDashboard, 'All accounts and sessions across InterviewIQ.'],
  users: ['Users', Users, 'Manage sign-in access and roles. Changes sign the affected account out.'],
  sessions: ['Interview sessions', CalendarDays, 'Session metadata only. Sample videos excluded. Recordings, transcripts and conversations stay private.'],
  questions: ['Question bank', BookOpen, 'Manage prompts and reference answers for Live interviews.'],
  monitoring: ['AI monitoring', Activity, 'Model availability and request performance on this server.'],
}
const filters = {
  users: { status: ['All accounts', 'active', 'locked', 'admin'] },
  sessions: {
    kind: ['All types', 'video', 'live', 'coach'],
    status: ['All statuses', 'uploaded', 'processing', 'failed', 'completed', 'in_progress', 'abandoned', 'created'],
  },
  questions: { language: ['English', 'vi-VN'], difficulty: ['All levels', 'Easy', 'Medium', 'Hard'] },
}
const statusNames = { 'vi-VN':'Vietnamese', in_progress:'In progress', created:'Created' }

function Sessions({ rows }) {
  return <div className="panel px-5">
    {rows.map(row => <article key={row.kind + row.id} className="admin-row">
      <div className="flex-1">
        <strong className="capitalize">{row.kind} #{row.id}</strong>
        <p className="text-sm text-[var(--text-3)]">{row.user_id ? 'User #' + row.user_id : 'Unassigned'}</p>
      </div>
      <time>{formatDateTime(row.created_at)}</time>
      <span className={'badge capitalize ' + (row.status === 'failed' ? 'badge-red' : row.status === 'completed' ? 'badge-green' : 'badge-gray')}>
        {statusNames[row.status] || row.status}
      </span>
    </article>)}
  </div>
}

function Dashboard({ view, initial }) {
  const [title, , description] = pages[view]
  const [params, setParams] = useState(initial)
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState(null)
  const [result, setResult] = useState(null)
  const [query, setQuery] = useState(initial.user_id || '')
  const offset = params.offset || 0
  const paged = !!filters[view]
  const refresh = () => setAttempt(n => n + 1)
  const pageTo = offset => {
    setParams(prev => ({ ...prev, offset }))
    window.scrollTo(0, 0)
  }
  const change = values => setParams(prev => ({ ...prev, offset: 0, ...values }))

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    api.get('/admin/' + view, { params, signal, timeout: 65000 }).then(({ data }) => {
      if (!data || (paged && !Array.isArray(data.items))) throw new Error()
      if (signal.aborted) return
      if (paged && params.offset && !data.items.length && data.total <= params.offset) {
        setParams({ ...params, offset: Math.max(0, Math.ceil(data.total / data.limit) - 1) * data.limit })
        return
      }
      setResult({ data, params, attempt })
    }).catch(error => {
      if (!signal.aborted) setResult({ params, attempt, forbidden: error.response?.status === 403 })
    })
    return () => controller.abort()
  }, [view, params, attempt, paged])

  const ready = result?.params === params && result?.attempt === attempt
  const data = ready && result.data
  if (result?.forbidden) return <Navigate to="/" replace/>
  const byId = view === 'sessions'
  const search = byId ? 'User ID' : view === 'users' ? 'Name or email' : 'Question or category'

  return <section className="min-w-0 space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex-1 min-w-[180px]">
        <h1 className="display text-3xl">{title}</h1>
        <p className="text-sm text-[var(--text-3)] mt-2">{description}</p>
      </div>
      {!draft && <button className="btn btn-secondary btn-sm" disabled={!ready} onClick={refresh}><RefreshCw size={15}/>Refresh</button>}
    </header>
    {paged && !draft && <div className="admin-filters">
      <form className="flex gap-2 min-w-0" onSubmit={e => {
        e.preventDefault()
        change({ [byId ? 'user_id' : 'q']: query.trim() || undefined })
      }}>
        <input className="min-w-0" aria-label={search} placeholder={search} value={query}
          type="search" inputMode={byId ? 'numeric' : undefined}
          pattern={byId ? '[1-9][0-9]{0,9}' : undefined} maxLength={byId ? 10 : 100}
          title={byId ? 'Enter a positive user ID of up to 10 digits' : undefined} onChange={e => setQuery(e.target.value)}/>
        <button className="btn btn-secondary" aria-label="Search"><Search size={16}/></button>
      </form>
      {Object.entries(filters[view]).map(([field, options]) => <select key={field} aria-label={'Filter by ' + field}
        value={params[field] || ''} onChange={e => change({ [field]: e.target.value || undefined })}>
        {options.map((value, i) => <option key={value} value={i ? value : ''}>{statusNames[value] || value[0].toUpperCase() + value.slice(1)}</option>)}
      </select>)}
      <button className="btn btn-ghost" onClick={() => { setParams({}); setQuery('') }}>Reset</button>
    </div>}
    {!ready ? <div role="status" className="panel p-8">Loading {title.toLowerCase()}…</div>
      : !data ? <div role="alert" className="panel p-5">Unable to load {title.toLowerCase()}. Check the connection and refresh.</div>
      : <>
        {view === 'overview' && <Overview data={data}/>}
        {view === 'monitoring' && <Monitoring data={data}/>}
        {view === 'users' && <Accounts rows={data.items} refresh={refresh}/>}
        {view === 'sessions' && <Sessions rows={data.items}/>}
        {view === 'questions' && <QuestionBank rows={data.items} language={params.language || 'en-US'} draft={draft} setDraft={setDraft} refresh={refresh}/>}
        {paged && !draft && <>
          {!data.items.length && <EmptyState compact title="No results" description="Try another filter or reset your search."/>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>{data.items.length ? (offset + 1) + '–' + (offset + data.items.length) + ' of ' + data.total : data.total + ' results'}</p>
            <div className="flex gap-2">
              <button className="btn btn-secondary btn-sm" disabled={!offset} onClick={() => pageTo(offset - data.limit)}>Previous</button>
              <button className="btn btn-secondary btn-sm" disabled={offset + data.limit >= data.total} onClick={() => pageTo(offset + data.limit)}>Next</button>
            </div>
          </div>
        </>}
      </>}
  </section>
}

export default function AdminPage() {
  const { user } = useAuth()
  const [search] = useSearchParams()
  if (user?.role !== 'admin') return <Navigate to="/" replace/>
  const requested = search.get('view')
  const view = Object.hasOwn(pages, requested) ? requested : 'overview'
  const initial = {}
  if (view === 'sessions') {
    for (const field of ['kind','status']) {
      const value = search.get(field)
      if (filters.sessions[field].slice(1).includes(value)) initial[field] = value
    }
    if (/^[1-9]\d{0,9}$/.test(search.get('user_id'))) initial.user_id = search.get('user_id')
  }
  return <div className="admin-shell">
    <aside>
      <p className="kicker flex gap-2 items-center mb-4"><ShieldCheck size={17}/>Administration</p>
      <nav aria-label="Administration">
        {Object.entries(pages).map(([name, [label, Icon]]) =>
          <Link key={name} to={'?view=' + name} aria-current={view === name ? 'page' : undefined}>
            <Icon size={17} aria-hidden/>{label}
          </Link>)}
      </nav>
    </aside>
    <Dashboard key={search.toString()} view={view} initial={initial}/>
  </div>
}
