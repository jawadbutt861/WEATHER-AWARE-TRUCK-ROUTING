import { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import { HeatLayer as LeafletHeat } from 'leaflet.heat'
import { MapContainer, TileLayer, Polyline, Tooltip, useMap } from 'react-leaflet'
import CheckpointMarker from './CheckpointMarker'
import { HEAT_GRADIENT } from '../riskColors'

function FitToRoutes({ routes }) {
  const map = useMap()
  useEffect(() => {
    if (!routes?.length) return
    const all = routes.flatMap((r) => r.geometry)
    map.fitBounds(L.latLngBounds(all), { padding: [40, 40] })
  }, [map, routes])
  return null
}

// Leaflet needs a nudge whenever its container changes size, otherwise
// tiles come out grey or clipped.
function KeepSized() {
  const map = useMap()
  useEffect(() => {
    const fix = () => map.invalidateSize()
    window.addEventListener('resize', fix)
    const t = setTimeout(fix, 200)
    return () => {
      window.removeEventListener('resize', fix)
      clearTimeout(t)
    }
  }, [map])
  return null
}

function CorridorHeat({ points }) {
  const map = useMap()
  const layerRef = useRef(null)

  useEffect(() => {
    layerRef.current = new LeafletHeat(points, {
      radius: 28,
      blur: 18,
      maxZoom: 10,
      minOpacity: 0.35,
      gradient: HEAT_GRADIENT,
    }).addTo(map)
    return () => map.removeLayer(layerRef.current)
  }, [map, points])

  return null
}

export default function RouteMap({ routes, selectedRouteId, onSelectRoute, heatmapPoints }) {
  const active = routes?.find((r) => r.route_id === selectedRouteId) || routes?.[0]
  const rest = routes?.filter((r) => r !== active) || []

  // Rebuilt only when the slider's hour changes - that's what keeps
  // scrubbing smooth.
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

      {rest.map((route) => (
        <Polyline
          key={route.route_id}
          positions={route.geometry}
          pathOptions={{ color: '#64748B', weight: 3, opacity: 0.45 }}
          eventHandlers={{ click: () => onSelectRoute(route.route_id) }}
        >
          <Tooltip sticky>{route.name} - click to switch</Tooltip>
        </Polyline>
      ))}

      {active && (
        <Polyline
          positions={active.geometry}
          pathOptions={{ color: '#2563EB', weight: 6, opacity: 1 }}
        />
      )}

      <CorridorHeat points={heatPoints} />

      {active?.checkpoints?.map((cp, i) => (
        <CheckpointMarker key={`${active.route_id}-${i}`} checkpoint={cp} />
      ))}

      <FitToRoutes routes={routes} />
      <KeepSized />
    </MapContainer>
  )
}
