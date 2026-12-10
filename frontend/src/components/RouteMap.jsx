/**
 * RouteMap - the main map.
 *
 * - All 3 route polylines render at once: the selected one is bold and
 *   blue, alternatives are muted grey (and clickable to switch).
 * - The corridor weather heatmap (leaflet.heat) shows
 *   heatmap_by_hour[forecastHour], memoized so scrubbing stays 60fps.
 * - CheckpointMarkers appear on the active route.
 * - The map auto-fits to all routes and calls invalidateSize() when the
 *   window/drawer changes so tiles never render gray.
 */
import { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import { HeatLayer as LeafletHeatLayer } from 'leaflet.heat'
import { MapContainer, TileLayer, Polyline, Tooltip, useMap } from 'react-leaflet'
import CheckpointMarker from './CheckpointMarker'
import { HEAT_GRADIENT } from '../riskColors'

/** Fit the map to every route whenever new routes arrive. */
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

/** Re-measure when the window resizes (fixes gray/clipped tiles). */
function ResizeHandler() {
  const map = useMap()
  useEffect(() => {
    const onResize = () => map.invalidateSize()
    window.addEventListener('resize', onResize)
    // Also re-check once Leaflet has painted.
    const t = setTimeout(onResize, 200)
    return () => {
      window.removeEventListener('resize', onResize)
      clearTimeout(t)
    }
  }, [map])
  return null
}

/** Thin wrapper around HeatLayer that reacts to new points. */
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

  // useMemo: rebuild the heat point array ONLY when the hour changes.
  const heatPoints = useMemo(() => {
    if (!heatmapPoints || heatmapPoints.length === 0) return []
    // heatmapPoints = [lat, lng, intensity, riskLevel]; leaflet.heat
    // wants [lat, lng, intensity].
    return heatmapPoints.map(([lat, lng, intensity]) => [lat, lng, intensity])
  }, [heatmapPoints])

  // Default view (Pakistan) shown before any trip is analyzed.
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

      {/* Muted alternative routes first, so the active route paints on top. */}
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

      {/* The active route: bold and blue. */}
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

      {/* Checkpoints only on the active route. */}
      {activeRoute?.checkpoints?.map((cp, i) => (
        <CheckpointMarker key={`${activeRoute.route_id}-${i}`} checkpoint={cp} />
      ))}

      <FitBounds routes={routes} />
      <ResizeHandler />
    </MapContainer>
  )
}
