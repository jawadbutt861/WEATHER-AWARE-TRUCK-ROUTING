import { useState } from 'react'
import { Layers, ListCollapse, MapPin, Route } from 'lucide-react'
import { RISK_COLORS, riskInfo } from '../riskColors'

export default function RiskLegend({ showHeatmap, onToggleHeatmap, showCheckpoints, onToggleCheckpoints }) {
  const [open, setOpen] = useState(true)

  return (
    <div className={`risk-legend card ${open ? '' : 'collapsed'}`}>
      <div className="legend-header">
        <button type="button" className="btn-icon legend-toggle" onClick={() => setOpen((o) => !o)} title="Toggle legend">
          <ListCollapse size={14} />
        </button>
        <button
          type="button"
          className={`btn-icon legend-toggle ${showHeatmap ? 'active' : ''}`}
          onClick={onToggleHeatmap}
          title={showHeatmap ? 'Hide weather heatmap' : 'Show weather heatmap'}
        >
          <Layers size={14} />
        </button>
        <button
          type="button"
          className={`btn-icon legend-toggle ${showCheckpoints ? 'active' : ''}`}
          onClick={onToggleCheckpoints}
          title={showCheckpoints ? 'Hide checkpoints' : 'Show checkpoints'}
        >
          <MapPin size={14} />
        </button>
      </div>
      {open && (
        <ul>
          {[1, 2, 3, 4, 5].map((level) => {
            const badge = riskInfo(level)
            return (
              <li key={level}>
                <span className="legend-dot" style={{ background: RISK_COLORS[level] }} />
                {badge.label}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
