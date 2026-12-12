import { useState } from 'react'
import { CloudRain, Layers, ListCollapse, MapPin, Shield, Snowflake, Wind } from 'lucide-react'
import { RISK_COLORS, riskInfo } from '../riskColors'

const LAYERS = [
  { id: 'risk', label: 'Risk', icon: Shield },
  { id: 'wind', label: 'Wind', icon: Wind },
  { id: 'rain', label: 'Rain', icon: CloudRain },
  { id: 'snow', label: 'Snow', icon: Snowflake },
]

const WEATHER_LABELS = {
  wind: ['< 25 mph', '25–34 mph', '35–44 mph', '45–54 mph', '55+ mph'],
  rain: ['< 0.10 in/hr', '0.10–0.24 in/hr', '0.25–0.49 in/hr', '0.50–1.00 in/hr', '> 1.00 in/hr'],
  snow: ['< 0.5 in/hr', '0.5–0.9 in/hr', '1.0–1.9 in/hr', '2.0–3.0 in/hr', '> 3.0 in/hr'],
}

const LAYER_COLORS = {
  risk: [1, 2, 3, 4, 5].map((level) => RISK_COLORS[level]),
  wind: ['#16A34A', '#EAB308', '#EA580C', '#DC2626', '#450A0A'],
  rain: ['#DBEAFE', '#60A5FA', '#2563EB', '#1D4ED8', '#1E3A8A'],
  snow: ['#E0F2FE', '#7DD3FC', '#38BDF8', '#0284C7', '#075985'],
}

export default function RiskLegend({ weatherLayer, onToggleLayer, showCheckpoints, onToggleCheckpoints }) {
  const [open, setOpen] = useState(true)

  return (
    <div className={`risk-legend card ${open ? '' : 'collapsed'}`}>
      <div className="legend-header">
        <button
          type="button" className="btn-icon legend-toggle"
          onClick={() => setOpen((o) => !o)} title={open ? 'Collapse map layers' : 'Expand map layers'}
          aria-label={open ? 'Collapse map layers' : 'Expand map layers'} aria-expanded={open}
        >
          <ListCollapse size={14} />
        </button>
        <button
          type="button"
          className={`btn-icon legend-toggle ${showCheckpoints ? 'active' : ''}`}
          onClick={onToggleCheckpoints}
          title={showCheckpoints ? 'Hide checkpoints' : 'Show checkpoints'}
          aria-label={showCheckpoints ? 'Hide checkpoints' : 'Show checkpoints'}
          aria-pressed={showCheckpoints}
        >
          <MapPin size={14} />
        </button>
      </div>
      {open && (
        <>
          <div className="map-layer-heading"><Layers size={13} /> Weather layer</div>
          <div className="map-layer-options" role="group" aria-label="Select weather map layer">
            {LAYERS.map(({ id, label, icon: Icon }) => (
              <button
                key={id} type="button"
                className={`map-layer-option ${weatherLayer === id ? 'selected' : ''}`}
                onClick={() => onToggleLayer(id)}
                aria-pressed={weatherLayer === id}
                title={`${weatherLayer === id ? 'Hide' : 'Show'} ${label.toLowerCase()} layer`}
              >
                <Icon size={13} /><span>{label}</span>
              </button>
            ))}
          </div>
          {weatherLayer ? (
            <ul className="map-layer-legend">
              {[1, 2, 3, 4, 5].map((level) => (
                <li key={level}>
                  <span className="legend-dot" style={{ background: LAYER_COLORS[weatherLayer][level - 1] }} />
                  {weatherLayer === 'risk'
                    ? riskInfo(level).label
                    : WEATHER_LABELS[weatherLayer][level - 1]}
                </li>
              ))}
            </ul>
          ) : <p className="map-layer-hint">Choose a layer to show weather on the map.</p>}
        </>
      )}
    </div>
  )
}
