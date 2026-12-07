import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, X } from 'lucide-react'

/**
 * Accessible glassmorphic confirmation dialog replacing native window.confirm.
 * Supports Escape to close, backdrop click, initial focus, and busy state.
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null)

  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onCancel?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onCancel])

  if (!open) return null

  const isDanger = tone === 'danger'

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 anim-fade-in"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-[4px]"
        onClick={() => { if (!busy) onCancel?.() }}
        aria-hidden
      />
      <div className="modal-card relative z-10 w-full max-w-md p-6 anim-fade-up">
        <button
          type="button"
          onClick={() => { if (!busy) onCancel?.() }}
          disabled={busy}
          className="absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--accent-bg-2)] transition-colors cursor-pointer"
          aria-label="Close dialog"
        >
          <X size={16} />
        </button>

        <div className="flex items-start gap-3.5 pr-8">
          <span
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
            style={{
              background: isDanger ? 'var(--error-bg)' : 'var(--accent-bg)',
              borderColor: isDanger ? 'rgba(239,106,95,.32)' : 'rgba(194,20,79,.32)',
              color: isDanger ? 'var(--error)' : 'var(--accent)',
            }}
            aria-hidden
          >
            <AlertTriangle size={18} />
          </span>
          <div className="min-w-0">
            <h2 id="confirm-dialog-title" className="text-[16px] font-bold text-[var(--text)] leading-snug">
              {title}
            </h2>
            {description && (
              <p id="confirm-dialog-desc" className="text-[13px] text-[var(--text-2)] mt-1.5 leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 mt-6">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="btn btn-secondary btn-sm"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`btn btn-sm ${isDanger ? 'btn-danger' : 'btn-primary'}`}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
