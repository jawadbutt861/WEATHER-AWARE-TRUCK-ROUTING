from django.urls import path
from . import views

urlpatterns = [
    path('analyze/', views.AnalyzeRoutesView.as_view(), name='analyze-routes'),
    path('autocomplete/', views.CityAutocompleteView.as_view(), name='city-autocomplete'),
]