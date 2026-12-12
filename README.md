# Weather-Aware Truck Routing

A dispatch dashboard that compares up to 3 driving routes, samples weather at
10/25/50-mile checkpoints, and recommends the safest option for the truck's
load weight.

## How it works

```
POST /api/routing/analyze/
{ origin, destination, departure_time, load_weight, interval_miles, compare_departures }
        |
        v
[1] Validate input (serializers.py)
[2] Geocode origin/destination           (Open-Meteo Geocoding, free, no key)
[3] Fetch up to 3 alternative routes     (OSRM public server, free, no key)
[4] Sample checkpoints every N miles + ETAs (Haversine walk, sampler.py)
[5] Fetch wind/rain/snow at each checkpoint (Open-Meteo Forecast)
[6] Rate risk 1-5 and apply load rules   (risk_engine.py)
[7] Aggregate severe/high/no-travel miles per route
[8] Rank routes and pick a winner        (recommender.py)
        |
        v
{ routes: [...], heatmap_by_hour: { "0".."48": [[lat,lng,risk_intensity,risk,wind,rain,snow],...] } }
```

### Risk thresholds (worst of wind / rain / snow wins)

| Level | Wind | Rain (in/hr) | Snow (in/hr) |
|---|---|---|---|
| 1 Low | < 25 mph | < 0.10 | < 0.5 |
| 2 Moderate | 25–34 | 0.10–0.25 | 0.5–1.0 |
| 3 High | 35–44 | 0.25–0.50 | 1.0–2.0 |
| 4 Severe | 45–54 | 0.50–1.00 | 2.0–3.0 |
| 5 No Travel | ≥ 55 | ≥ 1.00 | ≥ 3.0 |

### Load-weight escalation rules

- Wind ≥ 55 mph → No Travel for any load.
- Wind 45–54 mph and load > 30,000 lbs → No Travel.
- Wind 35–44 mph and load > 40,000 lbs → Severe.

Examples: 48 mph wind is Severe at 25,000 lbs but No Travel at 35,000 lbs;
38 mph wind is High at 35,000 lbs but Severe at 45,000 lbs.

### Route ranking (exact priority)

1. Zero `no_travel_miles`, then fewest `severe_miles`
2. Fewest `high_miles`
3. Lowest `average_risk_score`
4. Shortest travel time

## Setup

### Backend (Django)

```bash
cd backend
python -m venv venv
venv\Scripts\pip install -r requirements.txt   # Windows
# (macOS/Linux: source venv/bin/activate && pip install -r requirements.txt)
venv\Scripts\python manage.py migrate
venv\Scripts\python manage.py test             # 21 unit tests
venv\Scripts\python manage.py runserver 8000
```

Route analysis and global city autocomplete both use the key-free Open-Meteo
Geocoding API; no API key is required.

### Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

The frontend expects the backend at `http://localhost:8000/api/routing`
(override with `VITE_API_BASE_URL` in `frontend/.env`; see `.env.example`).

## Features

- Always 3 route options: when the routing API returns fewer alternatives,
  detour routes through a via-point are synthesized and deduplicated.
- Compare all 3 route options side by side with safety metrics.
- Recommended route highlighted with a clear safety rationale.
- Inline trip-form guidance, keyboard-selectable city suggestions, and clearer
  validation and location-permission errors.
- Optional comparison of route risks at the selected departure time, +3h, and +6h.
- Map weather layers for combined risk, wind, rain, or snow.
- Color-coded checkpoints (mile, ETA, wind, rain, snow, risk, load escalation).
- 0–48h forecast heatmap slider with Play/Pause; all hours pre-fetched so
  scrubbing makes zero extra API calls.
- Responsive: split-screen desktop dashboard, collapsible drawer on tablet,
  map-first vertical flow with swipeable route cards on mobile.

## API

`GET /api/routing/autocomplete/?q=<query>` returns up to six city, town, or
municipality names for the autocomplete menu:

```json
{ "suggestions": ["Karachi", "Karachi City"] }
```

`POST /api/routing/analyze/`

```json
{
  "origin": "Chicago, IL",
  "destination": "Denver, CO",
  "departure_time": "2026-12-11T08:00:00Z",
  "load_weight": 35000,
  "interval_miles": "25",
  "compare_departures": true
}
```

When `compare_departures` is true, the response includes route recommendations
and safety metrics for the selected time, three hours later, and six hours later.
It defaults to false for API clients that omit the field.

Errors: `400` for invalid input, `502` when an external service fails
(unreachable, unknown place, departure outside the forecast window).

## Project structure

```
backend/
  config/            settings, root urls
  routing/
    serializers.py   request validation
    views.py         AnalyzeRoutesView (the pipeline)
    services/
      geocoding.py   place -> (lat, lng)
      route_engine.py 3 alternative routes + Haversine
      sampler.py     checkpoints every 10/25/50 miles + ETAs
      weather.py     checkpoint weather + 0-48h heatmap
      risk_engine.py thresholds, load rules, aggregation
      recommender.py ranking + recommendation reason
frontend/
  src/api/routingApi.js
  src/components/   TripInputForm, RouteSummaryCards, RouteMap,
                     CheckpointMarker, ForecastHeatmapSlider, RiskLegend
  src/App.jsx
```
