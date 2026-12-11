import axios from 'axios'

const isDev = import.meta.env.DEV

const api = axios.create({
  baseURL: isDev
    ? 'http://localhost:8000/api/routing'
    : '/api/routing',
  timeout: 60000,
})

export async function analyzeRoutes(payload) {
  const response = await api.post('/analyze/', payload)
  return response.data
}
