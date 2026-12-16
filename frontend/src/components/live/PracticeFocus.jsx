import { Link } from 'react-router-dom'
import { preferredLanguage } from '../../language'

export default function PracticeFocus({ report }) {
  const answers = Array.isArray(report.results) ? report.results : []
  const weakest = answers.filter(a => Number.isFinite(a.answer_score)).sort((a,b) => a.answer_score - b.answer_score)[0]
  const advice = weakest?.feedback || report.areas_for_improvement?.[0]
  if (!advice && !weakest) return null
  const prompt = preferredLanguage() === 'vi-VN' ? 'Hãy giúp tôi luyện lại và nhận xét câu trả lời.' : 'Help me rehearse this question and review my next answer.'
  const practiceDraft = [prompt, weakest?.question, advice].filter(Boolean).join('\n')
  return <section className="mt-4 space-y-3">
    <h2 className="font-bold">Practice first</h2>
    {advice && <p>{advice}</p>}
    {weakest && <details>
      <summary className="cursor-pointer">{weakest.question} · {weakest.answer_score}/100</summary>
      <p className="py-2">{weakest.candidate_answer || 'No answer captured'}</p>
    </details>}
    <Link className="btn btn-primary" to="/coach" state={{ practiceDraft, source: { kind: 'live', id: report.id } }}>Practice with Coach</Link>
  </section>
}
