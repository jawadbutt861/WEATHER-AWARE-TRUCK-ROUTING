"""
Unit tests for the risk engine, sampler, and recommendation logic.
Run with:  python manage.py test
"""
from datetime import datetime, timezone

from django.test import TestCase

from .services import risk_engine, sampler, recommender


class BaseWeatherClassificationTests(TestCase):
    def test_low_when_calm(self):
        self.assertEqual(
            risk_engine.classify_base_weather(10, 0.01, 0.0), risk_engine.LOW
        )

    def test_wind_levels(self):
        self.assertEqual(risk_engine.classify_base_weather(24.9, 0, 0), 1)
        self.assertEqual(risk_engine.classify_base_weather(25, 0, 0), 2)
        self.assertEqual(risk_engine.classify_base_weather(35, 0, 0), 3)
        self.assertEqual(risk_engine.classify_base_weather(45, 0, 0), 4)
        self.assertEqual(risk_engine.classify_base_weather(55, 0, 0), 5)

    def test_rain_levels(self):
        self.assertEqual(risk_engine.classify_base_weather(0, 0.09, 0), 1)
        self.assertEqual(risk_engine.classify_base_weather(0, 0.10, 0), 2)
        self.assertEqual(risk_engine.classify_base_weather(0, 0.25, 0), 3)
        self.assertEqual(risk_engine.classify_base_weather(0, 0.50, 0), 4)
        self.assertEqual(risk_engine.classify_base_weather(0, 1.01, 0), 5)

    def test_snow_levels(self):
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 0.49), 1)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 0.5), 2)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 1.0), 3)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 2.0), 4)
        self.assertEqual(risk_engine.classify_base_weather(0, 0, 3.1), 5)

    def test_worst_condition_wins(self):
        # Wind=low, rain=moderate, snow=severe -> severe.
        self.assertEqual(
            risk_engine.classify_base_weather(10, 0.15, 2.5), 4
        )


class LoadRuleTests(TestCase):
    """The exact edge cases from the verification checklist."""

    def test_48mph_25000lbs_is_severe(self):
        base = risk_engine.classify_base_weather(48, 0, 0)  # severe
        result = risk_engine.apply_load_rules(base, 48, 25000)
        self.assertEqual(result["risk_level"], 4)

    def test_48mph_35000lbs_is_no_travel(self):
        base = risk_engine.classify_base_weather(48, 0, 0)  # severe
        result = risk_engine.apply_load_rules(base, 48, 35000)
        self.assertEqual(result["risk_level"], 5)
        self.assertTrue(result["load_escalated"])

    def test_38mph_35000lbs_is_high(self):
        base = risk_engine.classify_base_weather(38, 0, 0)  # high
        result = risk_engine.apply_load_rules(base, 38, 35000)
        self.assertEqual(result["risk_level"], 3)

    def test_38mph_45000lbs_is_severe(self):
        base = risk_engine.classify_base_weather(38, 0, 0)  # high
        result = risk_engine.apply_load_rules(base, 38, 45000)
        self.assertEqual(result["risk_level"], 4)
        self.assertTrue(result["load_escalated"])

    def test_60mph_always_no_travel(self):
        base = risk_engine.classify_base_weather(60, 0, 0)  # already 5
        result = risk_engine.apply_load_rules(base, 60, 5000)
        self.assertEqual(result["risk_level"], 5)


class SamplerTests(TestCase):
    def _route(self, miles, seconds):
        # A straight 100-mile line: 1 point per mile, (0,0) -> (100,0).
        geometry = [[0.0, 0.0]]
        # ~1 degree latitude = 69 miles; 100 miles ≈ 1.449 degrees.
        total_deg = miles / 69.0
        for i in range(1, 101):
            geometry.append([total_deg * i / 100, 0.0])
        return {
            "route_id": "A",
            "name": "Route A",
            "distance_miles": miles,
            "duration_seconds": seconds,
            "geometry": geometry,
        }

    def test_intervals_10_25_50(self):
        departure = datetime(2025, 7, 4, 8, 0, tzinfo=timezone.utc)
        for interval, expected_count in [(10, 11), (25, 5), (50, 3)]:
            route = self._route(100, 7200)
            checkpoints = sampler.sample_checkpoints(route, departure, interval)
            miles = [cp["mile"] for cp in checkpoints]
            self.assertEqual(len(checkpoints), expected_count, f"interval={interval}")
            self.assertIn(0.0, miles)
            self.assertIn(100.0, miles)  # destination always included
            # 25-mile interval on a 100-mile route: 0,25,50,75,100
            if interval == 25:
                self.assertEqual(miles, [0.0, 25.0, 50.0, 75.0, 100.0])

    def test_etas_advance_with_miles(self):
        departure = datetime(2025, 7, 4, 8, 0, tzinfo=timezone.utc)
        route = self._route(100, 7200)  # 2 hours for 100 miles
        checkpoints = sampler.sample_checkpoints(route, departure, 25)
        self.assertEqual(checkpoints[0]["eta"], departure)
        last = checkpoints[-1]
        self.assertEqual(last["eta"], departure.replace(hour=10))
        # Halfway checkpoint ETA should be 9:00.
        self.assertEqual(checkpoints[2]["eta"], departure.replace(hour=9))


class AggregationTests(TestCase):
    def test_segment_miles_by_risk(self):
        checkpoints = [
            {"mile": 0, "risk_level": 1},
            {"mile": 50, "risk_level": 3},
            {"mile": 100, "risk_level": 5},
        ]
        m = risk_engine.aggregate_route_metrics(checkpoints)
        # 0-50: max(1,3)=3 -> high 50 mi; 50-100: max(3,5)=5 -> no_travel 50 mi
        self.assertEqual(m["high_miles"], 50.0)
        self.assertEqual(m["no_travel_miles"], 50.0)
        self.assertEqual(m["severe_miles"], 0.0)
        self.assertAlmostEqual(m["average_risk_score"], 3.0)


class RecommenderTests(TestCase):
    def test_priority_order(self):
        routes = [
            {"route_id": "A", "metrics": {"no_travel_miles": 10, "severe_miles": 0,
                "high_miles": 0, "average_risk_score": 2.0}, "duration_seconds": 3600},
            {"route_id": "B", "metrics": {"no_travel_miles": 0, "severe_miles": 40,
                "high_miles": 10, "average_risk_score": 3.0}, "duration_seconds": 3000},
            {"route_id": "C", "metrics": {"no_travel_miles": 0, "severe_miles": 5,
                "high_miles": 20, "average_risk_score": 2.5}, "duration_seconds": 4000},
        ]
        ranked = recommender.rank_and_recommend(routes)
        self.assertEqual(ranked[0]["route_id"], "C")
        self.assertTrue(ranked[0]["is_recommended"])
        self.assertTrue(ranked[0]["recommendation_reason"])
        self.assertFalse(ranked[2]["is_recommended"])
