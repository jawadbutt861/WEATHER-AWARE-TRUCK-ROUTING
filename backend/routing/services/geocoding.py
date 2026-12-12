import requests
from django.conf import settings

ORS_AUTOCOMPLETE_URL = "https://api.openrouteservice.org/geocode/autocomplete"


class GeocodingError(Exception):
    pass


class GeocodingConfigurationError(GeocodingError):
    pass


def suggest_cities(query):
    api_key = settings.OPENROUTESERVICE_API_KEY
    if not api_key:
        raise GeocodingConfigurationError(
            "City autocomplete is not configured. Set OPENROUTESERVICE_API_KEY."
        )

    try:
        response = requests.get(
            ORS_AUTOCOMPLETE_URL,
            params={"text": query, "size": 12, "layers": "locality,localadmin"},
            headers={"Authorization": api_key},
            timeout=settings.EXTERNAL_API_TIMEOUT,
        )
        response.raise_for_status()
        payload = response.json()
    except (requests.RequestException, ValueError, AttributeError) as exc:
        raise GeocodingError("City autocomplete service is unavailable.") from exc

    if not isinstance(payload, dict) or not isinstance(payload.get("features", []), list):
        raise GeocodingError("City autocomplete service returned an invalid response.")

    features = payload.get("features") or []
    cities = []
    seen = set()
    for feature in features:
        if not isinstance(feature, dict):
            continue
        properties = feature.get("properties") or {}
        if not isinstance(properties, dict):
            continue
        if properties.get("layer") not in {"locality", "localadmin"}:
            continue

        name = properties.get("name")
        if not isinstance(name, str) or not name.strip():
            continue

        name = name.strip()
        if name.casefold() not in seen:
            cities.append(name)
            seen.add(name.casefold())
        if len(cities) == 6:
            break

    return cities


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
