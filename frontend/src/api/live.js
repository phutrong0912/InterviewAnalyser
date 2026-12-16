/**
 * Live AI Interview API client.
 *
 * A second, separate interview workflow alongside the existing video-upload
 * analysis. Browser speech recognition transcribes the spoken answer; the
 * backend scores it against the Q&A dataset's reference answers.
 */
import api from '../api'

export const LIVE_ROUTE = '/live-interview'

export async function getLiveDatasetInfo(language, cvId) {
  const res = await api.get(cvId ? '/live-interviews/cv-dataset/' + encodeURIComponent(cvId) : '/live-interviews/dataset', { params: { language } })
  return res.data
}

export async function startLiveSession({ cvId, totalQuestions, categories, seed, difficulty, answerSeconds, language } = {}) {
  const res = await api.post('/live-interviews/start', {
    cv_id: cvId || undefined,
    total_questions: totalQuestions,
    categories: categories || null,
    seed: seed ?? null,
    difficulty: difficulty || null,
    answer_seconds: answerSeconds,
    language,
  })
  return res.data
}

export async function submitLiveAnswer(sessionId, payload) {
  const res = await api.post(`/live-interviews/${sessionId}/answer`, {
    question_id: payload.questionId,
    transcript: payload.transcript,
    duration_s: payload.durationS || 0,
    pause_count: payload.pauseCount || 0,
    pause_seconds_total: payload.pauseSecondsTotal || 0,
  })
  return res.data
}

export async function saveLiveAudio(sessionId, questionId, blob) {
  const form = new FormData()
  form.append('audio', blob, 'answer')
  await api.put(`/live-interviews/${sessionId}/audio/${encodeURIComponent(questionId)}`, form)
}

export async function transcribeLiveAudio(blob, language = 'en-US') {
  const form = new FormData()
  form.append('audio', blob, 'answer.webm')
  form.append('language', language)
  const res = await api.post('/live-interviews/transcribe', form)
  return res.data
}

export async function fetchQuestionTts(text, language = 'en-US') {
  const res = await api.post('/live-interviews/tts', { text, language }, { responseType: 'blob' })
  return res.data
}

export async function finishLiveSession(sessionId) {
  const res = await api.post(`/live-interviews/${sessionId}/finish`)
  return res.data
}

export async function abandonLiveSession(sessionId) {
  const res = await api.post(`/live-interviews/${sessionId}/abandon`)
  return res.data
}

export async function listLiveSessions(skip = 0, limit = 50) {
  const res = await api.get('/live-interviews', { params: { skip, limit } })
  return res.data
}

export async function getLiveReport(sessionId) {
  const res = await api.get(`/live-interviews/${sessionId}/report`)
  return res.data
}

export async function deleteLiveSession(sessionId) {
  const res = await api.delete(`/live-interviews/${sessionId}`)
  return res.data
}
