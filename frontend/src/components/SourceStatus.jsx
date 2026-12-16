export default function SourceStatus({ sources }) {
  return Object.entries(sources).map(([name, source]) => source.loading
    ? <p role="status" key={name}>Loading {name} sessions…</p>
    : source.error && <div key={name} role="alert" className="panel p-4 flex flex-wrap items-center justify-between gap-3">
      Could not load {name} sessions. <button className="btn btn-secondary" onClick={source.retry}>Retry {name}</button>
    </div>)
}
