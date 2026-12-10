from datetime import timedelta

from .route_engine import haversine_miles


def sample_checkpoints(route, departure_time, interval_miles):
    """
    Walk the polyline, and every time we cross a multiple of the
    interval, interpolate the exact point and stamp it with the time the
    truck is expected to be there.
    """
    geometry = route["geometry"]
    total_miles = route["distance_miles"]
    sec_per_mile = route["duration_seconds"] / total_miles if total_miles else 0

    stops = [0.0]
    m = float(interval_miles)
    while m < total_miles:
        stops.append(m)
        m += interval_miles
    stops.append(total_miles)

    checkpoints = []
    covered = 0.0

    for (lat1, lng1), (lat2, lng2) in zip(geometry, geometry[1:]):
        seg = haversine_miles(lat1, lng1, lat2, lng2)

        while stops and covered + seg >= stops[0]:
            target = stops.pop(0)
            frac = (target - covered) / seg if seg else 0.0
            frac = min(max(frac, 0.0), 1.0)
            checkpoints.append({
                "mile": round(target, 2),
                "lat": round(lat1 + (lat2 - lat1) * frac, 5),
                "lng": round(lng1 + (lng2 - lng1) * frac, 5),
                "eta": departure_time + timedelta(seconds=round(target * sec_per_mile)),
            })

        covered += seg

    # Anything the fine-grained walk missed still gets a checkpoint, at
    # the destination.
    for target in stops:
        checkpoints.append({
            "mile": round(target, 2),
            "lat": round(geometry[-1][0], 5),
            "lng": round(geometry[-1][1], 5),
            "eta": departure_time + timedelta(seconds=round(target * sec_per_mile)),
        })

    return checkpoints
