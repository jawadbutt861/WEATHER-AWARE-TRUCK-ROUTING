import math

import requests
from django.conf import settings

OSRM_URL = "https://router.project-osrm.org/route/v1/driving"
METERS_PER_MILE = 1609.344


class RoutingError(Exception):
    pass


def _miles(meters):
    return round(meters / METERS_PER_MILE, 2)


def _call_osrm(path, want_alternatives):
    params = {"overview": "full", "geometries": "geojson"}
    if want_alternatives:
        params["alternatives"] = "true"

    try:
        r = requests.get(f"{OSRM_URL}/{path}", params=params, timeout=settings.EXTERNAL_API_TIMEOUT)
        r.raise_for_status()
    except requests.RequestException as exc:
        raise RoutingError(f"Routing service unreachable: {exc}")

    body = r.json()
    if body.get("code") != "Ok":
        raise RoutingError(f"Routing failed: {body.get('message', 'unknown error')}")

    routes = []
    for entry in body.get("routes", []):
        # OSRM hands back [lng, lat]; flip every point on the way in.
        geometry = [[p[1], p[0]] for p in entry["geometry"]["coordinates"]]
        routes.append({
            "route_id": "",
            "name": "",
            "distance_miles": _miles(entry["distance"]),
            "duration_seconds": entry["duration"],
            "geometry": geometry,
        })
    return routes


def _via_point(geometry, offset_deg):
    """
    Drop a waypoint off to the side of the route's midpoint, so OSRM has
    to leave the main corridor to reach it.
    """
    mid = geometry[len(geometry) // 2]
    nxt = geometry[min(len(geometry) // 2 + 1, len(geometry) - 1)]
    dlat, dlng = nxt[0] - mid[0], nxt[1] - mid[1]
    norm = math.hypot(dlat, dlng) or 1.0
    return (mid[0] - dlng / norm * offset_deg, mid[1] + dlat / norm * offset_deg)


def _too_similar(a, b, threshold=0.85):
    """
    Two routes are 'the same road' when most of their points land in the
    same ~0.7 mile grid cells. Used to throw away detours that collapsed
    back onto a route we already have.
    """
    def cell(p):
        return (round(p[0], 2), round(p[1], 2))

    b_cells = {cell(p) for p in b["geometry"]}
    shared = sum(1 for p in a["geometry"] if cell(p) in b_cells)
    return shared / len(a["geometry"]) > threshold


def fetch_alternative_routes(origin, dest, max_routes=3):
    """
    The public OSRM instance rarely offers a third alternative, so we
    manufacture one: route through a waypoint pushed sideways off the
    corridor and keep it only if it's genuinely a different road.
    """
    direct = f"{origin['lng']},{origin['lat']};{dest['lng']},{dest['lat']}"
    routes = _call_osrm(direct, want_alternatives=True)

    for offset in (0.9, -0.9, 1.6, -1.6):
        if len(routes) >= max_routes:
            break
        via = _via_point(routes[0]["geometry"], offset)
        detour = f"{origin['lng']},{origin['lat']};{via[1]},{via[0]};{dest['lng']},{dest['lat']}"
        for candidate in _call_osrm(detour, want_alternatives=False):
            if len(routes) >= max_routes:
                break
            if not any(_too_similar(candidate, kept) for kept in routes):
                routes.append(candidate)

    if not routes:
        raise RoutingError("No route found between origin and destination.")

    for i, route in enumerate(routes[:max_routes]):
        route["route_id"] = chr(ord("A") + i)
        route["name"] = f"Route {chr(ord('A') + i)}"

    return routes[:max_routes]


def haversine_miles(lat1, lng1, lat2, lng2):
    R = 3958.8
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))
