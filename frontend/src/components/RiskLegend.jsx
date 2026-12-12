import { useState } from 'react'
import { Layers, ListCollapse } from 'lucide-react'
import { RISK_COLORS, riskInfo } from '../riskColors'

export default function RiskLegend({ showHeatmap, onToggleHeatmap }) {
  const [open, setOpen] = useState(true)

  return (
    <div className={`risk-legend card ${open ? '' : 'collapsed'}`}>
      <div className="legend-header">
        <button type="button" className="btn-icon legend-toggle" onClick={() => setOpen((o) => !o)} aria-label="Toggle legend">
          <ListCollapse size={15} />
        </button>
        <button
          type="button"
          className={`btn-icon legend-toggle ${showHeatmap ? 'active' : ''}`}
          onClick={onToggleHeatmap}
          title={showHeatmap ? 'Hide weather overlay' : 'Show weather overlay'}
        >
          <Layers size={15} />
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
