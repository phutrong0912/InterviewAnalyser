import { formatDateTime } from '../../utils'

export default function Monitoring({ data }) {
  return <>
    <section className="grid sm:grid-cols-2 gap-4">
      {Array.isArray(data.engines) && data.engines.map(engine => <div key={engine.name} className="panel p-5">
        <div className="flex flex-wrap gap-2 justify-between items-center">
          <h2 className="display text-lg">{engine.name}</h2>
          <span className={'badge ' + (['Loaded','On PATH'].includes(engine.status) ? 'badge-green' : 'badge-amber')}>{engine.status}</span>
        </div>
        <p className="mt-2 text-sm text-[var(--text-3)]">{engine.detail}</p>
      </div>)}
    </section>
    <section className="panel p-5">
      <h2 className="display text-xl">Processing time and errors</h2>
      <p className="mt-1 mb-5 text-sm text-[var(--text-3)]">This worker since {formatDateTime(data.since)}. Counts reset on restart. Client errors are excluded.</p>
      {Array.isArray(data.operations) && data.operations.map(op => <div key={op.name} className="admin-row">
        <strong className="flex-1">{op.name}</strong>
        <dl className="grid grid-cols-3 gap-3 sm:w-80">
          <div><dt>Requests</dt><dd>{op.requests}</dd></div>
          <div><dt>Mean time</dt><dd>{op.mean_seconds == null ? '—' : op.mean_seconds + 's'}</dd></div>
          <div><dt>5xx errors</dt><dd>{op.failures} {op.requests > 0 && '(' + (op.failures * 100 / op.requests).toFixed(1) + '%)'}</dd></div>
        </dl>
      </div>)}
    </section>
    <p className="text-sm text-[var(--text-3)]">File and package checks do not run inference. Models load on demand.</p>
  </>
}
