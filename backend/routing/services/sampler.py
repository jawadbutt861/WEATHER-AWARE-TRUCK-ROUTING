"""
Checkpoint sampler (Blueprint Step 5).

Walks along a route's geometry and places a weather checkpoint:
- at mile 0 (the origin),
- at every multiple of `interval_miles` (10 / 25 / 50),
- at the final destination mile.

For each checkpoint we record the exact (lat, lng) and the ETA,
computed as departure_time + elapsed driving seconds.
"""
from datetime import timedelta

from .route_engine import haversine_miles

# Every point along the polyline is worth some fraction of the route's
# total duration. We estimate this using the route's average speed.
# (OSRM gives us total distance + duration, so speed = distance/duration.)


def sample_checkpoints(route: dict, departure_time, interval_miles: int) -> list:
    """
    Return a list of checkpoint dicts:

    {
        "mile": 25.0,
        "lat": 41.85,
        "lng": -87.65,
        "eta": datetime  (UTC, timezone-aware),
    }
    """
    geometry = route["geometry"]
    total_miles = route["distance_miles"]
    total_seconds = route["duration_seconds"]

    # Average speed in miles per second, used to convert miles -> seconds.
    seconds_per_mile = total_seconds / total_miles if total_miles > 0 else 0

    # The mile positions where we want a checkpoint.
    target_miles = [0.0]
    m = float(interval_miles)
    while m < total_miles:
        target_miles.append(m)
        m += interval_miles
    target_miles.append(total_miles)  # destination is always a checkpoint

    checkpoints = []
    cumulative_miles = 0.0

    # Walk the polyline segment by segment.
    for i in range(len(geometry) - 1):
        (lat1, lng1), (lat2, lng2) = geometry[i], geometry[i + 1]
        segment_miles = haversine_miles(lat1, lng1, lat2, lng2)

        # While the next target mile falls inside this segment, interpolate.
        while (
            target_miles
            and cumulative_miles + segment_miles >= target_miles[0]
        ):
            target = target_miles.pop(0)
            fraction = (
                (target - cumulative_miles) / segment_miles
                if segment_miles > 0
                else 0.0
            )
            fraction = min(max(fraction, 0.0), 1.0)
            lat = lat1 + (lat2 - lat1) * fraction
            lng = lng1 + (lng2 - lng1) * fraction
            eta = departure_time + timedelta(seconds=round(target * seconds_per_mile))
            checkpoints.append(
                {
                    "mile": round(target, 2),
                    "lat": round(lat, 5),
                    "lng": round(lng, 5),
                    "eta": eta,
                }
            )

        cumulative_miles += segment_miles

    # Safety net: if tiny segments caused any targets to be missed,
    # emit them at the destination.
    while target_miles:
        target = target_miles.pop(0)
        lat, lng = geometry[-1]
        eta = departure_time + timedelta(seconds=round(target * seconds_per_mile))
        checkpoints.append(
            {
                "mile": round(target, 2),
                "lat": round(lat, 5),
                "lng": round(lng, 5),
                "eta": eta,
            }
        )

    return checkpoints
