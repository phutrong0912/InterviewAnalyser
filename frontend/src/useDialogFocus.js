import { useEffect, useRef } from 'react'

export default function useDialogFocus(open, close) {
  const ref = useRef(null)
  const onClose = useRef(close)
  useEffect(() => { onClose.current = close }, [close])
  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return
    const previous = document.activeElement
    const controls = () => Array.from(dialog.querySelectorAll('button:enabled, a[href], input:enabled, [tabindex="0"]'))
      .filter(el => el.getClientRects().length)
    const first = dialog.querySelector('[data-initial-focus]') || controls()[0]
    first?.focus()
    function keydown(event) {
      if (event.key === 'Escape') onClose.current?.()
      if (event.key !== 'Tab') return
      const items = controls()
      const start = items[0], end = items.at(-1)
      if (!dialog.contains(document.activeElement) || document.activeElement === (event.shiftKey ? start : end)) {
        event.preventDefault()
        const target = event.shiftKey ? end : start
        target?.focus()
      }
    }
    document.addEventListener('keydown', keydown)
    return () => {
      document.removeEventListener('keydown', keydown)
      previous?.focus()
    }
  }, [open])
  return ref
}
