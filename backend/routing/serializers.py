"""
Request validation (Blueprint Step 2).

Invalid input is rejected HERE, before we call any external API.
This protects us from wasted API calls and confusing errors later.
"""
from rest_framework import serializers

# The sampling interval (in miles) between weather checkpoints.
INTERVAL_CHOICES = (10, 25, 50)


class AnalyzeRoutesSerializer(serializers.Serializer):
    origin = serializers.CharField(required=True)
    destination = serializers.CharField(required=True)
    # ISO-8601 timestamp, e.g. "2025-07-04T08:00:00Z"
    departure_time = serializers.DateTimeField(required=True)
    # Truck + cargo weight in pounds (lbs).
    load_weight = serializers.FloatField(min_value=0, required=True)
    # How often (in miles) we stop and check the weather.
    interval_miles = serializers.ChoiceField(
        choices=[str(c) for c in INTERVAL_CHOICES],
        default="25",
    )

    def validate_load_weight(self, value):
        if value > 200000:  # sanity cap: no real truck combination is this heavy
            raise serializers.ValidationError(
                "load_weight looks unrealistic (max 200000 lbs)."
            )
        return value
