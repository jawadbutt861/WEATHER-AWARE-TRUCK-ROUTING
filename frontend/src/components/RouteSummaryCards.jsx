/**
 * RouteSummaryCards - one comparison card per route.
 *
 * Clicking a card makes that route the "active" one on the map
 * (App.jsx owns selectedRouteId, we just report the click up).
 */
import { CheckCircle2, AlertOctagon, Clock, Route as RouteIcon } from 'lucide-react'
import { riskInfo, formatDuration } from '../riskColors'

export default function RouteSummaryCards({
  routes,
  selectedRouteId,
  onSelectRoute,
}) {
  if (!routes || routes.length === 0) return null

  return (
    <div className="route-cards">
      {routes.map((route) => {
        const badge = riskInfo(route.metrics.average_risk_score >= 1
          ? Math.round(route.metrics.average_risk_score)
          : 1)
        const isSelected = route.route_id === selectedRouteId
        return (
          <button
            key={route.route_id}
            type="button"
            className={[
              'route-card',
              'card',
              route.is_recommended ? 'recommended' : '',
              isSelected ? 'selected' : '',
            ].join(' ')}
            onClick={() => onSelectRoute(route.route_id)}
          >
            <div className="route-card-head">
              <span className="route-name">
                <RouteIcon size={15} /> {route.name}
              </span>
              {route.is_recommended && (
                <span className="pill pill-recommended">
                  <CheckCircle2 size={13} /> Recommended
                </span>
              )}
            </div>

            <div className="route-metrics">
              <Metric label="Distance" value={`${route.distance_miles} mi`} />
              <Metric
                label="Travel Time"
                value={formatDuration(route.duration_seconds)}
                icon={<Clock size={12} />}
              />
              <Metric
                label="Severe Miles"
                value={`${route.metrics.severe_miles} mi`}
                danger={route.metrics.severe_miles > 0}
              />
              <Metric
                label="High Miles"
                value={`${route.metrics.high_miles} mi`}
                danger={route.metrics.high_miles > 0}
              />
              <Metric
                label="Avg Risk"
                value={`${route.metrics.average_risk_score}/5`}
              />
            </div>

            {route.metrics.no_travel_miles > 0 && (
              <p className="no-travel-warning">
                <AlertOctagon size={14} /> {route.metrics.no_travel_miles} mi of
                No Travel conditions on this route.
              </p>
            )}

            <span
              className="pill"
              style={{ background: badge.bg, color: badge.text }}
            >
              {badge.label} avg
            </span>

            <p className="recommendation-reason">{route.recommendation_reason}</p>
          </button>
        )
      })}
    </div>
  )
}

function Metric({ label, value, danger, icon }) {
  return (
    <div className={'metric' + (danger ? ' metric-danger' : '')}>
      <span className="metric-label">{icon} {label}</span>
      <span className="metric-value">{value}</span>
    </div>
  )
}
