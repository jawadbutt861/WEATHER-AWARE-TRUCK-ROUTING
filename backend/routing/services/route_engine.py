"""
Route engine (Blueprint Step 4).

Fetches alternative driving routes between two coordinates.
We use the free public OSRM demo server (no API key needed).
Docs: https://project-osrm.org/docs/api.ai (driving route alternatives)

Each route is normalized into the same dictionary shape so the rest of
our pipeline never needs to know where the data came from:

{
    "route_id": "A",
    "name": "Route A",
    "distance_miles": 780.2,
    "duration_seconds": 41200,
    "geometry": [[lat, lng], [lat, lng], ...],
}
"""
import math

import requests
from django.conf import settings

OSRM_URL = "https://router.project-osrm.org/route/v1/driving"
METERS_PER_MILE = 1609.344


class RoutingError(Exception):
    """Raised when no route can be found between the two points."""


def _meters_to_miles(meters: float) -> float:
    return round(meters / METERS_PER_MILE, 2)


def fetch_alternative_routes(origin: dict, dest: dict, max_routes: int = 3) -> list:
    """
    Request up to `max_routes` alternative routes from OSRM and normalize them.
    origin/dest are dicts with 'lat' and 'lng' keys.

    OSRM's public server often returns only 2 alternatives, so when we get
    fewer than `max_routes` we synthesize extra detour routes by requesting
    origin -> via point -> destination. The via point is offset sideways
    from the main route's midpoint, forcing OSRM down a different road.
    """
    routes = _request_routes(f"{origin['lng']},{origin['lat']};{dest['lng']},{dest['lat']}")

    # Keep asking for detours until we have `max_routes` distinct options
    # or run out of offsets to try.
    offsets_deg = [0.9, -0.9, 1.6, -1.6]  # sideways offsets from midpoint
    for offset in offsets_deg:
        if len(routes) >= max_routes:
            break
        via = _via_point(routes[0]["geometry"], offset)
        if via is None:
            continue
        extra = _request_routes(
            f"{origin['lng']},{origin['lat']};{via[1]},{via[0]};{dest['lng']},{dest['lat']}",
            alternatives=False,
        )
        # Keep only routes that are genuinely different from what we have.
        for candidate in extra:
            if len(routes) >= max_routes:
                break
            if not any(_routes_overlap(candidate, existing) for existing in routes):
                routes.append(candidate)

    if not routes:
        raise RoutingError("No route found between origin and destination.")

    # Re-letter A, B, C ... so the UI always shows a clean sequence.
    for index, route in enumerate(routes[:max_routes]):
        letter = chr(ord("A") + index)
        route["route_id"] = letter
        route["name"] = f"Route {letter}"

    return routes[:max_routes]


def _request_routes(path: str, alternatives: bool = True) -> list:
    """One OSRM call. Returns normalized route dicts (unlettered)."""
    params = {
        "overview": "full",
        "geometries": "geojson",
    }
    if alternatives:
        params["alternatives"] = "true"

    try:
        response = requests.get(
            f"{OSRM_URL}/{path}", params=params, timeout=settings.EXTERNAL_API_TIMEOUT
        )
        response.raise_for_status()
    except requests.RequestException as exc:
        raise RoutingError(f"Routing service is unreachable: {exc}") from exc

    data = response.json()
    if data.get("code") != "Ok":
        message = data.get("message", "unknown routing error")
        raise RoutingError(f"Routing failed: {message}")

    routes = []
    for route in data.get("routes", []):
        # GeoJSON geometry is a list of [lng, lat]; we flip to [lat, lng].
        geometry = [[point[1], point[0]] for point in route["geometry"]["coordinates"]]
        routes.append(
            {
                "route_id": "?",  # assigned later
                "name": "?",
                "distance_miles": _meters_to_miles(route["distance"]),
                "duration_seconds": route["duration"],
                "geometry": geometry,
            }
        )
    return routes


def _via_point(geometry: list, offset_deg: float):
    """
    A point offset sideways from the route's midpoint. With no via
    alternatives nearby OSRM ignores the detour and just returns the
    main road, so we try a few different offsets.
    """
    if len(geometry) < 2:
        return None
    (mlat, mlng) = geometry[len(geometry) // 2]
    # Perpendicular direction to the midpoint -> next point segment.
    (nlat, nlng) = geometry[min(len(geometry) // 2 + 1, len(geometry) - 1)]
    dlat, dlng = nlat - mlat, nlng - mlng
    norm = math.hypot(dlat, dlng) or 1.0
    # Rotate the direction 90 degrees to point "sideways".
    return (mlat - dlng / norm * offset_deg, mlng + dlat / norm * offset_deg)


def _routes_overlap(a: dict, b: dict, threshold: float = 0.85) -> bool:
    """
    True when two routes share more than `threshold` of their points
    (within ~1 mile). Used to reject 'detours' that collapsed back onto
    a route we already have.
    """
    # Compare on a coarse grid so the point-in-common test is fast.
    def key(point):
        return (round(point[0], 2), round(point[1], 2))  # ~0.7 mi cells

    b_keys = {key(p) for p in b["geometry"]}
    shared = sum(1 for p in a["geometry"] if key(p) in b_keys)
    return shared / len(a["geometry"]) > threshold


def haversine_miles(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """
    Distance in miles between two (lat, lng) points, using the Haversine
    formula. This is how we walk along the route geometry in the sampler.
    """
    radius_earth_miles = 3958.8
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return 2 * radius_earth_miles * math.asin(math.sqrt(a))
