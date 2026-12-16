import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock, Unlock } from 'lucide-react'
import { useToast } from '../Toast'
import ConfirmDialog from '../ConfirmDialog'
import api from '../../api'
import { accountError, useAuth } from '../../account'

export default function Accounts({ rows, refresh }) {
  const [target, setTarget] = useState(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const { user: actor } = useAuth()
  const password = useRef(null)
  const [roleError, setRoleError] = useState('')

  async function changeRole() {
    if (busy || !password.current.reportValidity()) return
    setBusy(true)
    try {
      await api.patch('/admin/users/' + target.id + '/role', {
        role: target.nextRole, current_password: password.current.value,
      })
      setTarget(null)
      toast.success('Role updated. The account must sign in again.')
      refresh()
    } catch (e) {
      setRoleError(accountError(e, 'Could not confirm the role change. Refresh the account list.'))
    } finally {
      setBusy(false)
    }
  }

  async function changeAccess() {
    if (busy) return
    setBusy(true)
    try {
      await api.patch('/admin/users/' + target.id, { locked: !target.locked })
      toast.success(target.locked ? 'Account unlocked' : 'Account locked and signed out')
      refresh()
    } catch (e) {
      toast.error(accountError(e, 'Could not confirm the change. Refresh before retrying.'))
    } finally {
      setBusy(false)
      setTarget(null)
    }
  }

  return <>
    <div className="panel px-5">
      {rows.map(user => <article key={user.id} className="admin-row">
        <div className="min-w-0 flex-1">
          <p className="font-bold">{user.name} <span className="font-normal text-[var(--text-3)]">#{user.id}</span></p>
          <p className="text-sm text-[var(--text-2)]">{user.email}</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <span className="badge badge-gray capitalize">{user.role}</span>
          <span className={'badge ' + (user.locked ? 'badge-red' : 'badge-green')}>{user.locked ? 'Locked' : 'Active'}</span>
          <Link className="btn btn-ghost btn-sm" to={'?view=sessions&user_id=' + user.id}>Sessions</Link>
          {user.id !== actor.id && !user.locked && <button className="btn btn-secondary btn-sm" onClick={() => {
            setRoleError('')
            setTarget({ ...user, nextRole: user.role === 'user' ? 'admin' : 'user' })
          }}>Change role</button>}
          {user.role === 'user' && <button className="btn btn-secondary btn-sm" onClick={() => setTarget(user)}>
            {user.locked ? <><Unlock size={14}/>Unlock</> : <><Lock size={14}/>Lock</>}
          </button>}
        </div>
      </article>)}
    </div>
    {target?.nextRole ? <ConfirmDialog open busy={busy} title={'Change role to ' + target.nextRole + '?'}
      description={target.email + ' will be signed out. ' + (target.nextRole === 'admin'
        ? 'This grants access to all administrative controls, including role changes.'
        : 'Administrator access will be removed.')}
      onConfirm={changeRole} onCancel={() => setTarget(null)} confirmLabel="Confirm role">
      <label className="block mt-4">Your current password
        <input required type="password" autoComplete="current-password" ref={password} maxLength={128}/>
      </label>
      {roleError && <p role="alert" className="text-[var(--error)]">{roleError}</p>}
    </ConfirmDialog> : target && <ConfirmDialog open busy={busy} title={target.locked ? 'Unlock account?' : 'Lock account?'}
      description={target.email + (target.locked ? ' can sign in again.' : ' will be signed out on all devices. Their history will be kept.')}
      tone={target.locked ? 'primary' : 'danger'} confirmLabel={target.locked ? 'Unlock' : 'Lock'}
      onCancel={() => setTarget(null)} onConfirm={changeAccess}/>}
  </>
}
