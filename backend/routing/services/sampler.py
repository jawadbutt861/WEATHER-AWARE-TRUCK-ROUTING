from datetime import timedelta
from .route_engine import haversine_miles

def sample_checkpoints(route: dict, departure_time, interval_miles: int) -> list:
    geometry = route['geometry']
    total_miles = route['distance_miles']
    total_seconds = route['duration_seconds']
    seconds_per_mile = total_seconds / total_miles if total_miles > 0 else 0
    target_miles = [0.0]
    m = float(interval_miles)
    while m < total_miles:
        target_miles.append(m)
        m += interval_miles
    target_miles.append(total_miles)
    checkpoints = []
    cumulative_miles = 0.0
    for i in range(len(geometry) - 1):
        (lat1, lng1), (lat2, lng2) = (geometry[i], geometry[i + 1])
        segment_miles = haversine_miles(lat1, lng1, lat2, lng2)
        while target_miles and cumulative_miles + segment_miles >= target_miles[0]:
            target = target_miles.pop(0)
            fraction = (target - cumulative_miles) / segment_miles if segment_miles > 0 else 0.0
            fraction = min(max(fraction, 0.0), 1.0)
            lat = lat1 + (lat2 - lat1) * fraction
            lng = lng1 + (lng2 - lng1) * fraction
            eta = departure_time + timedelta(seconds=round(target * seconds_per_mile))
            checkpoints.append({'mile': round(target, 2), 'lat': round(lat, 5), 'lng': round(lng, 5), 'eta': eta})
        cumulative_miles += segment_miles
    while target_miles:
        target = target_miles.pop(0)
        lat, lng = geometry[-1]
        eta = departure_time + timedelta(seconds=round(target * seconds_per_mile))
        checkpoints.append({'mile': round(target, 2), 'lat': round(lat, 5), 'lng': round(lng, 5), 'eta': eta})
    return checkpoints