
import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/routing',
  timeout: 60000, // weather + routing lookups can take a few seconds
})

export async function analyzeRoutes(payload) {
  const response = await api.post('/analyze/', payload)
  return response.data
}
