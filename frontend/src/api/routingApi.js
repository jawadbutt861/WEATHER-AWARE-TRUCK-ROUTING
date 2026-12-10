/**
 * The one place that knows how to talk to our Django backend.
 *
 * In development the backend runs at http://localhost:8000 and exposes
 * POST /api/routing/analyze/. Set VITE_API_BASE_URL in frontend/.env
 * when deploying.
 */
import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/routing',
  timeout: 60000, // weather + routing lookups can take a few seconds
})

/**
 * Send the trip form data and get back:
 * { routes: [...], heatmap_by_hour: { "0": [...], ... } }
 */
export async function analyzeRoutes(payload) {
  const response = await api.post('/analyze/', payload)
  return response.data
}
