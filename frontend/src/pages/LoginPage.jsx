import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { accountError, useAuth } from '../account'
import api from '../api'

export default function LoginPage({ register = false }) {
  const { user, setUser } = useAuth()
  const { state } = useLocation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const from = state?.from
  if (user) return <Navigate to={from || '/'} replace />

  const submit = async (event) => {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post(register ? '/auth/register' : '/auth/login', values)
      const { data: profile } = await api.get('/auth/me')
      if (profile.id !== data.id) throw new Error('Session did not match')
      setUser(profile)
    } catch (err) {
      setError(err.config?.url === '/auth/me'
        ? 'The browser could not save your session. Check your cookie settings and try again.'
        : accountError(err, 'Could not connect. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen grid place-items-center px-4 py-8">
      <section className="panel-focus w-full max-w-md p-6 sm:p-8">
        <p className="kicker mb-3">InterviewIQ</p>
        <h1 className="text-2xl font-bold mb-6">{register ? 'Create your account' : 'Sign in'}</h1>
        <form className="grid gap-4" onSubmit={submit}>
          {register && (
            <label className="grid gap-1.5">
              Display name
              <input name="name" autoComplete="name" required maxLength={80} />
            </label>
          )}
          <label className="grid gap-1.5">
            Email
            <input name="email" type="email" autoComplete="username" required maxLength={254} />
          </label>
          <label className="grid gap-1.5">
            Password
            <input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'}
              required minLength={register ? 8 : undefined} maxLength={128} />
            {register && <span className="text-sm text-[var(--text-2)]">Use at least 8 characters.</span>}
          </label>
          {error && <p role="alert" className="text-sm text-[var(--error)]">{error}</p>}
          <button type="submit" className="btn btn-primary justify-center" disabled={busy}>
            {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="mt-5 text-sm text-[var(--text-2)]">
          {register ? 'Already have an account? ' : 'New to InterviewIQ? '}
          <Link className="underline text-[var(--text)]" to={register ? '/login' : '/register'} state={state}>
            {register ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </section>
    </main>
  )
}
