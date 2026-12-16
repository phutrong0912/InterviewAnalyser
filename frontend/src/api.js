import axios from 'axios'
import { apiOrigin, checkApiResponse } from './api/config'

// Empty locally (uses Vite/serve_frontend /api proxy).
// On Vercel, set VITE_API_URL to your deployed backend origin (e.g. https://your-backend.hf.space).
const API_ORIGIN = apiOrigin(import.meta.env.VITE_API_URL)

export const apiUrl = (path) => {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  return `${API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`
}

const api = axios.create({
  baseURL: `${API_ORIGIN}/api`,
  withCredentials: true,
  timeout: 300000, // 5 min for large uploads
})

api.interceptors.request.use((config) => {
  if (['post', 'put', 'patch', 'delete'].includes(config.method)) {
    config.headers.set('X-InterviewIQ', '1')
  }
  return config
})

api.interceptors.response.use(checkApiResponse, (error) => {
  if (error.response?.status === 401 && !error.config?.url?.startsWith('/auth/')) {
    window.dispatchEvent(new Event('iq-session-expired'))
  }
  return Promise.reject(error)
})

export const uploadInterview = async (file, meta = {}, signal) => {
  const formData = new FormData()
  formData.append('file', file)
  if (meta.title) formData.append('title', meta.title)
  if (meta.interview_type) formData.append('interview_type', meta.interview_type)
  if (meta.target_role) formData.append('target_role', meta.target_role)
  if (meta.experience_level) formData.append('experience_level', meta.experience_level)
  if (meta.job_description) formData.append('job_description', meta.job_description)
  const res = await api.post('/interviews/upload', formData, {
    signal,
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return res.data
}

export const analyzeInterview = async (id, signal) => {
  const res = await api.post(`/interviews/${id}/analyze`, null, { signal })
  return res.data
}

export const getInterviews = async (skip = 0, limit = 50) => {
  const res = await api.get('/interviews', { params: { skip, limit } })
  return res.data
}

export const getInterview = async (id) => {
  const res = await api.get(`/interviews/${id}`)
  return res.data
}

export const getReport = async (id) => {
  const res = await api.get(`/interviews/${id}/report`)
  return res.data
}

export const getTranscript = async (id) => {
  const res = await api.get(`/interviews/${id}/transcript`)
  return res.data
}

export const getVideoUrl = (id) => apiUrl(`/api/interviews/${id}/video`)

export const getPdfUrl = (id) => apiUrl(`/api/interviews/${id}/pdf`)

export const getTimeline = async (id) => {
  const res = await api.get(`/interviews/${id}/timeline`)
  return res.data
}

export const deleteInterview = async (id) => {
  const res = await api.delete(`/interviews/${id}`)
  return res.data
}

export const renameInterview = async (id, title) => {
  const res = await api.patch(`/interviews/${id}`, { title })
  return res.data
}

export const getDashboard = async () => {
  const res = await api.get('/dashboard')
  return res.data
}

export const getProgress = async (limit = 20) => {
  const res = await api.get('/progress', { params: { limit } })
  return res.data
}

export const compareInterviews = async (id1, id2) => {
  const res = await api.get('/interviews/compare', { params: { id1, id2 } })
  return res.data
}

export default api
