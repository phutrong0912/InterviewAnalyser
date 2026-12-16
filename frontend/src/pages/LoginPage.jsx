import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import {
  Sparkles, Eye, EyeOff, AlertCircle, ArrowRight,
  Mic, Video, MessagesSquare, Sun, Moon, ShieldCheck,
} from 'lucide-react'
import { accountError, useAuth } from '../account'
import { useTheme } from '../theme'
import api from '../api'

const HIGHLIGHTS = [
  { icon: Video, title: 'Video & Speech Analysis', desc: 'Whisper transcription, pace, filler words & STAR scoring.' },
  { icon: Mic, title: 'Live AI Interview', desc: 'Timed technical & behavioral rounds with instant ML grading.' },
  { icon: MessagesSquare, title: 'Interactive AI Coach', desc: 'Targeted drills and personalized 7-day improvement plans.' },
]

export default function LoginPage({ register = false }) {
  const { user, setUser } = useAuth()
  const { dark, setPreference } = useTheme()
  const { state } = useLocation()
  const [busy, setBusy] = useState(false)
  const [showPwd, setShowPwd] = useState(false)
  const [error, setError] = useState('')
  const field = /email/i.test(error) && !/password/i.test(error) ? 'email' : /password/i.test(error) ? 'password' : /name/i.test(error) ? 'name' : null
  const problem = name => field === name && <p id="field-error" role="alert" className="text-sm text-[var(--error)]">{error}</p>
  const from = state?.from
  if (user) return <Navigate to={from || '/'} replace />

  const ThemeIcon = dark ? Sun : Moon

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post(register ? '/auth/register' : '/auth/login', values)
      const { data: profile } = await api.get('/auth/me')
      if (profile.id !== data.id) throw new Error('Session did not match')
      setUser(profile)
    } catch (err) {
      setError(
        err.config?.url === '/auth/me'
          ? 'The browser could not save your session. Check your cookie settings and try again.'
          : accountError(err, 'Could not connect. Please try again.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-hidden">
      <div className="noir-atmosphere" aria-hidden />
      <div className="noir-grid" aria-hidden />

      {/* Top utility bar */}
      <header className="relative z-10 w-full max-w-[1080px] mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
            style={{
              background: 'linear-gradient(150deg, #c2144f 0%, #810b38 60%, #541a1a 100%)',
              boxShadow: '0 6px 18px rgba(129,11,56,.5), inset 0 1px 0 rgba(255,255,255,.28)',
            }}
            aria-hidden
          >
            <Sparkles size={15} className="text-[#fdf3e9]" />
          </span>
          <div>
            <span className="block text-[15px] font-extrabold tracking-tight text-[var(--text)] leading-none">
              InterviewIQ
            </span>
            <span className="block text-[9.5px] font-semibold uppercase tracking-[.18em] text-[var(--text-3)] mt-1">
              Performance Intelligence
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPreference(dark ? 'light' : 'dark')}
          className="w-10 h-10 inline-flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-2)] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          aria-label={dark ? 'Switch to light appearance' : 'Switch to dark appearance'}
          title={dark ? 'Light appearance' : 'Dark appearance'}
        >
          <ThemeIcon size={17} aria-hidden />
        </button>
      </header>

      {/* Main split container */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-[980px] grid lg:grid-cols-12 gap-8 lg:gap-10 items-center anim-fade-up">
          {/* Left editorial pitch (desktop) */}
          <div className="hidden lg:block lg:col-span-6 space-y-6 pr-2">
            <div>
              <p className="kicker mb-3">AI Mock Interview Studio</p>
              <h1 className="display text-[40px] leading-[1.06] text-[var(--text)]">
                Practice smarter<span className="text-[var(--accent)]">.</span><br />
                Speak with clarity<span className="text-[var(--accent)]">.</span>
              </h1>
              <p className="text-[14.5px] text-[var(--text-2)] mt-4 leading-relaxed max-w-md">
                Record mock interviews, run timed technical rounds, and track measurable progress across speech delivery and answer quality.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
                <div
                  key={title}
                  className="flex items-start gap-3.5 p-3.5 rounded-xl border border-[var(--border-2)] bg-[var(--surface)]/80"
                >
                  <span
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border"
                    style={{ background: 'var(--accent-bg)', borderColor: 'rgba(194,20,79,.28)', color: 'var(--accent)' }}
                    aria-hidden
                  >
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-bold text-[var(--text)]">{title}</p>
                    <p className="text-[12.5px] text-[var(--text-3)] mt-0.5 leading-snug">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right auth card */}
          <section className="lg:col-span-6 w-full max-w-[440px] mx-auto panel-focus p-6 sm:p-8 relative overflow-hidden">
            <span className="glow-burgundy -top-20 -right-16 w-56 h-56 opacity-50" aria-hidden />
            <div className="relative">
              <p className="kicker mb-2">{register ? 'Get Started' : 'Welcome Back'}</p>
              <h2 className="text-[24px] font-extrabold tracking-tight text-[var(--text)]">
                {register ? 'Create your account' : 'Sign in to InterviewIQ'}
              </h2>
              <p className="text-[13px] text-[var(--text-3)] mt-1.5 mb-6">
                {register
                  ? 'Your recordings, live sessions, and coach history stay private to your account.'
                  : 'Enter your credentials to access your interview reports and AI coach.'}
              </p>

              <form className="grid gap-4" onSubmit={submit}>
                {register && (
                  <div>
                    <label htmlFor="auth-name" className="field-label">Display name</label>
                    <input
                      id="auth-name" aria-invalid={field === "name"} aria-describedby={field === "name" ? "field-error" : undefined}
                      name="name"
                      type="text"
                      autoComplete="name"
                      placeholder="e.g. Alex Nguyen"
                      required
                      maxLength={80}
                    />
                    {problem('name')}
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="field-label">Email address</label>
                  <input
                    id="auth-email" aria-invalid={field === "email"} aria-describedby={field === "email" ? "field-error" : undefined}
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    required
                    maxLength={254}
                  />
                  {problem('email')}
                </div>

                <div>
                  <label htmlFor="auth-password" className="field-label">Password</label>
                  <div className="relative">
                    <input
                      id="auth-password" aria-invalid={field === "password"} aria-describedby={field === "password" ? "field-error" : undefined}
                      name="password"
                      type={showPwd ? 'text' : 'password'}
                      autoComplete={register ? 'new-password' : 'current-password'}
                      placeholder={register ? 'At least 8 characters' : 'Enter your password'}
                      required
                      minLength={register ? 8 : undefined}
                      maxLength={128}
                      className="pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--accent-bg-2)] transition-colors cursor-pointer"
                      aria-label={showPwd ? 'Hide password' : 'Show password'}
                    >
                      {showPwd ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                    </button>
                  </div>
                  {problem('password')}
                  {register && (
                    <p className="text-[12px] text-[var(--text-3)] mt-1.5">
                      Use at least 8 characters.
                    </p>
                  )}
                </div>

                {error && !field && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 p-3 rounded-xl border text-[13px] leading-snug"
                    style={{
                      background: 'var(--error-bg)',
                      borderColor: 'rgba(239, 106, 95, .32)',
                      color: 'var(--error)',
                    }}
                  >
                    <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary btn-lg w-full justify-center mt-1"
                  disabled={busy}
                >
                  {busy ? (
                    <>
                      <span className="spinner w-4 h-4 shrink-0" aria-hidden />
                      {register ? 'Creating account…' : 'Signing in…'}
                    </>
                  ) : (
                    <>
                      {register ? 'Create account' : 'Sign in'}
                      <ArrowRight size={15} aria-hidden />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[var(--border-2)] flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <span className="text-[var(--text-2)]">
                  {register ? 'Already have an account?' : 'New to InterviewIQ?'}
                </span>
                <Link
                  className="font-bold text-[var(--accent)] hover:underline inline-flex items-center gap-1"
                  to={register ? '/login' : '/register'}
                  state={state}
                >
                  {register ? 'Sign in' : 'Create an account'}
                  <ArrowRight size={13} aria-hidden />
                </Link>
              </div>

              <p className="mt-4 flex items-center gap-1.5 text-[11.5px] text-[var(--text-3)]">
                <ShieldCheck size={13.5} className="shrink-0 text-[var(--success)]" aria-hidden />
                Secured with HttpOnly session cookies &amp; per-user isolation.
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-[1080px] mx-auto px-4 sm:px-6 pb-5 text-center text-[11.5px] text-[var(--text-3)]">
        InterviewIQ · AI Video, Speech &amp; NLP Performance Intelligence
      </footer>
    </div>
  )
}
