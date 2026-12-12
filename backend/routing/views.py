from datetime import timedelta

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import AnalyzeRoutesSerializer, CityAutocompleteSerializer
from .services import geocoding, recommender, risk_engine, route_engine, sampler, weather


def _score_route_sets(route_sets, departures, interval, load_weight):
    checkpoint_groups = []
    route_checkpoint_pairs = []
    for routes, departure in zip(route_sets, departures):
        for route in routes:
            checkpoints = sampler.sample_checkpoints(route, departure, interval)
            checkpoint_groups.append(checkpoints)
            route_checkpoint_pairs.append((route, checkpoints))

    weather.fetch_checkpoint_weather_many(checkpoint_groups)

    for route, checkpoints in route_checkpoint_pairs:
        for cp in checkpoints:
            base = risk_engine.classify_base_weather(
                cp["wind_mph"], cp["rain_in_hr"], cp["snow_in_hr"]
            )
            after_load = risk_engine.apply_load_rules(base, cp["wind_mph"], load_weight)
            cp["risk_level"] = after_load["risk_level"]
            cp["load_escalated"] = after_load["load_escalated"]

        route["checkpoints"] = [
            {
                "mile": c["mile"],
                "lat": c["lat"],
                "lng": c["lng"],
                "eta": c["eta"].isoformat(),
                "wind_mph": c["wind_mph"],
                "rain_in_hr": c["rain_in_hr"],
                "snow_in_hr": c["snow_in_hr"],
                "risk_level": c["risk_level"],
                "load_escalated": c["load_escalated"],
            }
            for c in checkpoints
        ]
        route["metrics"] = risk_engine.aggregate_route_metrics(checkpoints)

    return route_sets


class AnalyzeRoutesView(APIView):
    def post(self, request):
        form = AnalyzeRoutesSerializer(data=request.data)
        if not form.is_valid():
            return Response(form.errors, status=status.HTTP_400_BAD_REQUEST)
        data = form.validated_data

        departure = data["departure_time"]
        departures = (
            [departure + timedelta(hours=offset) for offset in (0, 3, 6)]
            if data["compare_departures"]
            else [departure]
        )

        try:
            origin = geocoding.geocode_location(data["origin"])
            dest = geocoding.geocode_location(data["destination"])
            base_routes = route_engine.fetch_alternative_routes(origin, dest)
            route_sets = [
                [dict(route) for route in base_routes]
                for _ in departures
            ]

            _score_route_sets(
                route_sets,
                departures,
                int(data["interval_miles"]),
                data["load_weight"],
            )
            heatmap = weather.fetch_corridor_heatmap(route_sets[0], departure)
            for routes in route_sets:
                recommender.rank_and_recommend(routes)
        except (geocoding.GeocodingError, route_engine.RoutingError, weather.WeatherError) as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        comparisons = [
            {
                "departure_time": candidate.isoformat(),
                "routes": [
                    {
                        "route_id": route["route_id"],
                        "name": route["name"],
                        "duration_seconds": route["duration_seconds"],
                        "metrics": route["metrics"],
                        "is_recommended": route["is_recommended"],
                    }
                    for route in routes
                ],
            }
            for candidate, routes in zip(departures, route_sets)
        ] if data["compare_departures"] else []

        return Response({
            "routes": route_sets[0],
            "heatmap_by_hour": heatmap,
            "departure_comparisons": comparisons,
        })


class CityAutocompleteView(APIView):
    def get(self, request):
        query = CityAutocompleteSerializer(data=request.query_params)
        if not query.is_valid():
            return Response(query.errors, status=status.HTTP_400_BAD_REQUEST)

        try:
            suggestions = geocoding.suggest_cities(query.validated_data["q"])
        except geocoding.GeocodingError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        return Response({"suggestions": suggestions})
