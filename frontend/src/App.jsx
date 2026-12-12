import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CloudRainWind, PanelLeftClose, PanelLeftOpen, RefreshCw } from 'lucide-react'
import TripInputForm from './components/TripInputForm'
import RouteSummaryCards from './components/RouteSummaryCards'
import DepartureComparison from './components/DepartureComparison'
import RouteMap from './components/RouteMap'
import ForecastHeatmapSlider from './components/ForecastHeatmapSlider'
import RiskLegend from './components/RiskLegend'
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
  const [weatherLayer, setWeatherLayer] = useState('risk')
  const [showCheckpoints, setShowCheckpoints] = useState(true)
  const [departureComparisons, setDepartureComparisons] = useState([])
  const [fitToSelected, setFitToSelected] = useState(false)
  const stepTimer = useRef(null)

  function advanceSteps(compareDepartures) {
    setLoadingStep(0)
    let s = 0
    const lastStep = compareDepartures ? 5 : 4
    stepTimer.current = setInterval(() => {
      s += 1
      setLoadingStep(s)
      if (s >= lastStep) clearInterval(stepTimer.current)
    }, 1800)
  }

  async function handleSubmit(payload) {
    setIsLoading(true)
    setError(null)
    setRoutes([])
    setDepartureComparisons([])
    setSelectedRouteId(null)
    setHeatmapByHour({})
    setForecastHour(0)
    setIsPlaying(false)
    setLastPayload(payload)
    advanceSteps(payload.compare_departures)
    try {
      const data = await analyzeRoutes(payload)
      clearInterval(stepTimer.current)
      setLoadingStep(payload.compare_departures ? 6 : 5)
      setRoutes(data.routes)
      setSelectedRouteId(data.routes.find((r) => r.is_recommended)?.route_id ?? null)
      setHeatmapByHour(data.heatmap_by_hour || {})
      setDepartureComparisons(data.departure_comparisons || [])
      setDepartureTime(payload.departure_time)
    } catch (err) {
      clearInterval(stepTimer.current)
      const responseErrors = err?.response?.data
      const validationMessage = responseErrors && typeof responseErrors === 'object'
        ? Object.values(responseErrors).flat().join(' ')
        : ''
      const msg = responseErrors?.error || responseErrors?.detail || validationMessage || err.message || 'Something went wrong.'
      const human = humanizeError(msg, err?.response?.status)
      setError(human)
    } finally {
      setIsLoading(false)
    }
  }

  function humanizeError(msg, statusCode) {
    if (!msg) return { text: 'Something went wrong. Please try again.', retryable: true }
    const lower = String(msg).toLowerCase()
    if (lower.includes('could not find location') || lower.includes('geocod'))
      return { text: 'Could not locate that city — please check the spelling and try again.', retryable: false }
    if (lower.includes('routing'))
      return { text: 'No driving route found. Try checking the city names or choosing a nearby city.', retryable: false }
    if (lower.includes('weather') || lower.includes('forecast'))
      return { text: 'Live weather data is temporarily unavailable. Check your connection, then retry.', retryable: true }
    if (lower.includes('departure_time') || lower.includes('forecast window'))
      return { text: 'Choose a departure time within the available 8-day forecast window.', retryable: false }
    if (lower.includes('departure must be') || lower.includes('within 7 days'))
      return { text: 'Choose a departure time that leaves room for the +3h and +6h comparisons.', retryable: false }
    if (lower.includes('network error') || lower.includes('failed to fetch'))
      return { text: 'Could not reach the routing service. Check your connection and try again.', retryable: true }
    if (statusCode >= 500)
      return { text: 'A routing or data service had a problem. Please try again shortly.', retryable: true }
    return { text: String(msg), retryable: true }
  }

  const heatmapPoints = useMemo(
    () => heatmapByHour[String(forecastHour)] || [],
    [heatmapByHour, forecastHour],
  )

  const activeRoute = routes.find((r) => r.route_id === selectedRouteId) || routes[0]
  const tripDurationSeconds = activeRoute?.duration_seconds ?? null

  const togglePlay = useCallback(() => setIsPlaying((p) => !p), [])
  const toggleUnits = useCallback(() => setUnits((u) => (u === 'metric' ? 'imperial' : 'metric')), [])
  const toggleWeatherLayer = useCallback((layer) => {
    setWeatherLayer((active) => (active === layer ? null : layer))
  }, [])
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
    <main className="app">
      <div className={`sidebar ${sidebarOpen ? '' : 'sidebar-closed'}`}>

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

            {isLoading && (
              <LoadingSteps
                activeStep={loadingStep}
                compareDepartures={Boolean(lastPayload?.compare_departures)}
              />
            )}

            {error && (
              <div className="error-banner" role="alert">
                <p>{error.text}</p>
                {error.retryable && lastPayload && (
                  <button className="retry-btn" onClick={() => handleSubmit(lastPayload)}>
                    <RefreshCw size={13} /> Retry
                  </button>
                )}
              </div>
            )}

            {hasRoutes && (
              <>
                <RouteSummaryCards
                  routes={routes}
                  selectedRouteId={selectedRouteId}
                  onSelectRoute={handleSelectRoute}
                  departureTime={departureTime}
                  units={units}
                />
                <DepartureComparison comparisons={departureComparisons} units={units} />
              </>
            )}
          </div>
        )}
      </div>

      <div className="map-panel">
        <button
          type="button"
          className="btn-icon sidebar-map-toggle"
          onClick={() => setSidebarOpen((o) => !o)}
          aria-label={sidebarOpen ? 'Hide trip form' : 'Show trip form'}
        >
          {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          <span className="sidebar-toggle-label">{sidebarOpen ? 'Hide trip form' : 'Show trip form'}</span>
        </button>

        <section className="route-map-frame" aria-label="Route map">
          <RouteMap
            routes={routes}
            selectedRouteId={selectedRouteId}
            onSelectRoute={handleSelectRoute}
            heatmapPoints={heatmapPoints}
            weatherLayer={weatherLayer}
            showCheckpoints={showCheckpoints}
            fitToSelected={fitToSelected}
          />
        </section>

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
          weatherLayer={weatherLayer}
          onToggleLayer={toggleWeatherLayer}
          showCheckpoints={showCheckpoints}
          onToggleCheckpoints={toggleCheckpoints}
        />
      </div>
    </main>
  )
}
