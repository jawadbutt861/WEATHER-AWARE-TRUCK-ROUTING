/**
 * CheckpointMarker - one color-coded circle on the map per checkpoint.
 *
 * Green = Low, Yellow = Moderate, Orange = High, Red = Severe,
 * Dark Crimson/Black = No Travel.
 *
 * The popup shows every number a dispatcher needs: mile, ETA, wind,
 * rain, snow, and the final risk level (flagged if the load weight
 * escalated it).
 */
import { CircleMarker, Tooltip, Popup } from 'react-leaflet'
import { RISK_COLORS, riskInfo } from '../riskColors'

export default function CheckpointMarker({ checkpoint }) {
  const color = RISK_COLORS[checkpoint.risk_level] || RISK_COLORS[1]
  const badge = riskInfo(checkpoint.risk_level)
  // Human-readable ETA, e.g. "Jul 4, 1:15 PM"
  const eta = new Date(checkpoint.eta).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

  return (
    <CircleMarker
      center={[checkpoint.lat, checkpoint.lng]}
      radius={7}
      pathOptions={{
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
      }}
    >
      <Tooltip direction="top" offset={[0, -6]}>
        <span className="tooltip-eta">{eta}</span>
      </Tooltip>
      <Popup>
        <div className="checkpoint-popup">
          <strong>Mile {checkpoint.mile}</strong>
          <div>ETA: {eta} (local)</div>
          <div>Wind: {checkpoint.wind_mph} mph</div>
          <div>Rain: {checkpoint.rain_in_hr} in/hr</div>
          <div>Snow: {checkpoint.snow_in_hr} in/hr</div>
          <div
            className="popup-risk"
            style={{ background: badge.bg, color: badge.text }}
          >
            Risk: {badge.label}
          </div>
          {checkpoint.load_escalated && (
            <div className="popup-escalated">
              Risk escalated due to load weight.
            </div>
          )}
        </div>
      </Popup>
    </CircleMarker>
  )
}
