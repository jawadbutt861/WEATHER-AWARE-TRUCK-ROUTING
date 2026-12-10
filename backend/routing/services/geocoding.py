import requests
from django.conf import settings


class GeocodingError(Exception):
    pass


def geocode_location(place_name):
    r = requests.get(
        "https://geocoding-api.open-meteo.com/v1/search",
        params={"name": place_name, "count": 1, "language": "en", "format": "json"},
        timeout=settings.EXTERNAL_API_TIMEOUT,
    )
    r.raise_for_status()

    results = r.json().get("results") or []
    if not results:
        raise GeocodingError(f"Could not find location: '{place_name}'")

    hit = results[0]
    return {"lat": float(hit["latitude"]), "lng": float(hit["longitude"]), "name": hit.get("name", place_name)}
