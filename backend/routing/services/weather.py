"""
Weather service (Blueprint Step 6).

Uses the free Open-Meteo Forecast API (no key needed).
Docs: https://open-meteo.com/en/docs

Two responsibilities:

1. fetch_checkpoint_weather(checkpoints)
   For every checkpoint (lat, lng, ETA), find the matching hourly
   forecast and extract wind_mph, rain_in_hr, snow_in_hr.

2. fetch_corridor_heatmap(routes, departure_time)
   Pre-compute a grid of weather risk for hours 0-48 along the whole
   corridor, so the React slider can scrub without extra API calls.
"""
from datetime import timedelta
import time

import requests
from django.conf import settings

from .route_engine import haversine_miles

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

# Unit conversions (Open-Meteo returns metric units).
KMH_TO_MPH = 0.621371
MM_TO_INCHES = 1 / 25.4
CM_TO_INCHES = 1 / 2.54


class WeatherError(Exception):
    """Raised when the weather service fails or returns bad data."""


def _hourlies_for_locations(points: list) -> list:
    """
    One API call for MANY locations (Open-Meteo supports comma-separated
    lat/lng lists). `points` is a list of (lat, lng). Returns a list of
    dicts, one per point: {"times": [...], "wind_mph": [...], ...}

    We pull 2 days of past weather plus 8 days of forecast, which safely
    covers any trip starting "now" plus a 48h heatmap window.
    """
    lat_list = ",".join(f"{lat}" for lat, _ in points)
    lng_list = ",".join(f"{lng}" for _, lng in points)
    params = {
        "latitude": lat_list,
        "longitude": lng_list,
        "hourly": "wind_speed_10m,rain,snowfall",
        "timezone": "UTC",
        "past_days": 2,
        "forecast_days": 8,
        "wind_speed_unit": "kmh",
    }
    last_error = None
    for attempt in range(3):  # retry: the public API drops connections sometimes
        try:
            response = requests.get(
                FORECAST_URL, params=params, timeout=settings.EXTERNAL_API_TIMEOUT
            )
            response.raise_for_status()
            break
        except requests.RequestException as exc:
            last_error = exc
            time.sleep(1 + attempt)
    else:
        raise WeatherError(
            f"Weather service is unreachable: {last_error}"
        ) from last_error

    data = response.json()
    # A single-location call returns one dict; multi-location returns a list.
    entries = data if isinstance(data, list) else [data]

    parsed = []
    for entry in entries:
        hourly = entry.get("hourly") or {}
        times = hourly.get("time") or []
        parsed.append(
            {
                "times": times,
                "wind_mph": [v * KMH_TO_MPH for v in hourly.get("wind_speed_10m", [])],
                "rain_in_hr": [v * MM_TO_INCHES for v in hourly.get("rain", [])],
                # snowfall is depth per hour in cm; convert to inches.
                "snow_in_hr": [v * CM_TO_INCHES for v in hourly.get("snowfall", [])],
                "lat": entry.get("latitude"),
                "lng": entry.get("longitude"),
            }
        )
    return parsed


def _iso_date(dt) -> str:
    """'2025-07-04T08:00:00Z' -> '2025-07-04' (UTC date only)."""
    return dt.strftime("%Y-%m-%d")


def _check_forecast_window(departure_time):
    """Weather only exists from 2 days ago to 8 days ahead."""
    from datetime import datetime, timezone as tz

    now = datetime.now(tz.utc)
    if departure_time < now - timedelta(days=1.5) or departure_time > now + timedelta(
        days=8
    ):
        raise WeatherError(
            "departure_time must be within the next 8 days to have a forecast."
        )


def _match_hour(forecast: dict, target_dt) -> dict:
    """
    Find the hourly forecast slot closest to target_dt (UTC) and return
    {"wind_mph", "rain_in_hr", "snow_in_hr", "forecast_time"}.
    """
    from datetime import datetime

    times = forecast["times"]
    if not times:
        raise WeatherError("Weather API returned no hourly times.")

    # Parse the first timestamp to learn the format, then use hour offsets.
    first = datetime.fromisoformat(times[0])
    hour_index = round((target_dt.replace(tzinfo=None) - first).total_seconds() / 3600)
    hour_index = min(max(hour_index, 0), len(times) - 1)

    return {
        "forecast_time": times[hour_index],
        "wind_mph": round(forecast["wind_mph"][hour_index], 1),
        "rain_in_hr": round(forecast["rain_in_hr"][hour_index], 4),
        "snow_in_hr": round(forecast["snow_in_hr"][hour_index], 4),
    }


def _batched(points, size):
    """Split a list into chunks of at most `size` items."""
    for i in range(0, len(points), size):
        yield points[i : i + size]


def fetch_checkpoint_weather(checkpoints: list) -> list:
    """
    Attach wind/rain/snow values to each checkpoint, in place and by return.
    """
    if not checkpoints:
        return checkpoints

    _check_forecast_window(checkpoints[0]["eta"])  # mile-0 ETA == departure

    forecasts = []
    for batch in _batched(checkpoints, 25):
        points = [(cp["lat"], cp["lng"]) for cp in batch]
        forecasts.extend(
            _hourlies_for_locations(points)
        )

    # Match each forecast row to the checkpoint it belongs to. When the API
    # returns many locations at once, the rows keep our order; when it
    # returns one dict per call, order also matches the batch.
    for cp, forecast in zip(checkpoints, forecasts):
        wx = _match_hour(forecast, cp["eta"])
        cp.update(wx)

    return checkpoints


def _corridor_points(route: dict, spacing_miles: float = 60.0, max_points: int = 10):
    """
    Pick up to `max_points` evenly-ish spaced points along the route to
    represent the weather corridor for the heatmap.
    """
    geometry = route["geometry"]
    total = route["distance_miles"]
    if not geometry or total == 0:
        return []

    targets = [total * (i + 1) / (max_points + 1) for i in range(max_points)]
    points = [(geometry[0][0], geometry[0][1])]  # start point too
    cumulative = 0.0
    for i in range(len(geometry) - 1):
        (lat1, lng1), (lat2, lng2) = geometry[i], geometry[i + 1]
        seg = haversine_miles(lat1, lng1, lat2, lng2)
        while targets and cumulative + seg >= targets[0]:
            t = targets.pop(0)
            f = (t - cumulative) / seg if seg > 0 else 0
            points.append((lat1 + (lat2 - lat1) * f, lng1 + (lng2 - lng1) * f))
        cumulative += seg
    return points


def fetch_corridor_heatmap(routes: list, departure_time) -> dict:
    """
    Build the 0-48 hour heatmap.

    Returns: {"0": [[lat, lng, intensity, risk_level], ...], "1": [...], ...}
    risk_level: 1=Low ... 5=No Travel. intensity: 0.0-1.0 severity used by
    the map's heat layer for radius/weight.
    """
    from .risk_engine import classify_base_weather

    # Lazy import avoids a circular import risk_engine <-> weather.

    all_points = []
    for route in routes:
        for lat, lng in _corridor_points(route):
            all_points.append((lat, lng))

    if not all_points:
        return {}

    _check_forecast_window(departure_time)

    forecasts = []
    for batch in _batched(all_points, 25):
        forecasts.extend(_hourlies_for_locations(batch))

    heatmap = {str(h): [] for h in range(49)}
    for forecast in forecasts:
        for hour in range(49):
            dt = departure_time + timedelta(hours=hour)
            wx = _match_hour(forecast, dt)
            risk = classify_base_weather(
                wx["wind_mph"], wx["rain_in_hr"], wx["snow_in_hr"]
            )
            # Normalize severity 0-1 for the heat layer.
            intensity = risk / 5.0
            heatmap[str(hour)].append(
                [
                    forecast["lat"] if forecast["lat"] is not None else all_points[0][0],
                    forecast["lng"] if forecast["lng"] is not None else all_points[0][1],
                    round(intensity, 2),
                    risk,
                ]
            )
    return heatmap
