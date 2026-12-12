import { CheckCircle2, AlertOctagon, Clock, Route as RouteIcon, Wind, CloudRain } from 'lucide-react'
import { riskInfo, formatDuration, formatETA, milesToKm, ROUTE_COLORS, ROUTE_LABELS } from '../riskColors'

export default function RouteSummaryCards({ routes, selectedRouteId, onSelectRoute, departureTime, units }) {
  if (!routes?.length) return null

  const isMetric = units === 'metric'
  const sortedRoutes = [...routes].sort((a, b) => a.route_id.localeCompare(b.route_id))

  function routeLabel(route) {
    if (route.is_recommended) return 'Safest Route'
    const fastest = [...routes].sort((a, b) => a.duration_seconds - b.duration_seconds)[0]
    if (route.route_id === fastest.route_id) return 'Fastest Route'
    return 'Alternative Route'
  }

  function weatherAlerts(route) {
    const alerts = []
    const checkpoints = route.checkpoints || []
    const hasHighWind = checkpoints.some((c) => c.wind_mph >= 25)
    const hasRain = checkpoints.some((c) => c.rain_in_hr >= 0.10)
    const hasSnow = checkpoints.some((c) => c.snow_in_hr >= 0.5)
    if (hasHighWind) alerts.push({ icon: <Wind size={12} />, text: `Wind up to ${Math.max(...checkpoints.map(c => c.wind_mph)).toFixed(0)} mph` })
    if (hasRain) alerts.push({ icon: <CloudRain size={12} />, text: 'Rain expected' })
    if (hasSnow) alerts.push({ icon: <CloudRain size={12} />, text: 'Snow expected' })
    return alerts
  }

  function distLabel(miles) {
    return isMetric ? `${milesToKm(miles)} km` : `${miles} mi`
  }

  return (
    <div className="route-cards">
      {sortedRoutes.map((route) => {
        const m = route.metrics
        const badge = riskInfo(Math.round(m.average_risk_score) || 1)
        const color = ROUTE_COLORS[route.route_id] || '#2563EB'
        const alerts = weatherAlerts(route)
        const isSelected = route.route_id === selectedRouteId

        const classes = [
          'route-card card',
          route.is_recommended && 'recommended',
          isSelected && 'selected',
        ].filter(Boolean).join(' ')

        return (
          <button key={route.route_id} type="button" className={classes} onClick={() => onSelectRoute(route.route_id)}>
            <div className="route-card-head">
              <span className="route-name" style={{ color }}>
                <span className="route-color-dot" style={{ background: color }} />
                {route.name}
                <span className="route-sublabel">{routeLabel(route)}</span>
              </span>
              {route.is_recommended && (
                <span className="pill pill-recommended">
                  <CheckCircle2 size={13} /> Recommended
                </span>
              )}
            </div>

            <div className="route-metrics">
              <Row label="Distance" value={distLabel(route.distance_miles)} />
              <Row label="Travel Time" value={formatDuration(route.duration_seconds)} icon={<Clock size={12} />} />
              <Row label="Severe" value={distLabel(m.severe_miles)} danger={m.severe_miles > 0} />
              <Row label="High Risk" value={distLabel(m.high_miles)} danger={m.high_miles > 0} />
              <Row label="Avg Risk" value={`${m.average_risk_score}/5`} />
              {departureTime && (
                <Row
                  label="Arrives"
                  value={formatETA(departureTime, route.duration_seconds)}
                  fullWidth
                />
              )}
            </div>

            {m.no_travel_miles > 0 && (
              <p className="no-travel-warning">
                <AlertOctagon size={14} />
                {distLabel(m.no_travel_miles)} of No Travel conditions.
              </p>
            )}

            {alerts.length > 0 && (
              <div className="weather-alerts">
                {alerts.map((a, i) => (
                  <span key={i} className="alert-badge">
                    {a.icon} {a.text}
                  </span>
                ))}
              </div>
            )}

            <span className="pill" style={{ background: badge.bg, color: badge.text }}>
              {badge.label} avg
            </span>

            <p className="recommendation-reason">{route.recommendation_reason}</p>
          </button>
        )
      })}
    </div>
  )
}

function Row({ label, value, danger, icon, fullWidth }) {
  return (
    <div className={`metric${danger ? ' metric-danger' : ''}${fullWidth ? ' metric-full' : ''}`}>
      <span className="metric-label">{icon}{icon ? ' ' : ''}{label}</span>
      <span className="metric-value">{value}</span>
    </div>
  )
}
