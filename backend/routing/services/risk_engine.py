LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = 1, 2, 3, 4, 5

RISK_LABELS = {
    LOW: "Low",
    MODERATE: "Moderate",
    HIGH: "High",
    SEVERE: "Severe",
    NO_TRAVEL: "No Travel",
}

# (cutoff, level) pairs, checked top-down. Kept as data so the numbers
# sit in one place instead of being spread across a pile of if/elif.
WIND_STEPS = [(55, NO_TRAVEL), (45, SEVERE), (35, HIGH), (25, MODERATE)]
RAIN_STEPS = [(1.00, NO_TRAVEL), (0.50, SEVERE), (0.25, HIGH), (0.10, MODERATE)]
SNOW_STEPS = [(3.0, NO_TRAVEL), (2.0, SEVERE), (1.0, HIGH), (0.5, MODERATE)]

WIND_NO_TRAVEL = 55
WIND_SEVERE_BAND = (45, 54)
WIND_SEVERE_LOAD = 30000
WIND_HIGH_BAND = (35, 44)
WIND_HIGH_LOAD = 40000


def _level_from_steps(value, steps):
    for cutoff, level in steps:
        if value >= cutoff:
            return level
    return LOW


def classify_base_weather(wind_mph, rain_in_hr, snow_in_hr):
    """Worst of the three conditions wins; anything below all cutoffs is Low."""
    return max(
        _level_from_steps(wind_mph, WIND_STEPS),
        _level_from_steps(rain_in_hr, RAIN_STEPS),
        _level_from_steps(snow_in_hr, SNOW_STEPS),
    )


def apply_load_rules(base_risk, wind_mph, load_weight):
    """
    A loaded trailer catches a lot of wind, so the same gust is more
    dangerous for a heavy truck than an empty one.
    """
    if wind_mph >= WIND_NO_TRAVEL:
        return {
            "risk_level": NO_TRAVEL,
            "load_escalated": base_risk < NO_TRAVEL,
            "reason": "Winds over 55 mph - no travel for any load.",
        }

    if 45 <= wind_mph <= 54 and load_weight > 30000:
        return {
            "risk_level": NO_TRAVEL,
            "load_escalated": True,
            "reason": "Winds 45-54 mph with a load over 30,000 lbs - tip-over risk, no travel.",
        }

    if 35 <= wind_mph <= 44 and load_weight > 40000 and base_risk < SEVERE:
        return {
            "risk_level": SEVERE,
            "load_escalated": True,
            "reason": "Winds 35-44 mph with a load over 40,000 lbs - risk raised to Severe.",
        }

    return {"risk_level": base_risk, "load_escalated": False, "reason": ""}


def aggregate_route_metrics(checkpoints):
    """
    Segments sit between two checkpoints and are treated as being as bad
    as the worse of the two ends.
    """
    no_travel = severe = high = 0.0

    for prev, cur in zip(checkpoints, checkpoints[1:]):
        miles = cur["mile"] - prev["mile"]
        level = max(prev["risk_level"], cur["risk_level"])

        if level == NO_TRAVEL:
            no_travel += miles
        elif level == SEVERE:
            severe += miles
        elif level == HIGH:
            high += miles

    scores = [cp["risk_level"] for cp in checkpoints]
    avg = round(sum(scores) / len(scores), 2) if scores else 0.0

    return {
        "no_travel_miles": round(no_travel, 1),
        "severe_miles": round(severe, 1),
        "high_miles": round(high, 1),
        "average_risk_score": avg,
    }
