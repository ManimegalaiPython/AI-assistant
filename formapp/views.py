import json
import urllib.request
import urllib.error
from django.shortcuts import render
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.conf import settings
from .models import FormSubmission


def form_view(request):
    """Render the main form page."""
    submissions = FormSubmission.objects.all()[:5]
    return render(request, 'formapp/form.html', {'submissions': submissions})


def success_view(request):
    """Render the success page after form submission."""
    return render(request, 'formapp/success.html')


@csrf_exempt
def submit_form(request):
    """Handle form submission and save to database."""
    if request.method == 'POST':
        try:
            data = json.loads(request.body)

            submission = FormSubmission.objects.create(
                full_name=data.get('full_name', ''),
                email=data.get('email', ''),
                phone=data.get('phone', ''),
                date_of_birth=data.get('date_of_birth', ''),
                address=data.get('address', ''),
                city=data.get('city', ''),
                occupation=data.get('occupation', ''),
                bio=data.get('bio', ''),
                ai_suggestions=data.get('ai_suggestions', ''),
            )

            return JsonResponse({
                'success': True,
                'message': 'Form submitted successfully!',
                'id': submission.id
            })

        except Exception as e:
            return JsonResponse({
                'success': False,
                'message': f'Error saving form: {str(e)}'
            }, status=400)

    return JsonResponse({'error': 'Method not allowed'}, status=405)


@csrf_exempt
def ai_suggest(request):
    """
    Call Anthropic API to get AI suggestions for form fields.
    Receives partial form data and returns improvement suggestions.
    """
    if request.method != 'POST':
        return JsonResponse({'error': 'Method not allowed'}, status=405)

    try:
        data = json.loads(request.body)
        field_name = data.get('field', '')
        field_value = data.get('value', '')
        all_fields = data.get('all_fields', {})

        # Build a context-aware prompt
        prompt = build_suggestion_prompt(field_name, field_value, all_fields)

        api_key = settings.ANTHROPIC_API_KEY

        if not api_key:
            # Return demo suggestions if no API key set
            suggestion = get_demo_suggestion(field_name, field_value)
            return JsonResponse({'suggestion': suggestion, 'demo_mode': True})

        # Call Anthropic API
        suggestion = call_anthropic_api(prompt, api_key)
        return JsonResponse({'suggestion': suggestion, 'demo_mode': False})

    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)


def build_suggestion_prompt(field_name, field_value, all_fields):
    """Build a prompt for the AI based on the field being validated."""
    field_labels = {
        'full_name': 'Full Name',
        'email': 'Email Address',
        'phone': 'Phone Number',
        'date_of_birth': 'Date of Birth',
        'address': 'Street Address',
        'city': 'City',
        'occupation': 'Occupation',
        'bio': 'Personal Bio',
    }

    label = field_labels.get(field_name, field_name)
    context = ""
    if all_fields.get('full_name'):
        context = f"The user's name is {all_fields['full_name']}. "

    prompts = {
        'full_name': f"The user entered '{field_value}' as their full name. Check if it looks like a real name (has first and last name, no numbers/special chars). Give a short, friendly 1-sentence suggestion to improve it if needed, or confirm it looks good. Be concise.",
        'email': f"{context}The user entered '{field_value}' as their email. Check format, common typos (gmial→gmail, yaho→yahoo, etc.), and if it looks professional. Give a 1-sentence tip. Be concise.",
        'phone': f"{context}The user entered '{field_value}' as their phone number. Check if it has enough digits and suggest proper formatting (e.g., +91-XXXXX-XXXXX for India). Give a 1-sentence tip. Be concise.",
        'address': f"{context}The user entered '{field_value}' as their address. Check if it includes house number, street name. Give a 1-sentence formatting tip. Be concise.",
        'city': f"{context}The user entered '{field_value}' as their city. Just confirm it looks valid or suggest proper capitalization. 1 sentence max.",
        'occupation': f"{context}The user entered '{field_value}' as their occupation. Suggest a more specific or professional way to phrase it if needed. 1 sentence max.",
        'bio': f"{context}The user wrote this bio: '{field_value[:200]}'. Give 1-2 sentences of friendly feedback on clarity, length, or tone. Be encouraging.",
    }

    return prompts.get(field_name,
        f"The user entered '{field_value}' for the '{label}' field. Give a brief 1-sentence suggestion to improve it.")


def call_anthropic_api(prompt, api_key):
    """Make a direct HTTP call to the Anthropic API."""
    url = "https://api.anthropic.com/v1/messages"

    payload = json.dumps({
        "model": "claude-haiku-4-5-20251001",
        "max_tokens": 150,
        "messages": [
            {
                "role": "user",
                "content": prompt
            }
        ],
        "system": "You are a helpful form assistant. Give brief, friendly, actionable suggestions to help users fill forms correctly. Keep responses under 2 sentences. Never be harsh."
    }).encode('utf-8')

    req = urllib.request.Request(url, data=payload, method='POST')
    req.add_header('Content-Type', 'application/json')
    req.add_header('x-api-key', api_key)
    req.add_header('anthropic-version', '2023-06-01')

    with urllib.request.urlopen(req, timeout=10) as response:
        result = json.loads(response.read().decode('utf-8'))
        return result['content'][0]['text']


def get_demo_suggestion(field_name, field_value):
    """Return demo suggestions when no API key is configured."""
    demos = {
        'full_name': f"✅ '{field_value}' looks good! Make sure to include both first and last name for official documents.",
        'email': f"💡 Double-check '{field_value}' for typos — common mistakes include 'gmial' for 'gmail' or missing the domain extension.",
        'phone': f"📱 Format your number as +91-XXXXX-XXXXX for Indian numbers. Ensure it has 10 digits after the country code.",
        'address': f"🏠 Include your flat/house number, street name, and landmark to make your address complete and deliverable.",
        'city': f"✅ '{field_value}' looks good! Make sure the spelling matches your official ID documents.",
        'occupation': f"💼 Consider being more specific — e.g., 'Software Engineer at Tech Company' instead of just 'Engineer'.",
        'bio': f"✍️ Great start! A strong bio includes your background, key skills, and what makes you unique — aim for 3-5 sentences.",
    }
    return demos.get(field_name, f"✅ '{field_value}' — looks reasonable! Review it once before submitting.")
