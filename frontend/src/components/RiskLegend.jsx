/**
 * RiskLegend - floating legend on the map, collapsible on small screens.
 */
import { useState } from 'react'
import { ListCollapse } from 'lucide-react'
import { RISK_COLORS, riskInfo } from '../riskColors'

export default function RiskLegend() {
  const [open, setOpen] = useState(true)

  return (
    <div className={`risk-legend card ${open ? '' : 'collapsed'}`}>
      <button
        type="button"
        className="btn-icon legend-toggle"
        onClick={() => setOpen((o) => !o)}
        aria-label="Toggle legend"
      >
        <ListCollapse size={16} />
      </button>
      {open && (
        <ul>
          {[1, 2, 3, 4, 5].map((level) => {
            const badge = riskInfo(level)
            return (
              <li key={level}>
                <span
                  className="legend-dot"
                  style={{ background: RISK_COLORS[level] }}
                />
                {badge.label}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
