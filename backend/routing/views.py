from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import AnalyzeRoutesSerializer, CityAutocompleteSerializer
from .services import geocoding, recommender, risk_engine, route_engine, sampler, weather


def _score_checkpoints(route, departure, interval, load_weight):
    checkpoints = sampler.sample_checkpoints(route, departure, interval)
    weather.fetch_checkpoint_weather(checkpoints)

    for cp in checkpoints:
        base = risk_engine.classify_base_weather(cp["wind_mph"], cp["rain_in_hr"], cp["snow_in_hr"])
        after_load = risk_engine.apply_load_rules(base, cp["wind_mph"], load_weight)
        cp["risk_level"] = after_load["risk_level"]
        cp["load_escalated"] = after_load["load_escalated"]

    return checkpoints


class AnalyzeRoutesView(APIView):
    def post(self, request):
        form = AnalyzeRoutesSerializer(data=request.data)
        if not form.is_valid():
            return Response(form.errors, status=status.HTTP_400_BAD_REQUEST)
        data = form.validated_data

        try:
            origin = geocoding.geocode_location(data["origin"])
            dest = geocoding.geocode_location(data["destination"])
            routes = route_engine.fetch_alternative_routes(origin, dest)

            departure = data["departure_time"]
            interval = int(data["interval_miles"])
            load = data["load_weight"]

            for route in routes:
                checkpoints = _score_checkpoints(route, departure, interval, load)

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

            heatmap = weather.fetch_corridor_heatmap(routes, departure)
            routes = recommender.rank_and_recommend(routes)

        except (geocoding.GeocodingError, route_engine.RoutingError, weather.WeatherError) as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        return Response({"routes": routes, "heatmap_by_hour": heatmap})


class CityAutocompleteView(APIView):
    def get(self, request):
        query = CityAutocompleteSerializer(data=request.query_params)
        if not query.is_valid():
            return Response(query.errors, status=status.HTTP_400_BAD_REQUEST)

        try:
            suggestions = geocoding.suggest_cities(query.validated_data["q"])
        except geocoding.GeocodingConfigurationError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except geocoding.GeocodingError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        return Response({"suggestions": suggestions})
