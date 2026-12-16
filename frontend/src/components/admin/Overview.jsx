import { Link } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { ArrowRight, Users, Mic, Video, MessagesSquare } from 'lucide-react'
import MetricCard from '../MetricCard'

const series = [
  ['video', 'Video', Video, 'var(--accent-strong)'],
  ['live', 'Live', Mic, 'var(--accent-2)'],
  ['coach', 'Coach', MessagesSquare, 'var(--success)'],
]

export default function Overview({ data }) {
  const days = Array.isArray(data.activity) ? data.activity : []
  return <>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      <MetricCard title="Accounts" display={data.users} caption={data.locked + ' locked'} icon={Users}/>
      {series.map(([key, label, Icon]) => <MetricCard key={key} title={label} display={data.counts[key]}
        caption={key === 'video' ? 'Uploads' : key === 'live' ? 'Sessions' : 'Conversations'} icon={Icon} />)}
    </div>
    <section className="panel p-4 sm:p-6">
      <h2 className="display text-xl">New sessions</h2>
      <p className="text-[var(--text-3)] text-sm mt-1">Last 7 days · UTC · Sample videos excluded</p>
      <div className="flex flex-wrap gap-4 my-5">
        {series.map(([key, label, , color]) => <span className="inline-flex items-center gap-2" key={key}>
          <span className="w-2.5 h-2.5 rounded-sm" style={{background: color}}/>
          {label} <strong>{days.reduce((n, day) => n + day[key], 0)}</strong>
        </span>)}
      </div>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={days} margin={{ left: -24, right: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--border-strong)" strokeDasharray="3 4"/>
          <XAxis tickFormatter={value => value.slice(5)} dataKey="date" tick={{fontSize: 11, fill: 'var(--text-3)'}}/>
          <YAxis allowDecimals={false} tick={{fontSize: 11, fill: 'var(--text-3)'}}/>
          <Tooltip cursor={{fill:'var(--surface-3)'}} contentStyle={{background:'var(--surface)',borderColor:'var(--border-strong)',borderRadius:12}}/>
          {series.map(([key, label, , color]) => <Bar key={key} dataKey={key} name={label} stackId="sessions" isAnimationActive={false} maxBarSize={42} fill={color}/>)}
        </BarChart>
      </ResponsiveContainer>
    </section>
    <section className="panel p-5">
      <h2 className="display text-lg mb-2">Video analysis</h2>
      {['uploaded', 'failed', 'processing', 'completed'].map(status =>
        <Link key={status} to={'?view=sessions&kind=video&status=' + status} className="flex items-center gap-3 border-t border-[var(--border)] min-h-12">
          <span className="capitalize flex-1">{status}</span><strong>{data[status]}</strong><ArrowRight size={16}/>
        </Link>)}
    </section>
  </>
}
