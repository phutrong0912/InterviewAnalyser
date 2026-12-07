import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import api from './api'
import { AuthContext, useAuth } from './account'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    api.get('/auth/me', { signal: controller.signal, timeout: 10000 })
      .then(({ data }) => {
        if (controller.signal.aborted) return
        setUser(data)
        setStatus('ready')
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setStatus(error.response?.status === 401 ? 'ready' : 'error')
      })
    const expire = () => setUser(null)
    window.addEventListener('iq-session-expired', expire)
    return () => {
      controller.abort()
      window.removeEventListener('iq-session-expired', expire)
    }
  }, [attempt])

  if (status === 'loading') return <p className="mx-auto max-w-md p-8" role="status">Checking your session…</p>
  if (status === 'error') {
    return (
      <main className="mx-auto max-w-md p-8">
        <p role="alert">Could not connect to InterviewIQ.</p>
        <button type="button" className="btn btn-primary mt-4" onClick={() => {
          setStatus('loading')
          setAttempt((value) => value + 1)
        }}>Try again</button>
      </main>
    )
  }
  return <AuthContext.Provider value={{ user, setUser }}>{children}</AuthContext.Provider>
}

export function RequireAccount() {
  const { user } = useAuth()
  const location = useLocation()
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: location }} replace />
}
