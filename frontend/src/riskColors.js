/**
 * One shared source of truth for risk-level colors, used by markers,
 * cards, legend and the heat layer so everything always matches.
 */
export const RISK_COLORS = {
  1: '#16A34A', // Low - green
  2: '#EAB308', // Moderate - yellow
  3: '#EA580C', // High - orange
  4: '#DC2626', // Severe - red
  5: '#450A0A', // No Travel - dark crimson
}

export const RISK_BADGES = {
  1: { label: 'Low', text: '#15803D', bg: '#DCFCE7' },
  2: { label: 'Moderate', text: '#A16207', bg: '#FEF9C3' },
  3: { label: 'High', text: '#C2410C', bg: '#FFEDD5' },
  4: { label: 'Severe', text: '#B91C1C', bg: '#FEE2E2' },
  5: { label: 'No Travel', text: '#FFFFFF', bg: '#7F1D1D' },
}

/** Gradient for the 0-48h weather heat layer (leaflet.heat). */
export const HEAT_GRADIENT = {
  0.2: 'rgba(34, 197, 94, 0.35)', // Low
  0.4: '#EAB308', // Moderate
  0.6: '#F97316', // High
  0.8: '#DC2626', // Severe
  1.0: '#7F1D1D', // No Travel
}

export function riskInfo(level) {
  return RISK_BADGES[level] || RISK_BADGES[1]
}

/** "PT14H30M" or 52200 -> "14h 30m" */
export function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}
