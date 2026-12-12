export const RISK_COLORS = {
  1: '#16A34A',
  2: '#EAB308',
  3: '#EA580C',
  4: '#DC2626',
  5: '#450A0A',
}

export const RISK_BADGES = {
  1: { label: 'Low',       text: '#15803D', bg: '#DCFCE7' },
  2: { label: 'Moderate',  text: '#A16207', bg: '#FEF9C3' },
  3: { label: 'High',      text: '#C2410C', bg: '#FFEDD5' },
  4: { label: 'Severe',    text: '#B91C1C', bg: '#FEE2E2' },
  5: { label: 'No Travel', text: '#FFFFFF', bg: '#7F1D1D' },
}

export const HEAT_GRADIENT = {
  0.2: 'rgba(34,197,94,0.35)',
  0.4: '#EAB308',
  0.6: '#F97316',
  0.8: '#DC2626',
  1.0: '#7F1D1D',
}

export const WEATHER_GRADIENTS = {
  risk: HEAT_GRADIENT,
  wind: {
    0.15: 'rgba(34,197,94,0.35)',
    0.45: '#EAB308',
    0.65: '#EA580C',
    0.85: '#DC2626',
    1.0: '#450A0A',
  },
  rain: {
    0.1: 'rgba(191,219,254,0.4)',
    0.35: '#60A5FA',
    0.6: '#2563EB',
    0.85: '#1D4ED8',
    1.0: '#1E3A8A',
  },
  snow: {
    0.1: 'rgba(224,242,254,0.4)',
    0.35: '#7DD3FC',
    0.6: '#38BDF8',
    0.85: '#0284C7',
    1.0: '#075985',
  },
}

export const ROUTE_COLORS = {
  A: '#2563EB',
  B: '#7C3AED',
  C: '#0891B2',
}

export const ROUTE_LABELS = {
  A: 'Fastest',
  B: 'Alternative',
  C: 'Alt 2',
}

export function riskInfo(level) {
  return RISK_BADGES[level] || RISK_BADGES[1]
}

export function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

export function formatETA(departureISO, durationSeconds) {
  const arrival = new Date(new Date(departureISO).getTime() + durationSeconds * 1000)
  return arrival.toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })
}

export function kmToMiles(km) { return +(km * 0.621371).toFixed(1) }
export function milesToKm(mi) { return +(mi * 1.60934).toFixed(1) }
export function lbsToKg(lbs)  { return +(lbs * 0.453592).toFixed(0) }
export function kgToLbs(kg)   { return +(kg  * 2.20462).toFixed(0)  }
