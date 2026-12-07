import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import api from './api'
import { AuthContext, useAuth } from './account'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')
  const [slow, setSlow] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const slowTimer = setTimeout(() => setSlow(true), 3500)
    api.get('/auth/me', { signal: controller.signal, timeout: 65000 })
      .then(({ data }) => {
        if (controller.signal.aborted) return
        setUser(data)
        setStatus('ready')
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setStatus(error.response?.status === 401 ? 'ready' : 'error')
      })
      .finally(() => clearTimeout(slowTimer))
    const expire = () => setUser(null)
    window.addEventListener('iq-session-expired', expire)
    return () => {
      clearTimeout(slowTimer)
      controller.abort()
      window.removeEventListener('iq-session-expired', expire)
    }
  }, [attempt])

  if (status === 'loading') {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="panel p-6 max-w-sm w-full text-center space-y-3" role="status">
          <div className="spinner w-7 h-7 mx-auto" aria-hidden />
          <p className="text-[14px] font-semibold text-[var(--text)]">Checking your session…</p>
          {slow && (
            <p className="text-[12px] text-[var(--text-3)] leading-relaxed">
              Waking up the backend server — this can take up to 30–50 seconds on the first visit.
            </p>
          )}
        </div>
      </main>
    )
  }
  if (status === 'error') {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="panel p-6 max-w-sm w-full text-center space-y-3">
          <p className="text-[15px] font-bold text-[var(--text)]" role="alert">Could not connect to InterviewIQ.</p>
          <p className="text-[12.5px] text-[var(--text-3)] leading-relaxed">
            The backend may still be starting up or needs to be redeployed with the latest auth API.
          </p>
          <button type="button" className="btn btn-primary w-full justify-center mt-2" onClick={() => {
            setSlow(false)
            setStatus('loading')
            setAttempt((value) => value + 1)
          }}>Try again</button>
        </div>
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
