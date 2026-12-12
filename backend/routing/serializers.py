from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

INTERVALS = (10, 25, 50)


class AnalyzeRoutesSerializer(serializers.Serializer):
    origin = serializers.CharField()
    destination = serializers.CharField()
    departure_time = serializers.DateTimeField()
    load_weight = serializers.FloatField(min_value=0)
    compare_departures = serializers.BooleanField(default=False)
    interval_miles = serializers.ChoiceField(
        choices=[str(i) for i in INTERVALS], default="25"
    )

    def validate_load_weight(self, value):
        if value > 200000:
            raise serializers.ValidationError("Load weight looks unrealistic (max 200000 lbs).")
        return value

    def validate(self, attrs):
        if attrs["compare_departures"] and attrs["departure_time"] > timezone.now() + timedelta(days=8, hours=-6):
            raise serializers.ValidationError({
                "departure_time": "Departure must leave room for the +3h and +6h forecast comparisons."
            })
        return attrs


class CityAutocompleteSerializer(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=100, trim_whitespace=True)

