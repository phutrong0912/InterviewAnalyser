import useDialogFocus from '../useDialogFocus'
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom'
import { FileText, Home, Upload, History, TrendingUp, Settings, Sun, Moon, Menu, X, ShieldCheck, MessagesSquare, Mic } from 'lucide-react'
import { useTheme } from '../theme'
import { useLanguage } from '../language'
import { useAuth } from '../account'
import { Suspense, useState, useEffect } from 'react'

const NAV = [
  { to: '/', label: 'Home', viLabel: 'Trang chủ', icon: Home, end: true },
  { to: '/analyze', label: 'Analyze', viLabel: 'Phân tích', icon: Upload },
  { to: '/live-interview', label: 'Live Interview', viLabel: 'Phỏng vấn', shortLabel: 'Live', viShortLabel: 'Live', icon: Mic },
  { to: '/coach', label: 'AI Coach', viLabel: 'Cố vấn AI', shortLabel: 'Coach', viShortLabel: 'Coach', icon: MessagesSquare },
  { to: '/history', label: 'History', viLabel: 'Lịch sử', icon: History },
  { to: '/progress', label: 'Progress', viLabel: 'Tiến độ', icon: TrendingUp },
  { to: '/career', label: 'CV Studio', viLabel: 'Hồ sơ CV', icon: FileText },
]

const MOBILE_DOCK_NAV = NAV.slice(0, 5)

function Brand({ compact }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 min-w-0 shrink-0 group">
      <img
        src="/logo.png"
        alt=""
        aria-hidden
        className="w-8 h-8 rounded-[10px] object-cover shrink-0 ring-1 ring-white/15 shadow-[0_6px_18px_rgba(129,11,56,.35)]"
      />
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
  const { isVi, t } = useLanguage()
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
  const themeLabel = dark
    ? t('Switch to light appearance', 'Chuyển sang giao diện sáng')
    : t('Switch to dark appearance', 'Chuyển sang giao diện tối')

  return (
    <div className="relative min-h-screen flex flex-col">
      <a href="#main-content" className="skip-link">{t('Skip to main content', 'Chuyển đến nội dung chính')}</a>
      {/* Atmosphere — near-black canvas, burgundy bloom, technical grid */}
      <div className="noir-atmosphere" aria-hidden />
      <div className="noir-grid" aria-hidden />

      <header className="sticky top-0 z-40 px-3 sm:px-5 pt-3 sm:pt-4 pb-2">
        <nav aria-label="Primary" className="nav-pill mx-auto max-w-[1440px] flex items-center justify-between gap-2 pl-3 pr-2 py-1.5 sm:pl-4 sm:pr-2.5 overflow-hidden">
          <Brand />

          {/* Inline navigation — desktop */}
          <div className="hidden lg:flex items-center justify-center gap-0.5 xl:gap-1 min-w-0">
            {NAV.map(({ to, label, viLabel, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="nav-link max-xl:!px-2">
                <Icon size={14.5} strokeWidth={2.1} aria-hidden />
                {isVi ? viLabel : label}
              </NavLink>
            ))}
          </div>

          <div className="flex items-center gap-1 ml-auto lg:ml-0 shrink-0">
            {user?.role === "admin" && <NavLink to="/admin" title={t('Admin dashboard', 'Quản trị')} aria-label={t('Admin dashboard', 'Quản trị')} className="hidden lg:inline-flex nav-link !px-2"><ShieldCheck size={18} /></NavLink>}
            <Link
              to="/analyze"
              className="hidden 2xl:inline-flex btn btn-primary btn-sm"
            >
              {t('New Analysis', 'Phân tích mới')}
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
              aria-label={t('Settings', 'Cài đặt')}
              title={t('Settings', 'Cài đặt')}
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
                className="hidden sm:inline-flex items-center gap-2 p-1 2xl:pl-1 2xl:pr-3 h-9 rounded-full border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)] transition-colors shrink-0"
                title={`Signed in as ${user.name || user.email}`}
                aria-label={`Account settings for ${user.name || user.email}`}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11.5px] font-extrabold text-[#fff7f0] shrink-0"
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
          <Suspense fallback={<p role="status">{t('Loading…', 'Đang tải…')}</p>}><Outlet /></Suspense>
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
          {MOBILE_DOCK_NAV.map(({ to, label, viLabel, shortLabel, viShortLabel, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="bottom-nav-link">
              <Icon size={18} strokeWidth={2} aria-hidden />
              <span className="truncate max-w-full px-1">{isVi ? (viShortLabel || viLabel) : (shortLabel || label)}</span>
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
            <p className="px-3 pb-2 kicker">{t('Navigate', 'Điều hướng')}</p>
            {NAV.map(({ to, label, viLabel, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="drawer-link">
                <Icon size={17} strokeWidth={2} />
                {isVi ? viLabel : label}
              </NavLink>
            ))}
            <div className="pt-3 mt-3 border-t border-[var(--border-2)] space-y-1">
              <p className="px-3 pb-2 kicker">{t('Account', 'Tài khoản')}</p>
              {user?.role === "admin" && <NavLink to="/admin" className="drawer-link"><ShieldCheck size={17} />{t('Admin dashboard', 'Quản trị')}</NavLink>}
              <NavLink to="/settings" className="drawer-link">
                <Settings size={17} strokeWidth={2} />
                {t('Settings', 'Cài đặt')}
              </NavLink>
              <button onClick={toggleTheme} className="drawer-link w-full text-left cursor-pointer">
                <ThemeIcon size={17} strokeWidth={2} />
                {dark ? t('Light appearance', 'Giao diện sáng') : t('Dark appearance', 'Giao diện tối')}
              </button>
            </div>
          </nav>

          <div className="px-4 py-4 border-t border-[var(--border-2)]">
            <Link to="/analyze" className="btn btn-primary w-full justify-center">
              {t('Start New Analysis', 'Bắt đầu phân tích mới')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
