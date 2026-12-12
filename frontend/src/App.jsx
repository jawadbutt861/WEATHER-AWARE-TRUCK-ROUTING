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
  const [units, setUnits] = useState('imperial')
  const [showHeatmap, setShowHeatmap] = useState(true)

  async function handleSubmit(payload) {
    setIsLoading(true)
    setError(null)
    setRoutes([])
    setSelectedRouteId(null)
    setHeatmapByHour({})
    setForecastHour(0)
    setIsPlaying(false)
    try {
      const data = await analyzeRoutes(payload)
      setRoutes(data.routes)
      setSelectedRouteId(data.routes.find((r) => r.is_recommended)?.route_id ?? null)
      setHeatmapByHour(data.heatmap_by_hour || {})
      setDepartureTime(payload.departure_time)
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.detail || err.message)
    } finally {
      setIsLoading(false)
    }
  }

  const heatmapPoints = useMemo(
    () => heatmapByHour[String(forecastHour)] || [],
    [heatmapByHour, forecastHour],
  )

  const togglePlay = useCallback(() => setIsPlaying((p) => !p), [])
  const toggleUnits = useCallback(() => setUnits((u) => u === 'metric' ? 'imperial' : 'metric'), [])
  const toggleHeatmap = useCallback(() => setShowHeatmap((v) => !v), [])

  useEffect(() => {
    if (isPlaying && forecastHour >= 48) setIsPlaying(false)
  }, [isPlaying, forecastHour])

  return (
    <div className="app">
      <aside className={`sidebar ${sidebarOpen ? '' : 'sidebar-closed'}`}>
        <button
          type="button"
          className="btn-icon sidebar-toggle"
          onClick={() => setSidebarOpen((o) => !o)}
          aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        >
          {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </button>

        {sidebarOpen && (
          <div className="sidebar-scroll">
            <header className="app-header">
              <h1><CloudRainWind size={20} /> Weather-Aware Truck Routing</h1>
              <p>Safer dispatch decisions, mile by mile.</p>
            </header>

            <TripInputForm
              onSubmit={handleSubmit}
              isLoading={isLoading}
              units={units}
              onToggleUnits={toggleUnits}
            />

            {error && <div className="error-banner">{error}</div>}

            {routes.length > 0 && (
              <RouteSummaryCards
                routes={routes}
                selectedRouteId={selectedRouteId}
                onSelectRoute={setSelectedRouteId}
                departureTime={departureTime}
                units={units}
              />
            )}

            {isLoading && (
              <div className="loading-hint">Fetching routes, weather and risk data…</div>
            )}
          </div>
        )}
      </aside>

      <main className="map-panel">
        <RouteMap
          routes={routes}
          selectedRouteId={selectedRouteId}
          onSelectRoute={setSelectedRouteId}
          heatmapPoints={heatmapPoints}
          showHeatmap={showHeatmap}
        />

        {routes.length > 0 && (
          <ForecastHeatmapSlider
            forecastHour={forecastHour}
            onChangeForecastHour={setForecastHour}
            departureTime={departureTime}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
          />
        )}

        <RiskLegend showHeatmap={showHeatmap} onToggleHeatmap={toggleHeatmap} />
      </main>
    </div>
  )
}
