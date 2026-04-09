from django.db import models

class FormSubmission(models.Model):
    """Model to store form submissions."""
    full_name = models.CharField(max_length=200)
    email = models.EmailField()
    phone = models.CharField(max_length=20)
    date_of_birth = models.DateField()
    address = models.TextField()
    city = models.CharField(max_length=100)
    occupation = models.CharField(max_length=100)
    bio = models.TextField()
    ai_suggestions = models.TextField(blank=True, null=True)
    submitted_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.full_name} - {self.email} ({self.submitted_at.strftime('%Y-%m-%d')})"

    class Meta:
        ordering = ['-submitted_at']
        verbose_name = 'Form Submission'
        verbose_name_plural = 'Form Submissions'
