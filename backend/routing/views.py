from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from .serializers import AnalyzeRoutesSerializer
from .services import geocoding, route_engine, sampler, weather, risk_engine, recommender

class AnalyzeRoutesView(APIView):

    def post(self, request):
        serializer = AnalyzeRoutesSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        data = serializer.validated_data
        try:
            origin = geocoding.geocode_location(data['origin'])
            destination = geocoding.geocode_location(data['destination'])
            routes = route_engine.fetch_alternative_routes(origin, destination)
            interval = int(data['interval_miles'])
            load_weight = data['load_weight']
            departure = data['departure_time']
            for route in routes:
                checkpoints = sampler.sample_checkpoints(route, departure, interval)
                weather.fetch_checkpoint_weather(checkpoints)
                for cp in checkpoints:
                    base = risk_engine.classify_base_weather(cp['wind_mph'], cp['rain_in_hr'], cp['snow_in_hr'])
                    result = risk_engine.apply_load_rules(base, cp['wind_mph'], load_weight)
                    cp['risk_level'] = result['risk_level']
                    cp['load_escalated'] = result['load_escalated']
                    if result['reason']:
                        cp['risk_reason'] = result['reason']
                route['checkpoints'] = [{'mile': cp['mile'], 'lat': cp['lat'], 'lng': cp['lng'], 'eta': cp['eta'].isoformat(), 'wind_mph': cp['wind_mph'], 'rain_in_hr': cp['rain_in_hr'], 'snow_in_hr': cp['snow_in_hr'], 'risk_level': cp['risk_level'], 'load_escalated': cp['load_escalated']} for cp in checkpoints]
                route['metrics'] = risk_engine.aggregate_route_metrics(checkpoints)
            heatmap = weather.fetch_corridor_heatmap(routes, departure)
            routes = recommender.rank_and_recommend(routes)
        except (geocoding.GeocodingError, route_engine.RoutingError, weather.WeatherError) as exc:
            return Response({'error': str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        return Response({'routes': routes, 'heatmap_by_hour': heatmap}, status=status.HTTP_200_OK)