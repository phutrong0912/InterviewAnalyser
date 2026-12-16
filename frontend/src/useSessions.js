import { useEffect, useState } from 'react'
import { getInterviews } from './api'
import { listLiveSessions } from './api/live'
import { collectPages } from './sessions'

function useSource(read, key) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ loading: true, rows: [] })
  useEffect(() => {
    let active = true
    collectPages(read, key).then(rows => {
      if (active) setResult({ rows: key === 'sessions' ? rows.map(s => ({ ...s, status: 'completed', live: true })) : rows })
    }).catch(() => {
      if (active) setResult({ rows: [], error: true })
    })
    return () => { active = false }
  }, [attempt, read, key])
  return { ...result, retry() {
    setResult({ rows: [], loading: true })
    setAttempt(n => n + 1)
  } }
}

export function useSessions() {
  const video = useSource(getInterviews, 'interviews')
  const live = useSource(listLiveSessions, 'sessions')
  return { video, live }
}
