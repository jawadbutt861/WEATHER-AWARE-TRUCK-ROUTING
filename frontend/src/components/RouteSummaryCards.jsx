import { CheckCircle2, AlertOctagon, Clock, Route as RouteIcon } from 'lucide-react'
import { riskInfo, formatDuration } from '../riskColors'

export default function RouteSummaryCards({ routes, selectedRouteId, onSelectRoute }) {
  if (!routes?.length) return null

  return (
    <div className="route-cards">
      {routes.map((route) => {
        const m = route.metrics
        const badge = riskInfo(Math.round(m.average_risk_score) || 1)
        const classes = [
          'route-card',
          'card',
          route.is_recommended && 'recommended',
          route.route_id === selectedRouteId && 'selected',
        ].filter(Boolean).join(' ')

        return (
          <button
            key={route.route_id}
            type="button"
            className={classes}
            onClick={() => onSelectRoute(route.route_id)}
          >
            <div className="route-card-head">
              <span className="route-name"><RouteIcon size={15} /> {route.name}</span>
              {route.is_recommended && (
                <span className="pill pill-recommended">
                  <CheckCircle2 size={13} /> Recommended
                </span>
              )}
            </div>

            <div className="route-metrics">
              <Row label="Distance" value={`${route.distance_miles} mi`} />
              <Row
                label="Travel Time"
                value={formatDuration(route.duration_seconds)}
                icon={<Clock size={12} />}
              />
              <Row
                label="Severe Miles"
                value={`${m.severe_miles} mi`}
                danger={m.severe_miles > 0}
              />
              <Row
                label="High Miles"
                value={`${m.high_miles} mi`}
                danger={m.high_miles > 0}
              />
              <Row label="Avg Risk" value={`${m.average_risk_score}/5`} />
            </div>

            {m.no_travel_miles > 0 && (
              <p className="no-travel-warning">
                <AlertOctagon size={14} />
                {m.no_travel_miles} mi of No Travel conditions on this route.
              </p>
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

function Row({ label, value, danger, icon }) {
  return (
    <div className={'metric' + (danger ? ' metric-danger' : '')}>
      <span className="metric-label">{icon} {label}</span>
      <span className="metric-value">{value}</span>
    </div>
  )
}
