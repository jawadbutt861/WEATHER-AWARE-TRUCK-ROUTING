import { CheckCircle2, AlertOctagon, Clock, Wind, CloudRain, Snowflake, AlertTriangle } from 'lucide-react'
import { riskInfo, formatDuration, formatETA, milesToKm, ROUTE_COLORS } from '../riskColors'

function buildRationale(route, allRoutes) {
  const m = route.metrics
  const fastest = [...allRoutes].sort((a, b) => a.duration_seconds - b.duration_seconds)[0]
  const timeDiff = route.duration_seconds - fastest.duration_seconds
  const timeSaved = timeDiff > 0 ? null : Math.abs(timeDiff)
  const parts = []
  if (m.no_travel_miles === 0 && m.severe_miles === 0) parts.push('no severe conditions')
  if (m.severe_miles > 0) parts.push(`${m.severe_miles} mi severe`)
  if (m.high_miles === 0 && m.severe_miles === 0) parts.push('zero high-risk miles')
  if (timeSaved && timeSaved > 60) parts.push(`saves ${formatDuration(timeSaved)} vs other routes`)
  if (m.average_risk_score <= 1.5) parts.push('lowest overall risk')
  return parts.length ? parts.join(' · ') : 'best safety profile among all three routes'
}

function weatherAlerts(route) {
  const cps = route.checkpoints || []
  if (!cps.length) return []
  const alerts = []
  const maxWind = Math.max(...cps.map((c) => c.wind_mph))
  const maxRain = Math.max(...cps.map((c) => c.rain_in_hr))
  const maxSnow = Math.max(...cps.map((c) => c.snow_in_hr))
  const hasEscalation = cps.some((c) => c.load_escalated)
  if (maxWind >= 25) alerts.push({ icon: <Wind size={11} />, text: `Wind up to ${maxWind.toFixed(0)} mph`, cls: 'alert-wind' })
  if (maxRain >= 0.10) alerts.push({ icon: <CloudRain size={11} />, text: 'Rain expected', cls: 'alert-rain' })
  if (maxSnow >= 0.5) alerts.push({ icon: <Snowflake size={11} />, text: 'Snow expected', cls: 'alert-snow' })
  if (hasEscalation) alerts.push({ icon: <AlertTriangle size={11} />, text: 'Load escalates risk', cls: 'alert-escalation' })
  return alerts
}

export default function RouteSummaryCards({ routes, selectedRouteId, onSelectRoute, departureTime, units }) {
  if (!routes?.length) return null
  const isMetric = units === 'metric'
  const sorted = [...routes].sort((a, b) => a.route_id.localeCompare(b.route_id))

  function routeTag(route) {
    if (route.is_recommended) return 'Safest'
    const fastest = [...routes].sort((a, b) => a.duration_seconds - b.duration_seconds)[0]
    return route.route_id === fastest.route_id ? 'Fastest' : 'Alt'
  }

  function dist(miles) {
    return isMetric ? `${milesToKm(miles)} km` : `${miles} mi`
  }

  return (
    <div className="route-cards">
      {sorted.map((route) => {
        const m = route.metrics
        const badge = riskInfo(Math.round(m.average_risk_score) || 1)
        const color = ROUTE_COLORS[route.route_id] || '#2563EB'
        const alerts = weatherAlerts(route)
        const isSelected = route.route_id === selectedRouteId

        return (
          <button
            key={route.route_id} type="button"
            className={['route-card card', route.is_recommended && 'recommended', isSelected && 'selected'].filter(Boolean).join(' ')}
            onClick={() => onSelectRoute(route.route_id)}
          >
            <div className="route-card-head">
              <span className="route-name">
                <span className="route-color-dot" style={{ background: color }} />
                <span style={{ color }}>{route.name}</span>
                <span className="route-tag" style={{ background: color + '22', color }}>{routeTag(route)}</span>
              </span>
              {route.is_recommended && (
                <span className="pill pill-recommended"><CheckCircle2 size={12} /> Recommended</span>
              )}
            </div>

            {route.is_recommended && (
              <div className="rationale-banner">
                ✅ {buildRationale(route, routes)}
              </div>
            )}

            <div className="route-metrics">
              <Row label="Distance"    value={dist(route.distance_miles)} />
              <Row label="Travel Time" value={formatDuration(route.duration_seconds)} icon={<Clock size={11} />} />
              <Row label="Severe"      value={dist(m.severe_miles)}  danger={m.severe_miles > 0} />
              <Row label="High Risk"   value={dist(m.high_miles)}    danger={m.high_miles > 0} />
              <Row label="Avg Risk"    value={`${m.average_risk_score}/5`} />
              {departureTime && (
                <Row label="Arrives" value={formatETA(departureTime, route.duration_seconds)} fullWidth />
              )}
            </div>

            {m.no_travel_miles > 0 && (
              <p className="no-travel-warning">
                <AlertOctagon size={13} /> {dist(m.no_travel_miles)} of No Travel conditions
              </p>
            )}

            {alerts.length > 0 && (
              <div className="weather-alerts">
                {alerts.map((a, i) => (
                  <span key={i} className={`alert-badge ${a.cls || ''}`}>{a.icon} {a.text}</span>
                ))}
              </div>
            )}

            <span className="pill" style={{ background: badge.bg, color: badge.text }}>{badge.label} avg risk</span>
          </button>
        )
      })}
    </div>
  )
}

function Row({ label, value, danger, icon, fullWidth }) {
  return (
    <div className={['metric', danger && 'metric-danger', fullWidth && 'metric-full'].filter(Boolean).join(' ')}>
      <span className="metric-label">{icon}{icon && ' '}{label}</span>
      <span className="metric-value">{value}</span>
    </div>
  )
}
