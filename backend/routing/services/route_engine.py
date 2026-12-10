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
    """
    # OSRM wants coordinates as lng,lat pairs.
    path = f"{origin['lng']},{origin['lat']};{dest['lng']},{dest['lat']}"
    params = {
        "alternatives": "true",
        "overview": "full",
        "geometries": "geojson",
    }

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
    for index, route in enumerate(data.get("routes", [])[:max_routes]):
        # GeoJSON geometry is a list of [lng, lat]; we flip to [lat, lng].
        geometry = [[point[1], point[0]] for point in route["geometry"]["coordinates"]]
        letter = chr(ord("A") + index)  # A, B, C ...
        routes.append(
            {
                "route_id": letter,
                "name": f"Route {letter}",
                "distance_miles": _meters_to_miles(route["distance"]),
                "duration_seconds": route["duration"],
                "geometry": geometry,
            }
        )

    if not routes:
        raise RoutingError("No route found between origin and destination.")

    return routes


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
