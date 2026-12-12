import { CheckCircle2, Clock } from 'lucide-react'
import { formatDuration, formatETA, milesToKm } from '../riskColors'

export default function DepartureComparison({ comparisons, units }) {
  if (!comparisons?.length) return null
  const isMetric = units === 'metric'
  const distance = (miles) => `${isMetric ? milesToKm(miles) : miles} ${isMetric ? 'km' : 'mi'}`

  return (
    <section className="departure-comparison card" aria-labelledby="departure-comparison-title">
      <details open>
        <summary className="comparison-header">
          <div>
            <h3 id="departure-comparison-title"><Clock size={16} /> Departure-time comparison</h3>
            <p>See how changing departure time affects the safest route.</p>
          </div>
          <span className="comparison-badge">3 options</span>
        </summary>
        <div className="comparison-options">
        {comparisons.map((comparison, index) => {
          const recommended = comparison.routes.find((route) => route.is_recommended)
          if (!recommended) return null
          const metrics = recommended.metrics
          const departureDate = new Date(comparison.departure_time)

          return (
            <article className="comparison-option-card" key={comparison.departure_time}>
              <div className="comparison-option-head">
                <span className="comparison-offset">
                  {index === 0 ? 'Selected time' : `+${index * 3} hours`}
                </span>
                <time dateTime={departureDate.toISOString()}>
                  {departureDate.toLocaleString(undefined, {
                    weekday: 'short', month: 'short', day: 'numeric',
                    hour: 'numeric', minute: '2-digit',
                  })}
                </time>
              </div>
              <p className="comparison-route">
                <CheckCircle2 size={15} />
                <strong>{recommended.name}</strong>
                <span>Safest</span>
              </p>
              <dl className="comparison-metrics">
                <div><dt>No Travel</dt><dd>{distance(metrics.no_travel_miles)}</dd></div>
                <div><dt>Severe</dt><dd>{distance(metrics.severe_miles)}</dd></div>
                <div><dt>High risk</dt><dd>{distance(metrics.high_miles)}</dd></div>
                <div><dt>Avg risk</dt><dd>{metrics.average_risk_score}/5</dd></div>
                <div><dt>Drive</dt><dd>{formatDuration(recommended.duration_seconds)}</dd></div>
                <div className="comparison-arrival">
                  <dt>Arrive</dt>
                  <dd>{formatETA(comparison.departure_time, recommended.duration_seconds)}</dd>
                </div>
              </dl>
            </article>
          )
        })}
        </div>
      </details>
    </section>
  )
}
