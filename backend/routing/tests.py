from datetime import datetime, timezone
from unittest.mock import patch
from django.test import TestCase
from django.test import override_settings
from rest_framework.test import APIRequestFactory
from .services import risk_engine, sampler, recommender
from .services.geocoding import GeocodingConfigurationError, suggest_cities
from .views import CityAutocompleteView


class CityAutocompleteTests(TestCase):

    @patch("routing.views.geocoding.suggest_cities", return_value=["Springfield"])
    def test_api_returns_city_name_suggestions(self, suggest):
        request = APIRequestFactory().get("/api/routing/autocomplete/", {"q": "Spring"})
        response = CityAutocompleteView.as_view()(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"suggestions": ["Springfield"]})
        suggest.assert_called_once_with("Spring")

    @override_settings(OPENROUTESERVICE_API_KEY="test-key")
    @patch("routing.services.geocoding.requests.get")
    def test_only_city_layers_and_names_are_returned(self, get):
        get.return_value.json.return_value = {
            "features": [
                {"properties": {"layer": "locality", "name": "Springfield"}},
                {"properties": {"layer": "localadmin", "name": "Springfield"}},
                {"properties": {"layer": "country", "name": "United States"}},
                {"properties": {"layer": "street", "name": "Main Street"}},
                {"properties": {"layer": "locality", "name": "  "}},
            ]
        }

        self.assertEqual(suggest_cities("Spring"), ["Springfield"])
        get.assert_called_once()
        self.assertEqual(get.call_args.kwargs["headers"], {"Authorization": "test-key"})

    @override_settings(OPENROUTESERVICE_API_KEY="")
    def test_missing_api_key_is_reported(self):
        with self.assertRaises(GeocodingConfigurationError):
            suggest_cities("Spring")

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
        self.assertEqual(risk_engine.classify_base_weather(0, 1.01, 0), 5)

    def test_snow_levels(self):
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 0.49), 1)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 0.5), 2)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 1.0), 3)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 2.0), 4)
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