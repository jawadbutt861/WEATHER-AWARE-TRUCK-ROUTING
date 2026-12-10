from rest_framework import serializers
INTERVAL_CHOICES = (10, 25, 50)

class AnalyzeRoutesSerializer(serializers.Serializer):
    origin = serializers.CharField(required=True)
    destination = serializers.CharField(required=True)
    departure_time = serializers.DateTimeField(required=True)
    load_weight = serializers.FloatField(min_value=0, required=True)
    interval_miles = serializers.ChoiceField(choices=[str(c) for c in INTERVAL_CHOICES], default='25')

    def validate_load_weight(self, value):
        if value > 200000:
            raise serializers.ValidationError('load_weight looks unrealistic (max 200000 lbs).')
        return value