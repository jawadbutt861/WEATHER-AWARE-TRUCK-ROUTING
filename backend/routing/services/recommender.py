def _rank_key(route):
    m = route["metrics"]
    # Safety first, time only as a tiebreaker.
    return (
        m["no_travel_miles"],
        m["severe_miles"],
        m["high_miles"],
        m["average_risk_score"],
        route["duration_seconds"],
    )


def _reason(route):
    m = route["metrics"]
    bits = []
    if m["no_travel_miles"]:
        bits.append(f"{m['no_travel_miles']} mi of no-travel conditions")
    if m["severe_miles"]:
        bits.append(f"{m['severe_miles']} mi severe")
    if m["high_miles"]:
        bits.append(f"{m['high_miles']} mi high risk")
    if not bits:
        bits.append("no high-risk segments")

    hours = round(route["duration_seconds"] / 3600, 1)
    return f"Best safety profile of the three: {', '.join(bits)}; average risk {m['average_risk_score']}/5, about {hours} h of driving."


def rank_and_recommend(routes):
    routes.sort(key=_rank_key)

    for i, route in enumerate(routes):
        route["is_recommended"] = i == 0
        route["recommendation_reason"] = (
            _reason(route) if i == 0 else "Alternative - ranked lower on weather safety or travel time."
        )

    return routes
