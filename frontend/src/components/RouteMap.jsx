import { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import { HeatLayer as LeafletHeat } from 'leaflet.heat'
import { MapContainer, TileLayer, Polyline, Tooltip, Marker, useMap } from 'react-leaflet'
import CheckpointMarker from './CheckpointMarker'
import { HEAT_GRADIENT, ROUTE_COLORS, ROUTE_LABELS } from '../riskColors'

function FitToRoutes({ routes }) {
  const map = useMap()
  useEffect(() => {
    if (!routes?.length) return
    const all = routes.flatMap((r) => r.geometry)
    map.fitBounds(L.latLngBounds(all), { padding: [40, 40] })
  }, [map, routes])
  return null
}

function FitToRoute({ route }) {
  const map = useMap()
  useEffect(() => {
    if (!route) return
    map.fitBounds(L.latLngBounds(route.geometry), { padding: [60, 60] })
  }, [map, route])
  return null
}

function KeepSized() {
  const map = useMap()
  useEffect(() => {
    const fix = () => map.invalidateSize()
    window.addEventListener('resize', fix)
    const t = setTimeout(fix, 200)
    return () => { window.removeEventListener('resize', fix); clearTimeout(t) }
  }, [map])
  return null
}

function CorridorHeat({ points, visible }) {
  const map = useMap()
  const layerRef = useRef(null)

  useEffect(() => {
    layerRef.current = new LeafletHeat(points, {
      radius: 28, blur: 18, maxZoom: 10, minOpacity: 0.35, gradient: HEAT_GRADIENT,
    }).addTo(map)
    return () => { if (layerRef.current) map.removeLayer(layerRef.current) }
  }, [map, points])

  useEffect(() => {
    if (!layerRef.current) return
    if (visible) { try { map.addLayer(layerRef.current) } catch {} }
    else { try { map.removeLayer(layerRef.current) } catch {} }
  }, [map, visible])

  return null
}

function RouteLabelMarker({ route }) {
  const mid = route.geometry[Math.floor(route.geometry.length / 2)]
  const color = ROUTE_COLORS[route.route_id] || '#64748B'
  const tag = ROUTE_LABELS[route.route_id] || ''
  const icon = L.divIcon({
    className: '',
    html: `<div style="background:${color};color:#fff;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;font-family:Inter,sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.3);">${route.name}${tag ? ': ' + tag : ''}</div>`,
    iconAnchor: [44, 10],
  })
  return <Marker position={mid} icon={icon} interactive={false} />
}

export default function RouteMap({
  routes, selectedRouteId, onSelectRoute,
  heatmapPoints, showHeatmap, showCheckpoints, fitToSelected,
}) {
  const active = routes?.find((r) => r.route_id === selectedRouteId) || routes?.[0]
  const rest = routes?.filter((r) => r !== active) || []

  const heatPoints = useMemo(
    () => heatmapPoints.map(([lat, lng, intensity]) => [lat, lng, intensity]),
    [heatmapPoints],
  )

  return (
    <MapContainer
      center={active ? active.geometry[0] : [30.3753, 69.3451]}
      zoom={active ? 7 : 5}
      className="route-map"
    >
      <TileLayer
        attribution="&copy; OpenStreetMap contributors"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {rest.map((route) => {
        const color = ROUTE_COLORS[route.route_id] || '#64748B'
        return (
          <Polyline
            key={route.route_id}
            positions={route.geometry}
            pathOptions={{ color, weight: 3, opacity: 0.5 }}
            eventHandlers={{ click: () => onSelectRoute(route.route_id) }}
          >
            <Tooltip sticky>{route.name} — click to switch</Tooltip>
          </Polyline>
        )
      })}

      {active && (
        <Polyline
          positions={active.geometry}
          pathOptions={{ color: ROUTE_COLORS[active.route_id] || '#2563EB', weight: 6, opacity: 1 }}
        />
      )}

      {routes?.map((r) => <RouteLabelMarker key={r.route_id} route={r} />)}

      <CorridorHeat points={heatPoints} visible={showHeatmap !== false} />

      {showCheckpoints !== false && active?.checkpoints?.map((cp, i) => (
        <CheckpointMarker key={`${active.route_id}-${i}`} checkpoint={cp} />
      ))}

      {fitToSelected && active ? <FitToRoute route={active} /> : <FitToRoutes routes={routes} />}
      <KeepSized />
    </MapContainer>
  )
}
