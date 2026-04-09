from django.contrib import admin
from .models import FormSubmission


@admin.register(FormSubmission)
class FormSubmissionAdmin(admin.ModelAdmin):
    list_display = ['full_name', 'email', 'city', 'occupation', 'submitted_at']
    list_filter = ['city', 'submitted_at']
    search_fields = ['full_name', 'email', 'city']
    readonly_fields = ['submitted_at']
    fieldsets = (
        ('Personal Info', {
            'fields': ('full_name', 'email', 'phone', 'date_of_birth')
        }),
        ('Location', {
            'fields': ('address', 'city')
        }),
        ('Professional', {
            'fields': ('occupation', 'bio')
        }),
        ('AI Data', {
            'fields': ('ai_suggestions', 'submitted_at'),
            'classes': ('collapse',)
        }),
    )
