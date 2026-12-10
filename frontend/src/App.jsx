/**
 * App - owns all top-level state and the responsive layout.
 *
 * Desktop (>=1024px): split screen, fixed left sidebar (form + route
 * cards), full-height map on the right with floating slider + legend.
 * Tablet: collapsible sidebar drawer. Mobile: map-first flow with
 * swipeable route cards below.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CloudRainWind, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import TripInputForm from './components/TripInputForm'
import RouteSummaryCards from './components/RouteSummaryCards'
import RouteMap from './components/RouteMap'
import ForecastHeatmapSlider from './components/ForecastHeatmapSlider'
import RiskLegend from './components/RiskLegend'
import { analyzeRoutes } from './api/routingApi'

export default function App() {
  const [routes, setRoutes] = useState([])
  const [selectedRouteId, setSelectedRouteId] = useState(null)
  const [heatmapByHour, setHeatmapByHour] = useState({})
  const [forecastHour, setForecastHour] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)
  const [departureTime, setDepartureTime] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  async function handleSubmit(payload) {
    setIsLoading(true)
    setError(null)
    setRoutes([])
    setSelectedRouteId(null)
    setHeatmapByHour({})
    setForecastHour(0)
    try {
      const data = await analyzeRoutes(payload)
      setRoutes(data.routes)
      setSelectedRouteId(data.routes.find((r) => r.is_recommended)?.route_id)
      setHeatmapByHour(data.heatmap_by_hour || {})
      setDepartureTime(payload.departure_time)
    } catch (err) {
      const message =
        err?.response?.data?.error ||
        err?.response?.data?.detail ||
        err.message ||
        'Something went wrong analyzing the routes.'
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }

  // Hourly heatmap points for the slider's current position (memoized).
  const heatmapPoints = useMemo(
    () => heatmapByHour[String(forecastHour)] || [],
    [heatmapByHour, forecastHour],
  )

  const togglePlay = useCallback(() => setIsPlaying((p) => !p), [])
  const changeForecastHour = useCallback((updater) => {
    setForecastHour((h) => (typeof updater === 'function' ? updater(h) : updater))
  }, [])

  // Stop playing once we've scrubbed to the end manually.
  useEffect(() => {
    if (isPlaying && forecastHour >= 48) setIsPlaying(false)
  }, [forecastHour, isPlaying])

  return (
    <div className="app">
      <aside className={`sidebar ${sidebarOpen ? '' : 'sidebar-closed'}`}>
        <button
          type="button"
          className="btn-icon sidebar-toggle"
          onClick={() => setSidebarOpen((o) => !o)}
          aria-label={sidebarOpen ? 'Hide routes' : 'Show routes'}
        >
          {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </button>

        {sidebarOpen && (
          <div className="sidebar-scroll">
            <header className="app-header">
              <h1>
                <CloudRainWind size={20} /> Weather-Aware Truck Routing
              </h1>
              <p>Safer dispatch decisions, mile by mile.</p>
            </header>

            <TripInputForm onSubmit={handleSubmit} isLoading={isLoading} />

            {error && <div className="error-banner">{error}</div>}

            {routes.length > 0 && (
              <RouteSummaryCards
                routes={routes}
                selectedRouteId={selectedRouteId}
                onSelectRoute={setSelectedRouteId}
              />
            )}

            {isLoading && <div className="loading-hint">Fetching routes, weather and risk data…</div>}
          </div>
        )}
      </aside>

      <main className="map-panel">
        <RouteMap
          routes={routes}
          selectedRouteId={selectedRouteId}
          onSelectRoute={setSelectedRouteId}
          heatmapPoints={heatmapPoints}
        />

        {routes.length > 0 && (
          <ForecastHeatmapSlider
            forecastHour={forecastHour}
            onChangeForecastHour={changeForecastHour}
            departureTime={departureTime}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
          />
        )}

        <RiskLegend />
      </main>
    </div>
  )
}
