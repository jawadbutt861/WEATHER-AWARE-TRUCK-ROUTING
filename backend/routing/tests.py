from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from django.test import TestCase
from rest_framework.test import APIRequestFactory
from .serializers import AnalyzeRoutesSerializer
from .services import risk_engine, sampler, recommender, weather
from .services.geocoding import suggest_cities
from .views import AnalyzeRoutesView, CityAutocompleteView


class CityAutocompleteTests(TestCase):

    @patch("routing.views.geocoding.suggest_cities", return_value=["Springfield"])
    def test_api_returns_city_name_suggestions(self, suggest):
        request = APIRequestFactory().get("/api/routing/autocomplete/", {"q": "Spring"})
        response = CityAutocompleteView.as_view()(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"suggestions": ["Springfield"]})
        suggest.assert_called_once_with("Spring")

    @patch("routing.services.geocoding.requests.get")
    def test_only_populated_places_and_names_are_returned(self, get):
        get.return_value.json.return_value = {
            "results": [
                {"feature_code": "PPLA", "name": "Springfield"},
                {"feature_code": "PPL", "name": "Springfield"},
                {"feature_code": "PPLC", "name": "Springfield"},
                {"feature_code": "ADM1", "name": "Springfield Region"},
                {"feature_code": "PPLX", "name": "Springfield District"},
                {"feature_code": "PPLA", "name": "  "},
            ]
        }

        self.assertEqual(suggest_cities("Spring"), ["Springfield"])
        get.assert_called_once()
        self.assertEqual(get.call_args.kwargs["params"]["name"], "Spring")


class DepartureComparisonTests(TestCase):

    def test_compare_rejects_departure_beyond_forecast_horizon(self):
        payload = {
            "origin": "Chicago",
            "destination": "Denver",
            "departure_time": (datetime.now(timezone.utc) + timedelta(days=8)).isoformat(),
            "load_weight": 20000,
            "compare_departures": True,
            "interval_miles": "25",
        }
        serializer = AnalyzeRoutesSerializer(data=payload)

        self.assertFalse(serializer.is_valid())
        self.assertIn("departure_time", serializer.errors)

    def test_comparison_is_opt_in_for_api_clients(self):
        payload = {
            "origin": "Chicago",
            "destination": "Denver",
            "departure_time": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
            "load_weight": 20000,
            "interval_miles": "25",
        }
        serializer = AnalyzeRoutesSerializer(data=payload)

        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertFalse(serializer.validated_data["compare_departures"])

    @patch("routing.views.weather.fetch_corridor_heatmap", return_value={"0": []})
    @patch("routing.views.weather.fetch_checkpoint_weather_many")
    @patch("routing.views.route_engine.fetch_alternative_routes")
    @patch("routing.views.geocoding.geocode_location")
    def test_compare_departures_ranks_selected_and_later_times(
        self, geocode, fetch_routes, fetch_weather, fetch_heatmap
    ):
        departure = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
        route = {
            "route_id": "A",
            "name": "Route A",
            "distance_miles": 100,
            "duration_seconds": 3600,
            "geometry": [[0.0, 0.0], [100 / 69, 0.0]],
        }
        fetch_routes.return_value = [route]

        def add_weather(checkpoint_groups):
            for group in checkpoint_groups:
                for checkpoint in group:
                    checkpoint.update(wind_mph=10, rain_in_hr=0, snow_in_hr=0)

        fetch_weather.side_effect = add_weather
        request = APIRequestFactory().post("/api/routing/analyze/", {
            "origin": "Chicago",
            "destination": "Denver",
            "departure_time": departure.isoformat(),
            "load_weight": 20000,
            "interval_miles": "25",
            "compare_departures": True,
        }, format="json")

        response = AnalyzeRoutesView.as_view()(request)

        self.assertEqual(response.status_code, 200)
        comparisons = response.data["departure_comparisons"]
        self.assertEqual(len(comparisons), 3)
        times = [datetime.fromisoformat(item["departure_time"]) for item in comparisons]
        self.assertEqual(times[1] - times[0], timedelta(hours=3))
        self.assertEqual(times[2] - times[0], timedelta(hours=6))
        self.assertEqual([item["routes"][0]["route_id"] for item in comparisons], ["A", "A", "A"])
        self.assertEqual(len(fetch_weather.call_args.args[0]), 3)
        geocode.assert_any_call("Chicago")
        geocode.assert_any_call("Denver")
        fetch_heatmap.assert_called_once()


class BatchedCheckpointWeatherTests(TestCase):

    @patch("routing.services.weather._fetch_hourlies")
    def test_reuses_weather_fetch_for_shared_points_at_multiple_departures(self, fetch):
        now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        times = [(now.replace(tzinfo=None) + timedelta(hours=i)).isoformat() for i in range(7)]
        fetch.return_value = [{
            "times": times,
            "wind_mph": [10 + i for i in range(7)],
            "rain_in_hr": [0] * 7,
            "snow_in_hr": [0] * 7,
        }]
        groups = [
            [{"lat": 40.0, "lng": -70.0, "eta": now}],
            [{"lat": 40.0, "lng": -70.0, "eta": now + timedelta(hours=3)}],
        ]

        weather.fetch_checkpoint_weather_many(groups)

        fetch.assert_called_once_with([(40.0, -70.0)])
        self.assertEqual(groups[0][0]["wind_mph"], 10)
        self.assertEqual(groups[1][0]["wind_mph"], 13)


class HeatmapWeatherLayerTests(TestCase):

    @patch("routing.services.weather._corridor_points", return_value=[(40.0, -70.0)])
    @patch("routing.services.weather._fetch_hourlies")
    def test_heatmap_includes_wind_rain_and_snow_values(self, fetch, corridor_points):
        departure = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
        first_hour = departure.replace(minute=0, second=0, microsecond=0) - timedelta(hours=1)
        fetch.return_value = [{
            "lat": 40.0,
            "lng": -70.0,
            "times": [(first_hour.replace(tzinfo=None) + timedelta(hours=i)).isoformat() for i in range(55)],
            "wind_mph": [20] * 55,
            "rain_in_hr": [0.2] * 55,
            "snow_in_hr": [0.6] * 55,
        }]

        heatmap = weather.fetch_corridor_heatmap(
            [{"geometry": [[40, -70]], "distance_miles": 100}], departure
        )

        self.assertEqual(heatmap["0"], [[40.0, -70.0, 0.4, 2, 20, 0.2, 0.6]])


class BaseWeatherClassificationTests(TestCase):

    def test_low_when_calm(self):
        self.assertEqual(risk_engine.classify_base_weather(10, 0.01, 0.0), risk_engine.LOW)

    def test_wind_levels(self):
        self.assertEqual(risk_engine.classify_base_weather(24.9, 0, 0), 1)
        self.assertEqual(risk_engine.classify_base_weather(25, 0, 0), 2)
        self.assertEqual(risk_engine.classify_base_weather(35, 0, 0), 3)
        self.assertEqual(risk_engine.classify_base_weather(45, 0, 0), 4)
        self.assertEqual(risk_engine.classify_base_weather(55, 0, 0), 5)

    def test_rain_levels(self):
        self.assertEqual(risk_engine.classify_base_weather(0, 0.09, 0), 1)
        self.assertEqual(risk_engine.classify_base_weather(0, 0.1, 0), 2)
        self.assertEqual(risk_engine.classify_base_weather(0, 0.25, 0), 3)
        self.assertEqual(risk_engine.classify_base_weather(0, 0.5, 0), 4)
        self.assertEqual(risk_engine.classify_base_weather(0, 1.0, 0), 5)
        self.assertEqual(risk_engine.classify_base_weather(0, 1.01, 0), 5)

    def test_snow_levels(self):
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 0.49), 1)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 0.5), 2)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 1.0), 3)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 2.0), 4)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 3.0), 5)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 3.1), 5)

    def test_worst_condition_wins(self):
        self.assertEqual(risk_engine.classify_base_weather(10, 0.15, 2.5), 4)

class LoadRuleTests(TestCase):

    def test_48mph_25000lbs_is_severe(self):
        base = risk_engine.classify_base_weather(48, 0, 0)
        result = risk_engine.apply_load_rules(base, 48, 25000)
        self.assertEqual(result['risk_level'], 4)

    def test_48mph_35000lbs_is_no_travel(self):
        base = risk_engine.classify_base_weather(48, 0, 0)
        result = risk_engine.apply_load_rules(base, 48, 35000)
        self.assertEqual(result['risk_level'], 5)
        self.assertTrue(result['load_escalated'])

    def test_38mph_35000lbs_is_high(self):
        base = risk_engine.classify_base_weather(38, 0, 0)
        result = risk_engine.apply_load_rules(base, 38, 35000)
        self.assertEqual(result['risk_level'], 3)

    def test_38mph_45000lbs_is_severe(self):
        base = risk_engine.classify_base_weather(38, 0, 0)
        result = risk_engine.apply_load_rules(base, 38, 45000)
        self.assertEqual(result['risk_level'], 4)
        self.assertTrue(result['load_escalated'])

    def test_60mph_always_no_travel(self):
        base = risk_engine.classify_base_weather(60, 0, 0)
        result = risk_engine.apply_load_rules(base, 60, 5000)
        self.assertEqual(result['risk_level'], 5)

class SamplerTests(TestCase):

    def _route(self, miles, seconds):
        geometry = [[0.0, 0.0]]
        total_deg = miles / 69.0
        for i in range(1, 101):
            geometry.append([total_deg * i / 100, 0.0])
        return {'route_id': 'A', 'name': 'Route A', 'distance_miles': miles, 'duration_seconds': seconds, 'geometry': geometry}

    def test_intervals_10_25_50(self):
        departure = datetime(2025, 7, 4, 8, 0, tzinfo=timezone.utc)
        for interval, expected_count in [(10, 11), (25, 5), (50, 3)]:
            route = self._route(100, 7200)
            checkpoints = sampler.sample_checkpoints(route, departure, interval)
            miles = [cp['mile'] for cp in checkpoints]
            self.assertEqual(len(checkpoints), expected_count, f'interval={interval}')
            self.assertIn(0.0, miles)
            self.assertIn(100.0, miles)
            if interval == 25:
                self.assertEqual(miles, [0.0, 25.0, 50.0, 75.0, 100.0])

    def test_etas_advance_with_miles(self):
        departure = datetime(2025, 7, 4, 8, 0, tzinfo=timezone.utc)
        route = self._route(100, 7200)
        checkpoints = sampler.sample_checkpoints(route, departure, 25)
        self.assertEqual(checkpoints[0]['eta'], departure)
        last = checkpoints[-1]
        self.assertEqual(last['eta'], departure.replace(hour=10))
        self.assertEqual(checkpoints[2]['eta'], departure.replace(hour=9))

class AggregationTests(TestCase):

    def test_segment_miles_by_risk(self):
        checkpoints = [{'mile': 0, 'risk_level': 1}, {'mile': 50, 'risk_level': 3}, {'mile': 100, 'risk_level': 5}]
        m = risk_engine.aggregate_route_metrics(checkpoints)
        self.assertEqual(m['high_miles'], 50.0)
        self.assertEqual(m['no_travel_miles'], 50.0)
        self.assertEqual(m['severe_miles'], 0.0)
        self.assertAlmostEqual(m['average_risk_score'], 3.0)

class RecommenderTests(TestCase):

    def test_priority_order(self):
        routes = [{'route_id': 'A', 'metrics': {'no_travel_miles': 10, 'severe_miles': 0, 'high_miles': 0, 'average_risk_score': 2.0}, 'duration_seconds': 3600}, {'route_id': 'B', 'metrics': {'no_travel_miles': 0, 'severe_miles': 40, 'high_miles': 10, 'average_risk_score': 3.0}, 'duration_seconds': 3000}, {'route_id': 'C', 'metrics': {'no_travel_miles': 0, 'severe_miles': 5, 'high_miles': 20, 'average_risk_score': 2.5}, 'duration_seconds': 4000}]
        ranked = recommender.rank_and_recommend(routes)
        self.assertEqual(ranked[0]['route_id'], 'C')
        self.assertTrue(ranked[0]['is_recommended'])
        self.assertTrue(ranked[0]['recommendation_reason'])
        self.assertFalse(ranked[2]['is_recommended'])