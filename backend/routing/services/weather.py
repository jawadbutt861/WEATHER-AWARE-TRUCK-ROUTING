import time
from datetime import datetime, timedelta

import requests
from django.conf import settings

from .risk_engine import classify_base_weather
from .route_engine import haversine_miles

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
KMH_TO_MPH = 0.621371
MM_TO_IN = 1 / 25.4
CM_TO_IN = 1 / 2.54


class WeatherError(Exception):
    pass


def _fetch_hourlies(points):
    """
    Open-Meteo accepts comma-separated coordinate lists, so a corridor
    of a dozen points costs a single request.
    """
    params = {
        "latitude": ",".join(str(lat) for lat, _ in points),
        "longitude": ",".join(str(lng) for _, lng in points),
        "hourly": "wind_speed_10m,rain,snowfall",
        "timezone": "UTC",
        "past_days": 2,
        "forecast_days": 8,
        "wind_speed_unit": "kmh",
    }

    for attempt in range(3):
        try:
            r = requests.get(FORECAST_URL, params=params, timeout=settings.EXTERNAL_API_TIMEOUT)
            r.raise_for_status()
            break
        except requests.RequestException:
            if attempt == 2:
                raise WeatherError("Weather service unreachable after retries.")
            time.sleep(1 + attempt)

    body = r.json()
    entries = body if isinstance(body, list) else [body]

    out = []
    for e in entries:
        hourly = e.get("hourly") or {}
        out.append({
            "times": hourly.get("time") or [],
            "wind_mph": [v * KMH_TO_MPH for v in hourly.get("wind_speed_10m") or []],
            "rain_in_hr": [v * MM_TO_IN for v in hourly.get("rain") or []],
            "snow_in_hr": [v * CM_TO_IN for v in hourly.get("snowfall") or []],
            "lat": e.get("latitude"),
            "lng": e.get("longitude"),
        })
    return out


def _weather_at(forecast, when):
    """Pick the hourly slot closest to `when` (UTC)."""
    if not forecast["times"]:
        raise WeatherError("Weather API returned no hourly data.")

    first = datetime.fromisoformat(forecast["times"][0])
    i = round((when.replace(tzinfo=None) - first).total_seconds() / 3600)
    i = min(max(i, 0), len(forecast["times"]) - 1)

    return {
        "wind_mph": round(forecast["wind_mph"][i], 1),
        "rain_in_hr": round(forecast["rain_in_hr"][i], 4),
        "snow_in_hr": round(forecast["snow_in_hr"][i], 4),
    }


def _chunks(seq, size):
    for i in range(0, len(seq), size):
        yield seq[i:i + size]


def _check_window(departure):
    now = datetime.now(departure.tzinfo)
    if departure < now - timedelta(days=1.5) or departure > now + timedelta(days=8):
        raise WeatherError("departure_time must fall inside the 8-day forecast window.")


def fetch_checkpoint_weather(checkpoints):
    fetch_checkpoint_weather_many([checkpoints])
    return checkpoints


def fetch_checkpoint_weather_many(checkpoint_groups):
    non_empty_groups = [group for group in checkpoint_groups if group]
    if not non_empty_groups:
        return checkpoint_groups

    points = list(dict.fromkeys(
        (float(cp["lat"]), float(cp["lng"]))
        for group in non_empty_groups
        for cp in group
    ))
    for group in non_empty_groups:
        _check_window(group[0]["eta"])

    forecasts_by_point = {}
    for batch in _chunks(points, 25):
        forecasts = _fetch_hourlies(batch)
        if len(forecasts) != len(batch):
            raise WeatherError("Weather API returned an incomplete checkpoint forecast.")
        forecasts_by_point.update(zip(batch, forecasts))

    for group in non_empty_groups:
        for cp in group:
            point = (float(cp["lat"]), float(cp["lng"]))
            cp.update(_weather_at(forecasts_by_point[point], cp["eta"]))

    return checkpoint_groups


def _heatmap_intensity(wx):
    risk_level = classify_base_weather(wx["wind_mph"], wx["rain_in_hr"], wx["snow_in_hr"])
    return round(risk_level / 5.0, 2), risk_level


def _corridor_points(route, wanted=10):
    """
    A handful of points spread along the route; that's enough resolution
    for a corridor heat layer without hammering the weather API.
    """
    g = route["geometry"]
    if not g or route["distance_miles"] == 0:
        return []

    targets = [route["distance_miles"] * (i + 1) / (wanted + 1) for i in range(wanted)]
    pts = [(g[0][0], g[0][1])]
    covered = 0.0

    for (lat1, lng1), (lat2, lng2) in zip(g, g[1:]):
        seg = haversine_miles(lat1, lng1, lat2, lng2)
        while targets and covered + seg >= targets[0]:
            t = targets.pop(0)
            f = (t - covered) / seg if seg else 0.0
            pts.append((lat1 + (lat2 - lat1) * f, lng1 + (lng2 - lng1) * f))
        covered += seg

    return pts


def fetch_corridor_heatmap(routes, departure_time):
    """
    49 snapshots (hour 0 to 48) with risk, wind, rain, and snow values.
    Everything is fetched up front so the slider never makes extra requests.
    """
    points = []
    for route in routes:
        points.extend(_corridor_points(route))
    if not points:
        return {}

    _check_window(departure_time)

    forecasts = []
    for batch in _chunks(points, 25):
        forecasts.extend(_fetch_hourlies(batch))

    heatmap = {str(h): [] for h in range(49)}
    for fc in forecasts:
        for hour in range(49):
            wx = _weather_at(fc, departure_time + timedelta(hours=hour))
            intensity, level = _heatmap_intensity(wx)
            heatmap[str(hour)].append([
                fc["lat"],
                fc["lng"],
                intensity,
                level,
                wx["wind_mph"],
                wx["rain_in_hr"],
                wx["snow_in_hr"],
            ])

    return heatmap
