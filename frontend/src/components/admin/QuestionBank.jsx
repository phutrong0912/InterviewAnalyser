import { useState } from 'react'
import { Pencil, Plus, Undo2 } from 'lucide-react'
import LeaveGuard from '../LeaveGuard'
import ConfirmDialog from '../ConfirmDialog'
import api from '../../api'
import { accountError } from '../../account'
import { useToast } from '../Toast'

const levels = ['Easy', 'Medium', 'Hard']

export default function QuestionBank({ rows, language, refresh, draft, setDraft }) {
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const toast = useToast()

  async function save(row, changes) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api.post('/admin/questions', {
        language, key: row.question_id, version: row.version, enabled: row.enabled ?? true, ...changes,
      })
      toast.success('Question bank updated')
      setDraft(null)
      refresh()
    } catch (e) {
      setError(accountError(e, 'Could not confirm the update. Review the question before retrying.'))
    } finally {
      setPending(null)
      setBusy(false)
    }
  }

  function submit(e) {
    e.preventDefault()
    const content = Object.fromEntries(new FormData(e.currentTarget))
    if (Object.values(content).some(value => !value.trim())) {
      setError('Fill in each field before saving.')
      return
    }
    save(draft, { content })
  }

  return <>
    <LeaveGuard when={!!draft} message="Leaving will discard your question draft."/>
    {error && <p role="alert" className="text-[var(--error)]">{error}</p>}
    {draft ? <form className="panel p-5 space-y-4" onSubmit={submit}>
      <h2 className="display text-lg">{draft.question_id ? 'Edit question' : 'New question'} · {language === 'vi-VN' ? 'Vietnamese' : 'English'}</h2>
      <p className="text-sm text-[var(--text-3)]">Changes apply to future Live interviews. Edited questions use the reference below. The original graded dataset and AI Coach are unchanged.</p>
      <div className="grid sm:grid-cols-2 gap-4">
        <label>Category<input name="category" required maxLength={100} defaultValue={draft.category}/></label>
        <label>Difficulty<select name="difficulty" defaultValue={draft.difficulty}>
          {levels.map(level => <option key={level}>{level}</option>)}
        </select></label>
      </div>
      <label className="block">Question<textarea name="question" rows={3} maxLength={1500} required defaultValue={draft.question}/></label>
      <label className="block">Reference answer<textarea name="expected_answer" rows={5} maxLength={6000} required defaultValue={draft.expected_answer}/></label>
      <div className="flex gap-2 flex-wrap">
        <button className="btn btn-primary" disabled={busy}>Save question</button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => { setDraft(null); setError('') }}>Cancel</button>
      </div>
    </form> : <>
      <div className="flex items-center gap-2 justify-between flex-wrap">
        <p>Live interview · {language === 'vi-VN' ? 'Vietnamese' : 'English'}</p>
        <button className="btn btn-primary" onClick={() => setDraft({})}><Plus size={16}/>Add question</button>
      </div>
      <div className="panel px-5">
        {rows.map(row => <article key={row.question_id} className="py-5 border-b last:border-none border-[var(--border)] space-y-3">
          <div className="flex flex-wrap gap-2">
            <span className={'badge ' + (row.enabled ? 'badge-green' : 'badge-gray')}>{row.enabled ? 'Active' : 'Paused'}</span>
            <span>{row.category} · {row.difficulty} · {row.source}</span>
          </div>
          <h2 className="font-bold text-base">{row.question}</h2>
          <details><summary className="cursor-pointer text-[var(--text-2)]">Reference answer</summary>
            <p className="mt-2 whitespace-pre-wrap">{row.expected_answer}</p>
          </details>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-secondary btn-sm" onClick={() => { setDraft(row); window.scrollTo(0, 0) }}><Pencil size={14}/>Edit</button>
            <button className="btn btn-secondary btn-sm" onClick={() => setPending({row, action: row.enabled ? 'Pause' : 'Resume'})}>{row.enabled ? 'Pause' : 'Resume'}</button>
            {row.source === 'edited' && <button className="btn btn-ghost btn-sm" onClick={() => setPending({row, action:'Restore'})}><Undo2 size={15}/>Restore original</button>}
          </div>
        </article>)}
      </div>
    </>}
    {pending && <ConfirmDialog open busy={busy} title={pending.action + ' question?'} description={pending.row.question}
      confirmLabel={pending.action} onCancel={() => setPending(null)}
      onConfirm={() => save(pending.row, pending.action === 'Restore' ? { restore:true } : { enabled:!pending.row.enabled })}/>}
  </>
}
