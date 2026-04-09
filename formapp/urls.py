from django.urls import path
from . import views

urlpatterns = [
    path('', views.form_view, name='form'),
    path('submit/', views.submit_form, name='submit_form'),
    path('ai-suggest/', views.ai_suggest, name='ai_suggest'),
    path('success/', views.success_view, name='success'),
]
