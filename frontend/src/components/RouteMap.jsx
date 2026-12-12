import { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import { HeatLayer as LeafletHeat } from 'leaflet.heat'
import { MapContainer, TileLayer, Polyline, Tooltip, useMap } from 'react-leaflet'
import CheckpointMarker from './CheckpointMarker'
import { WEATHER_GRADIENTS, ROUTE_COLORS } from '../riskColors'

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

function CorridorHeat({ points, visible, gradient }) {
  const map = useMap()
  const layerRef = useRef(null)

  useEffect(() => {
    layerRef.current = new LeafletHeat(points, {
      radius: 28, blur: 18, maxZoom: 10, minOpacity: 0.35, gradient,
    }).addTo(map)
    return () => { if (layerRef.current) map.removeLayer(layerRef.current) }
  }, [map, points, gradient])

  useEffect(() => {
    if (!layerRef.current) return
    if (visible && !map.hasLayer(layerRef.current)) map.addLayer(layerRef.current)
    if (!visible && map.hasLayer(layerRef.current)) map.removeLayer(layerRef.current)
  }, [map, visible])

  return null
}

export default function RouteMap({
  routes, selectedRouteId, onSelectRoute,
  heatmapPoints, weatherLayer, showCheckpoints, fitToSelected,
}) {
  const active = routes?.find((r) => r.route_id === selectedRouteId) || routes?.[0]
  const rest = routes?.filter((r) => r !== active) || []

  const heatPoints = useMemo(() => heatmapPoints.map((point) => {
    const [lat, lng, riskIntensity, , wind = 0, rain = 0, snow = 0] = point
    const metric = weatherLayer === 'wind'
      ? wind / 55
      : weatherLayer === 'rain'
        ? rain / 1
        : weatherLayer === 'snow'
          ? snow / 3
          : riskIntensity
    return [lat, lng, Math.max(0, Math.min(1, metric))]
  }), [heatmapPoints, weatherLayer])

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

      {weatherLayer && (
        <CorridorHeat
          points={heatPoints}
          visible
          gradient={WEATHER_GRADIENTS[weatherLayer]}
        />
      )}

      {showCheckpoints !== false && active?.checkpoints?.map((cp, i) => (
        <CheckpointMarker key={`${active.route_id}-${i}`} checkpoint={cp} />
      ))}

      {fitToSelected && active ? <FitToRoute route={active} /> : <FitToRoutes routes={routes} />}
      <KeepSized />
    </MapContainer>
  )
}
