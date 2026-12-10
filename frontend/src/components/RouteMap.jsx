
import { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import { HeatLayer as LeafletHeatLayer } from 'leaflet.heat'
import { MapContainer, TileLayer, Polyline, Tooltip, useMap } from 'react-leaflet'
import CheckpointMarker from './CheckpointMarker'
import { HEAT_GRADIENT } from '../riskColors'

function FitBounds({ routes }) {
  const map = useMap()
  useEffect(() => {
    if (!routes || routes.length === 0) return
    const allPoints = routes.flatMap((r) =>
      r.geometry.map(([lat, lng]) => [lat, lng]),
    )
    map.fitBounds(L.latLngBounds(allPoints), { padding: [40, 40] })
  }, [map, routes])
  return null
}

function ResizeHandler() {
  const map = useMap()
  useEffect(() => {
    const onResize = () => map.invalidateSize()
    window.addEventListener('resize', onResize)

    const t = setTimeout(onResize, 200)
    return () => {
      window.removeEventListener('resize', onResize)
      clearTimeout(t)
    }
  }, [map])
  return null
}

function HeatLayer({ points }) {
  const map = useMap()
  const layerRef = useRef(null)

  useEffect(() => {
    layerRef.current = new LeafletHeatLayer(points, {
      radius: 28,
      blur: 18,
      maxZoom: 10,
      minOpacity: 0.35,
      gradient: HEAT_GRADIENT,
    }).addTo(map)
    return () => {
      if (layerRef.current) map.removeLayer(layerRef.current)
      layerRef.current = null
    }
  }, [map, points])

  return null
}

export default function RouteMap({
  routes,
  selectedRouteId,
  onSelectRoute,
  heatmapPoints,
}) {
  const activeRoute =
    routes?.find((r) => r.route_id === selectedRouteId) || routes?.[0]

  const heatPoints = useMemo(() => {
    if (!heatmapPoints || heatmapPoints.length === 0) return []

    return heatmapPoints.map(([lat, lng, intensity]) => [lat, lng, intensity])
  }, [heatmapPoints])

  const center = activeRoute
    ? [activeRoute.geometry[0][0], activeRoute.geometry[0][1]]
    : [30.3753, 69.3451] // roughly the middle of Pakistan

  return (
    <MapContainer
      center={center}
      zoom={activeRoute ? 7 : 5}
      className="route-map"
      zoomControl={true}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {}
      {routes
        ?.filter((r) => r.route_id !== (activeRoute?.route_id ?? ''))
        .map((route) => (
          <Polyline
            key={route.route_id}
            positions={route.geometry}
            pathOptions={{
              color: '#64748B',
              weight: 3,
              opacity: 0.45,
            }}
            eventHandlers={{ click: () => onSelectRoute(route.route_id) }}
          >
            <Tooltip sticky>{route.name} (click to switch)</Tooltip>
          </Polyline>
        ))}

      {}
      {activeRoute && (
        <Polyline
          positions={activeRoute.geometry}
          pathOptions={{
            color: '#2563EB',
            weight: 6,
            opacity: 1,
          }}
          eventHandlers={{
            click: () => onSelectRoute(activeRoute.route_id),
          }}
        />
      )}

      <HeatLayer points={heatPoints} />

      {}
      {activeRoute?.checkpoints?.map((cp, i) => (
        <CheckpointMarker key={`${activeRoute.route_id}-${i}`} checkpoint={cp} />
      ))}

      <FitBounds routes={routes} />
      <ResizeHandler />
    </MapContainer>
  )
}
