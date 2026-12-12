import requests
from django.conf import settings

OPEN_METEO_GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"


class GeocodingError(Exception):
    pass


def suggest_cities(query):
    try:
        response = requests.get(
            OPEN_METEO_GEOCODING_URL,
            params={"name": query, "count": 20, "language": "en", "format": "json"},
            timeout=settings.EXTERNAL_API_TIMEOUT,
        )
        response.raise_for_status()
        payload = response.json()
    except (requests.RequestException, ValueError, AttributeError) as exc:
        raise GeocodingError("City autocomplete service is unavailable.") from exc

    if not isinstance(payload, dict) or not isinstance(payload.get("results", []), list):
        raise GeocodingError("City autocomplete service returned an invalid response.")

    results = payload.get("results") or []
    cities = []
    seen = set()
    for result in results:
        if not isinstance(result, dict):
            continue

        # GeoNames PPL* feature codes identify populated places, not countries,
        # regions, streets, or subdivisions within a populated place.
        feature_code = result.get("feature_code")
        if not isinstance(feature_code, str) or not feature_code.startswith("PPL") or feature_code == "PPLX":
            continue

        name = result.get("name")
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
        OPEN_METEO_GEOCODING_URL,
        params={"name": place_name, "count": 1, "language": "en", "format": "json"},
        timeout=settings.EXTERNAL_API_TIMEOUT,
    )
    r.raise_for_status()

    results = r.json().get("results") or []
    if not results:
        raise GeocodingError(f"Could not find location: '{place_name}'")

    hit = results[0]
    return {"lat": float(hit["latitude"]), "lng": float(hit["longitude"]), "name": hit.get("name", place_name)}
