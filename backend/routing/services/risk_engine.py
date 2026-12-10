"""
Risk engine (Blueprint Step 7).

Thresholds (any ONE condition sets the level; we always keep the WORST):

Condition | Low(1)   | Moderate(2)  | High(3)     | Severe(4)   | No Travel(5)
Wind      | < 25 mph | 25-34       | 35-44       | 45-54       | >= 55
Rain      | < .10    | .10-.25     | .25-.50     | .50-1.00    | > 1.00  (in/hr)
Snow      | < 0.5    | 0.5-1.0     | 1.0-2.0     | 2.0-3.0     | > 3.0   (in/hr)

Load rules (heavier trucks are more dangerous in wind):
- wind >= 55 mph                 -> No Travel (any load)
- 45 <= wind <= 54 & load >30000 -> No Travel
- 35 <= wind <= 44 & load >40000 -> Severe
"""

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = 1, 2, 3, 4, 5

RISK_LABELS = {
    LOW: "Low",
    MODERATE: "Moderate",
    HIGH: "High",
    SEVERE: "Severe",
    NO_TRAVEL: "No Travel",
}


def _wind_level(wind_mph: float) -> int:
    if wind_mph >= 55:
        return NO_TRAVEL
    if wind_mph >= 45:
        return SEVERE
    if wind_mph >= 35:
        return HIGH
    if wind_mph >= 25:
        return MODERATE
    return LOW


def _rain_level(rain_in_hr: float) -> int:
    if rain_in_hr > 1.00:
        return NO_TRAVEL
    if rain_in_hr >= 0.50:
        return SEVERE
    if rain_in_hr >= 0.25:
        return HIGH
    if rain_in_hr >= 0.10:
        return MODERATE
    return LOW


def _snow_level(snow_in_hr: float) -> int:
    if snow_in_hr > 3.0:
        return NO_TRAVEL
    if snow_in_hr >= 2.0:
        return SEVERE
    if snow_in_hr >= 1.0:
        return HIGH
    if snow_in_hr >= 0.5:
        return MODERATE
    return LOW


def classify_base_weather(wind_mph: float, rain_in_hr: float, snow_in_hr: float) -> int:
    """Worst (highest) risk level among wind, rain and snow."""
    return max(
        _wind_level(wind_mph),
        _rain_level(rain_in_hr),
        _snow_level(snow_in_hr),
    )


def apply_load_rules(base_risk: int, wind_mph: float, load_weight: float) -> dict:
    """
    Escalate risk based on how heavy the truck is (wind + high-profile
    loads = tip-over risk).

    Returns {"risk_level": int, "load_escalated": bool, "reason": str}.
    """
    risk = base_risk
    reason = ""
    escalated = False

    if wind_mph >= 55 and risk < NO_TRAVEL:
        risk, reason = NO_TRAVEL, "Wind gusts exceed 55 mph: no travel for any load."
    elif 45 <= wind_mph <= 54 and load_weight > 30000:
        risk, reason = NO_TRAVEL, (
            "Sustained winds 45-54 mph with a load over 30,000 lbs "
            "create tip-over risk: no travel."
        )
    elif 35 <= wind_mph <= 44 and load_weight > 40000 and risk < SEVERE:
        risk, reason = SEVERE, (
            "Winds 35-44 mph with a load over 40,000 lbs escalate risk to Severe."
        )

    if risk != base_risk:
        escalated = True
    return {"risk_level": risk, "load_escalated": escalated, "reason": reason}


def aggregate_route_metrics(checkpoints: list) -> dict:
    """
    Compute per-route statistics from its (already risk-rated) checkpoints.

    Each checkpoint needs: mile, risk_level. Consecutive checkpoints define
    a segment that inherits the WORSE of the two endpoints' risk levels.
    """
    no_travel = severe = high = 0.0
    scores = []

    for i, cp in enumerate(checkpoints):
        scores.append(cp["risk_level"])
        if i == 0:
            continue
        segment_miles = cp["mile"] - checkpoints[i - 1]["mile"]
        # A segment is as dangerous as its worse endpoint.
        level = max(cp["risk_level"], checkpoints[i - 1]["risk_level"])
        if level == NO_TRAVEL:
            no_travel += segment_miles
        elif level == SEVERE:
            severe += segment_miles
        elif level == HIGH:
            high += segment_miles

    avg_risk = round(sum(scores) / len(scores), 2) if scores else 0.0

    return {
        "no_travel_miles": round(no_travel, 1),
        "severe_miles": round(severe, 1),
        "high_miles": round(high, 1),
        "average_risk_score": avg_risk,
    }
