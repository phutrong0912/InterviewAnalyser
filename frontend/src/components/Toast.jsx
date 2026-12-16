import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

export function useToast() {
  const ctx = useContext(ToastContext)
  if (ctx) return ctx
  return { show: () => {}, success: () => {}, error: () => {}, info: () => {} }
}

const ICONS = {
  success: { Icon: CheckCircle2, color: 'var(--success)', bg: 'var(--success-bg)' },
  error: { Icon: AlertCircle, color: 'var(--error)', bg: 'var(--error-bg)' },
  info: { Icon: Info, color: 'var(--accent)', bg: 'var(--accent-bg)' },
}

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])

  const timers = useRef(new Map())
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(timer => clearTimeout(timer))
  }, [])

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setItems((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const show = useCallback((message, tone = 'info', duration = 3600) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setItems((prev) => [...prev.slice(-3), { id, message, tone }])
    if (duration > 0) {
      timers.current.set(id, setTimeout(() => dismiss(id), duration))
    }
  }, [dismiss])

  const api = useMemo(() => ({
    show,
    success: (m, d) => show(m, 'success', d),
    error: (m, d) => show(m, 'error', d),
    info: (m, d) => show(m, 'info', d),
  }), [show])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="fixed bottom-20 lg:bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
        aria-live="polite"
        aria-atomic="true"
      >
        {items.map((item) => {
          const { Icon, color, bg } = ICONS[item.tone] || ICONS.info
          return (
            <div
              key={item.id}
              className="toast-card pointer-events-auto flex items-center gap-3 px-3.5 py-3 anim-fade-up"
              role={item.tone === 'error' ? 'alert' : 'status'}
            >
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: bg, color }}
                aria-hidden
              >
                <Icon size={15} />
              </span>
              <p className="text-[13px] font-medium text-[var(--text)] flex-1 leading-snug">
                {item.message}
              </p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--accent-bg-2)] transition-colors cursor-pointer shrink-0"
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
