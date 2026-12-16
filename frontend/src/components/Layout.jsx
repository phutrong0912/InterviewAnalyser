import useDialogFocus from '../useDialogFocus'
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom'
import { FileText, Home, Upload, History, TrendingUp, Settings, Sun, Moon, Menu, X, ShieldCheck, Sparkles, MessagesSquare, Mic } from 'lucide-react'
import { useTheme } from '../theme'
import { useAuth } from '../account'
import { Suspense, useState, useEffect } from 'react'

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/analyze', label: 'Analyze', icon: Upload },
  { to: '/live-interview', label: 'Live Interview', shortLabel: 'Live', icon: Mic },
  { to: '/coach', label: 'AI Coach', shortLabel: 'Coach', icon: MessagesSquare },
  { to: '/history', label: 'History', icon: History },
  { to: '/progress', label: 'Progress', icon: TrendingUp },
  { to: "/career", label: "CV Studio", icon: FileText },
]

const MOBILE_DOCK_NAV = NAV.slice(0, 5)

function Brand({ compact }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 min-w-0 shrink-0 group">
      <span
        className="relative w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
        style={{
          background: 'linear-gradient(150deg, #c2144f 0%, #810b38 60%, #541a1a 100%)',
          boxShadow: '0 6px 18px rgba(129,11,56,.5), inset 0 1px 0 rgba(255,255,255,.28)',
        }}
      >
        <Sparkles size={15} className="text-[#fdf3e9]" />
      </span>
      {!compact && (
        <span className="min-w-0">
          <span className="block text-[15px] font-extrabold tracking-tight text-[var(--text)] leading-none truncate">
            InterviewIQ
          </span>
          <span className="hidden 2xl:block text-[9.5px] font-semibold uppercase tracking-[.19em] text-[var(--text-3)] mt-1">
            Performance Intelligence
          </span>
        </span>
      )}
    </Link>
  )
}

export default function Layout() {
  const { dark, setPreference } = useTheme()
  const auth = useAuth()
  const user = auth?.user
  const userInitial = (user?.name || user?.email || 'U').trim().charAt(0).toUpperCase()
  const [open, setOpen] = useState(false)
  const drawer = useDialogFocus(open, () => setOpen(false))
  const location = useLocation()

  // Close the drawer whenever the route changes
  useEffect(() => { setOpen(false) }, [location.pathname])

  // Lock scroll behind the drawer
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  const toggleTheme = () => setPreference(dark ? 'light' : 'dark')

  const ThemeIcon = dark ? Sun : Moon
  const themeLabel = dark ? 'Switch to light appearance' : 'Switch to dark appearance'

  return (
    <div className="relative min-h-screen flex flex-col">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      {/* Atmosphere — near-black canvas, burgundy bloom, technical grid */}
      <div className="noir-atmosphere" aria-hidden />
      <div className="noir-grid" aria-hidden />

      <header className="sticky top-0 z-40 px-3 sm:px-5 pt-3 sm:pt-4 pb-2">
        <nav aria-label="Primary" className="nav-pill mx-auto max-w-[1320px] flex items-center gap-2 pl-3 pr-2 py-1.5 sm:pl-4 sm:pr-2.5">
          <Brand />

          {/* Inline navigation — desktop */}
          <div className="hidden lg:flex items-center gap-0.5 xl:gap-1 mx-auto">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="nav-link max-xl:!px-1.5">
                <Icon size={14.5} strokeWidth={2.1} aria-hidden />
                {label}
              </NavLink>
            ))}
          </div>

          <div className="flex items-center gap-1 ml-auto lg:ml-0 shrink-0">
            {user?.role === "admin" && <NavLink to="/admin" title="Admin dashboard" aria-label="Admin dashboard" className="hidden lg:inline-flex nav-link !px-2"><ShieldCheck size={18} /></NavLink>}
            <Link
              to="/analyze"
              className="hidden 2xl:inline-flex btn btn-primary btn-sm"
            >
              New Analysis
            </Link>
            <NavLink
              to="/settings"
              className={({ isActive }) =>
                `hidden lg:inline-flex w-10 h-10 items-center justify-center rounded-full transition-colors duration-200 ${
                  isActive
                    ? 'bg-[var(--accent-bg)] text-[var(--accent)] border border-[var(--accent)]/30'
                    : 'text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--accent-bg-2)]'
                }`
              }
              aria-label="Settings"
              title="Settings"
            >
              <Settings size={17} aria-hidden />
            </NavLink>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-10 h-10 inline-flex items-center justify-center rounded-full text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--accent-bg-2)] transition-colors duration-200 cursor-pointer"
              aria-label={themeLabel}
              title={themeLabel}
            >
              <ThemeIcon size={17} aria-hidden />
            </button>
            {user && (
              <Link
                to="/settings"
                className="hidden sm:inline-flex items-center gap-2 pl-1 pr-2.5 h-9 rounded-full border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)] transition-colors"
                title={`Signed in as ${user.name || user.email}`}
                aria-label={`Account settings for ${user.name || user.email}`}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11.5px] font-extrabold text-[#fff7f0]"
                  style={{ background: 'var(--grad)' }}
                  aria-hidden
                >
                  {userInitial}
                </span>
                <span className="hidden 2xl:inline text-[12px] font-semibold text-[var(--text-2)] max-w-[96px] truncate">
                  {user.name || user.email}
                </span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="lg:hidden w-10 h-10 inline-flex items-center justify-center rounded-full text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--accent-bg-2)] transition-colors duration-200 cursor-pointer"
              aria-label="Open menu"
              aria-expanded={open}
              aria-controls="mobile-nav-drawer"
            >
              <Menu size={19} aria-hidden />
            </button>
          </div>
        </nav>
      </header>

      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 min-w-0 outline-none">
        <div className="w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-24 lg:pt-8 lg:pb-20">
          <Suspense fallback={<p role="status">Loading…</p>}><Outlet /></Suspense>
        </div>
      </main>

      <footer className="relative z-10 border-t border-[var(--border-2)] mb-16 lg:mb-0">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11.5px] text-[var(--text-3)]">
            InterviewIQ · AI Video, Speech &amp; NLP Performance Intelligence
          </p>
          <p className="text-[11.5px] text-[var(--text-3)] font-semibold tracking-wide uppercase">
            Red Noir Edition
          </p>
        </div>
      </footer>

      {/* Mobile bottom navigation dock (5 core destinations) */}
      <nav
        aria-label="Mobile navigation"
        className="bottom-nav fixed bottom-0 inset-x-0 z-40 lg:hidden px-2 pt-1.5"
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          {MOBILE_DOCK_NAV.map(({ to, label, shortLabel, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="bottom-nav-link">
              <Icon size={18} strokeWidth={2} aria-hidden />
              <span className="truncate max-w-full px-1">{shortLabel || label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Slide-in menu — small & tablet screens */}
      <div
        id="mobile-nav-drawer" ref={drawer}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        className={`fixed inset-0 z-50 lg:hidden ${open ? '' : 'invisible pointer-events-none'}`}
        aria-hidden={!open}
      >
        <div
          onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-black/70 backdrop-blur-[3px] transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
          aria-hidden
        />
        <div
          className={`drawer-panel absolute inset-y-0 right-0 w-[292px] max-w-[86vw] flex flex-col transition-transform duration-300 ease-out ${open ? 'translate-x-0' : 'translate-x-full'}`}
        >
          <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-[var(--border-2)]">
            <Brand />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-10 h-10 inline-flex items-center justify-center rounded-full text-[var(--text-2)] hover:bg-[var(--accent-bg-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
              aria-label="Close menu" data-initial-focus
            >
              <X size={18} aria-hidden />
            </button>
          </div>

          <nav className="px-3 py-4 flex-1 overflow-y-auto space-y-1">
            <p className="px-3 pb-2 kicker">Navigate</p>
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="drawer-link">
                <Icon size={17} strokeWidth={2} />
                {label}
              </NavLink>
            ))}
            <div className="pt-3 mt-3 border-t border-[var(--border-2)] space-y-1">
              <p className="px-3 pb-2 kicker">Account</p>
              {user?.role === "admin" && <NavLink to="/admin" className="drawer-link"><ShieldCheck size={17} />Admin dashboard</NavLink>}
              <NavLink to="/settings" className="drawer-link">
                <Settings size={17} strokeWidth={2} />
                Settings
              </NavLink>
              <button onClick={toggleTheme} className="drawer-link w-full text-left cursor-pointer">
                <ThemeIcon size={17} strokeWidth={2} />
                {dark ? 'Light appearance' : 'Dark appearance'}
              </button>
            </div>
          </nav>

          <div className="px-4 py-4 border-t border-[var(--border-2)]">
            <Link to="/analyze" className="btn btn-primary w-full justify-center">
              Start New Analysis
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
