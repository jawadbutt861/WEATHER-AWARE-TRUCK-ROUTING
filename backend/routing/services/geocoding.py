import requests
from django.conf import settings

class GeocodingError(Exception):
    pass

def geocode_location(place_name: str) -> dict:
    url = 'https://geocoding-api.open-meteo.com/v1/search'
    params = {'name': place_name, 'count': 1, 'language': 'en', 'format': 'json'}
    try:
        response = requests.get(url, params=params, timeout=settings.EXTERNAL_API_TIMEOUT)
        response.raise_for_status()
    except requests.RequestException as exc:
        raise GeocodingError(f'Geocoding service is unreachable: {exc}') from exc
    data = response.json()
    results = data.get('results') or []
    if not results:
        raise GeocodingError(f"Could not find location: '{place_name}'")
    first = results[0]
    return {'lat': float(first['latitude']), 'lng': float(first['longitude']), 'name': first.get('name', place_name)}