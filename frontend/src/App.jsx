import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CloudRainWind, PanelLeftClose, PanelLeftOpen, RefreshCw } from 'lucide-react'
import TripInputForm from './components/TripInputForm'
import RouteSummaryCards from './components/RouteSummaryCards'
import RouteMap from './components/RouteMap'
import ForecastHeatmapSlider from './components/ForecastHeatmapSlider'
import RiskLegend from './components/RiskLegend'
import WelcomeOverlay from './components/WelcomeOverlay'
import LoadingSteps from './components/LoadingSteps'
import { analyzeRoutes } from './api/routingApi'

export default function App() {
  const [routes, setRoutes] = useState([])
  const [selectedRouteId, setSelectedRouteId] = useState(null)
  const [heatmapByHour, setHeatmapByHour] = useState({})
  const [forecastHour, setForecastHour] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [loadingStep, setLoadingStep] = useState(0)
  const [error, setError] = useState(null)
  const [lastPayload, setLastPayload] = useState(null)
  const [departureTime, setDepartureTime] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [units, setUnits] = useState('imperial')
  const [showHeatmap, setShowHeatmap] = useState(true)
  const [showCheckpoints, setShowCheckpoints] = useState(true)
  const [fitToSelected, setFitToSelected] = useState(false)
  const stepTimer = useRef(null)

  function advanceSteps() {
    setLoadingStep(0)
    let s = 0
    stepTimer.current = setInterval(() => {
      s += 1
      setLoadingStep(s)
      if (s >= 4) clearInterval(stepTimer.current)
    }, 1800)
  }

  async function handleSubmit(payload) {
    setIsLoading(true)
    setError(null)
    setRoutes([])
    setSelectedRouteId(null)
    setHeatmapByHour({})
    setForecastHour(0)
    setIsPlaying(false)
    setLastPayload(payload)
    advanceSteps()
    try {
      const data = await analyzeRoutes(payload)
      clearInterval(stepTimer.current)
      setLoadingStep(5)
      setRoutes(data.routes)
      setSelectedRouteId(data.routes.find((r) => r.is_recommended)?.route_id ?? null)
      setHeatmapByHour(data.heatmap_by_hour || {})
      setDepartureTime(payload.departure_time)
    } catch (err) {
      clearInterval(stepTimer.current)
      const msg = err?.response?.data?.error || err?.response?.data?.detail || err.message || 'Something went wrong.'
      const human = humanizeError(msg)
      setError(human)
    } finally {
      setIsLoading(false)
    }
  }

  function humanizeError(msg) {
    if (!msg) return { text: 'Something went wrong. Please try again.', retryable: true }
    if (msg.toLowerCase().includes('could not find location') || msg.toLowerCase().includes('geocod'))
      return { text: 'Could not locate that city — please check the spelling and try again.', retryable: false }
    if (msg.toLowerCase().includes('routing'))
      return { text: 'No driving route found between those two cities.', retryable: false }
    if (msg.toLowerCase().includes('weather') || msg.toLowerCase().includes('forecast'))
      return { text: 'Weather service is temporarily unavailable. Please try again in a moment.', retryable: true }
    if (msg.toLowerCase().includes('departure_time') || msg.toLowerCase().includes('forecast window'))
      return { text: 'Departure time must be within the next 8 days (weather forecasts don\'t go further).', retryable: false }
    return { text: msg, retryable: true }
  }

  const heatmapPoints = useMemo(
    () => heatmapByHour[String(forecastHour)] || [],
    [heatmapByHour, forecastHour],
  )

  const activeRoute = routes.find((r) => r.route_id === selectedRouteId) || routes[0]
  const tripDurationSeconds = activeRoute?.duration_seconds ?? null

  const togglePlay = useCallback(() => setIsPlaying((p) => !p), [])
  const toggleUnits = useCallback(() => setUnits((u) => (u === 'metric' ? 'imperial' : 'metric')), [])
  const toggleHeatmap = useCallback(() => setShowHeatmap((v) => !v), [])
  const toggleCheckpoints = useCallback(() => setShowCheckpoints((v) => !v), [])

  function handleSelectRoute(id) {
    setSelectedRouteId(id)
    setFitToSelected(true)
    setTimeout(() => setFitToSelected(false), 100)
  }

  useEffect(() => {
    if (isPlaying && forecastHour >= 48) setIsPlaying(false)
  }, [isPlaying, forecastHour])

  const hasRoutes = routes.length > 0

  return (
    <div className="app">
      <aside className={`sidebar ${sidebarOpen ? '' : 'sidebar-closed'}`}>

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

            {isLoading && <LoadingSteps activeStep={loadingStep} />}

            {error && (
              <div className="error-banner">
                <p>{error.text}</p>
                {error.retryable && lastPayload && (
                  <button className="retry-btn" onClick={() => handleSubmit(lastPayload)}>
                    <RefreshCw size={13} /> Retry
                  </button>
                )}
              </div>
            )}

            {hasRoutes && (
              <RouteSummaryCards
                routes={routes}
                selectedRouteId={selectedRouteId}
                onSelectRoute={handleSelectRoute}
                departureTime={departureTime}
                units={units}
              />
            )}
          </div>
        )}
      </aside>

      <main className="map-panel">
        {!hasRoutes && !isLoading && <WelcomeOverlay />}

        <button
          type="button"
          className="btn-icon sidebar-map-toggle"
          onClick={() => setSidebarOpen((o) => !o)}
          aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        >
          {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </button>

        <RouteMap
          routes={routes}
          selectedRouteId={selectedRouteId}
          onSelectRoute={handleSelectRoute}
          heatmapPoints={heatmapPoints}
          showHeatmap={showHeatmap}
          showCheckpoints={showCheckpoints}
          fitToSelected={fitToSelected}
        />

        {hasRoutes && (
          <ForecastHeatmapSlider
            forecastHour={forecastHour}
            onChangeForecastHour={setForecastHour}
            departureTime={departureTime}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
            tripDurationSeconds={tripDurationSeconds}
          />
        )}

        <RiskLegend
          showHeatmap={showHeatmap}
          onToggleHeatmap={toggleHeatmap}
          showCheckpoints={showCheckpoints}
          onToggleCheckpoints={toggleCheckpoints}
        />
      </main>
    </div>
  )
}
