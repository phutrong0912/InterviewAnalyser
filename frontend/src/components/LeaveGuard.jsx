import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'
import ConfirmDialog from './ConfirmDialog'

export default function LeaveGuard({ when, message, allowReport = false }) {
  const blocker = useBlocker(({ nextLocation }) => Boolean(when) && !(allowReport && /^\/interview\/\d+$/.test(nextLocation.pathname)))
  useEffect(() => {
    if (!when) return
    function warn(event) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [when])
  return <ConfirmDialog open={blocker.state === 'blocked'} title="Leave this page?" description={message}
    confirmLabel="Leave" cancelLabel="Stay" onConfirm={blocker.proceed} onCancel={blocker.reset}/>
}
