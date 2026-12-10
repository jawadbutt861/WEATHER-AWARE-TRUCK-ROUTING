def _sort_key(route):
    return (route['metrics']['no_travel_miles'], route['metrics']['severe_miles'], route['metrics']['high_miles'], route['metrics']['average_risk_score'], route['duration_seconds'])

def _build_reason(route):
    m = route['metrics']
    parts = []
    if m['no_travel_miles'] > 0:
        parts.append(f"{m['no_travel_miles']} mi of No Travel conditions")
    if m['severe_miles'] > 0:
        parts.append(f"{m['severe_miles']} mi severe")
    if m['high_miles'] > 0:
        parts.append(f"{m['high_miles']} mi high risk")
    if not parts:
        parts.append('no high-risk segments')
    hours = round(route['duration_seconds'] / 3600, 1)
    return f"Best safety profile: {', '.join(parts)}; average risk {m['average_risk_score']}/5, ~{hours} h travel time."

def rank_and_recommend(routes: list) -> list:
    routes.sort(key=_sort_key)
    for index, route in enumerate(routes):
        route['is_recommended'] = index == 0
        route['recommendation_reason'] = _build_reason(route) if index == 0 else 'Alternative route: ranked lower on weather safety or travel time.'
    return routes