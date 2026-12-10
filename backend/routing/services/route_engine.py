import math
import requests
from django.conf import settings
OSRM_URL = 'https://router.project-osrm.org/route/v1/driving'
METERS_PER_MILE = 1609.344

class RoutingError(Exception):
    pass

def _meters_to_miles(meters: float) -> float:
    return round(meters / METERS_PER_MILE, 2)

def fetch_alternative_routes(origin: dict, dest: dict, max_routes: int=3) -> list:
    routes = _request_routes(f"{origin['lng']},{origin['lat']};{dest['lng']},{dest['lat']}")
    offsets_deg = [0.9, -0.9, 1.6, -1.6]
    for offset in offsets_deg:
        if len(routes) >= max_routes:
            break
        via = _via_point(routes[0]['geometry'], offset)
        if via is None:
            continue
        extra = _request_routes(f"{origin['lng']},{origin['lat']};{via[1]},{via[0]};{dest['lng']},{dest['lat']}", alternatives=False)
        for candidate in extra:
            if len(routes) >= max_routes:
                break
            if not any((_routes_overlap(candidate, existing) for existing in routes)):
                routes.append(candidate)
    if not routes:
        raise RoutingError('No route found between origin and destination.')
    for index, route in enumerate(routes[:max_routes]):
        letter = chr(ord('A') + index)
        route['route_id'] = letter
        route['name'] = f'Route {letter}'
    return routes[:max_routes]

def _request_routes(path: str, alternatives: bool=True) -> list:
    params = {'overview': 'full', 'geometries': 'geojson'}
    if alternatives:
        params['alternatives'] = 'true'
    try:
        response = requests.get(f'{OSRM_URL}/{path}', params=params, timeout=settings.EXTERNAL_API_TIMEOUT)
        response.raise_for_status()
    except requests.RequestException as exc:
        raise RoutingError(f'Routing service is unreachable: {exc}') from exc
    data = response.json()
    if data.get('code') != 'Ok':
        message = data.get('message', 'unknown routing error')
        raise RoutingError(f'Routing failed: {message}')
    routes = []
    for route in data.get('routes', []):
        geometry = [[point[1], point[0]] for point in route['geometry']['coordinates']]
        routes.append({'route_id': '?', 'name': '?', 'distance_miles': _meters_to_miles(route['distance']), 'duration_seconds': route['duration'], 'geometry': geometry})
    return routes

def _via_point(geometry: list, offset_deg: float):
    if len(geometry) < 2:
        return None
    mlat, mlng = geometry[len(geometry) // 2]
    nlat, nlng = geometry[min(len(geometry) // 2 + 1, len(geometry) - 1)]
    dlat, dlng = (nlat - mlat, nlng - mlng)
    norm = math.hypot(dlat, dlng) or 1.0
    return (mlat - dlng / norm * offset_deg, mlng + dlat / norm * offset_deg)

def _routes_overlap(a: dict, b: dict, threshold: float=0.85) -> bool:

    def key(point):
        return (round(point[0], 2), round(point[1], 2))
    b_keys = {key(p) for p in b['geometry']}
    shared = sum((1 for p in a['geometry'] if key(p) in b_keys))
    return shared / len(a['geometry']) > threshold

def haversine_miles(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius_earth_miles = 3958.8
    phi1, phi2 = (math.radians(lat1), math.radians(lat2))
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * radius_earth_miles * math.asin(math.sqrt(a))