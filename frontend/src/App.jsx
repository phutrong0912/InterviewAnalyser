import { createBrowserRouter, createRoutesFromElements, RouterProvider, Outlet, Route, Navigate } from 'react-router-dom'
import { lazy, useEffect, useState } from 'react'
import { AuthProvider, RequireAccount } from './auth'
import LoginPage from './pages/LoginPage'
import Layout from './components/Layout'
import { ToastProvider } from './components/Toast'
import { ThemeContext } from './theme'
import { LanguageContext, preferredLanguage, savePreferredLanguage } from './language'

const CareerPage = lazy(() => import("./pages/CareerPage"))
const AdminPage = lazy(() => import("./pages/AdminPage"))
const HomePage = lazy(() => import('./pages/HomePage'))
const AnalyzeInterview = lazy(() => import('./pages/AnalyzeInterview'))
const InterviewHistory = lazy(() => import('./pages/InterviewHistory'))
const InterviewReport = lazy(() => import('./pages/InterviewReport'))
const ProgressPage = lazy(() => import('./pages/ProgressPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const LiveInterviewPage = lazy(() => import('./pages/LiveInterviewPage'))
const CoachPage = lazy(() => import('./pages/CoachPage'))

function resolveTheme(pref, systemDark) {
  if (pref === 'dark') return true
  if (pref === 'light') return false
  return systemDark
}

function PageLoadError() {
  return (
    <main className="min-h-screen grid place-items-center p-5">
      <div className="panel p-6 max-w-md space-y-4">
        <h1 className="display text-2xl" role="alert">This page could not load</h1>
        <p>Check your connection and reload to get the latest version of InterviewIQ.</p>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload page</button>
      </div>
    </main>
  )
}

const router = createBrowserRouter(createRoutesFromElements(
  <Route errorElement={<PageLoadError />} element={<AuthProvider><Outlet /></AuthProvider>}>
    <Route path="/login" element={<LoginPage key="login" />} />
    <Route path="/register" element={<LoginPage key="register" register />} />
    <Route element={<RequireAccount />}>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/analyze" element={<AnalyzeInterview />} />
        <Route path="/live-interview" element={<LiveInterviewPage />} />
        <Route path="/coach" element={<CoachPage />} />
        <Route path="/history" element={<InterviewHistory />} />
        <Route path="/progress" element={<ProgressPage />} />
        <Route path="/interview/:id" element={<InterviewReport />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/career" element={<CareerPage />} />
        <Route path="/admin" element={<AdminPage />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Route>
))

function App() {
  // Red Noir is the native surface — dark unless the user opts into light.
  // New key because the system flipped from light-first to dark-first.
  const [preference, setPreference] = useState(() => localStorage.getItem('iq-theme-v2') || 'dark')
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  const [language, setLanguageState] = useState(preferredLanguage)

  const setLanguage = (next) => {
    const normalized = next === 'vi-VN' ? 'vi-VN' : 'en-US'
    setLanguageState(normalized)
    savePreferredLanguage(normalized)
  }

  useEffect(() => {
    document.documentElement.lang = language === 'vi-VN' ? 'vi' : 'en'
  }, [language])

  const isVi = language === 'vi-VN'
  const t = (en, vi) => (isVi ? vi : en)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const onChange = (e) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const dark = resolveTheme(preference, systemDark)
  useEffect(() => {
    document.documentElement.classList.toggle('light', !dark)
    document.body.classList.toggle('light', !dark)
    localStorage.setItem('iq-theme-v2', preference)
  }, [dark, preference])

  return (
    <LanguageContext.Provider value={{ language, isVi, setLanguage, t }}>
      <ThemeContext.Provider value={{ dark, preference, setPreference }}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </ThemeContext.Provider>
    </LanguageContext.Provider>
  )
}

export default App
