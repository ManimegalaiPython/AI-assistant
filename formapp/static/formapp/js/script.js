/**
 * AI Form Assistant — script.js
 * Handles:
 *   1. Real-time JavaScript validation
 *   2. AI suggestion calls (on blur for each field)
 *   3. Progress tracking
 *   4. Form submission via fetch API
 */

// ─── State ───────────────────────────────────────────────────────────────────
const state = {
  aiEnabled: true,
  suggestions: {},       // stores last AI suggestion per field
  validFields: new Set(),
  debounceTimers: {},
};

const AI_FIELDS = ['full_name', 'email', 'phone', 'address', 'city', 'occupation', 'bio'];
const ALL_REQUIRED = ['full_name', 'email', 'phone', 'date_of_birth', 'address', 'city', 'occupation', 'bio'];

// ─── Validators ──────────────────────────────────────────────────────────────
const validators = {
  full_name(v) {
    const parts = v.trim().split(/\s+/);
    if (!v.trim()) return 'Please enter your full name.';
    if (parts.length < 2) return 'Include both first and last name.';
    if (/[0-9@#$%^&*]/.test(v)) return 'Name should not contain numbers or special characters.';
    return null;
  },
  email(v) {
    if (!v.trim()) return 'Email is required.';
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!re.test(v)) return 'Enter a valid email address (e.g. name@domain.com).';
    return null;
  },
  phone(v) {
    const digits = v.replace(/\D/g, '');
    if (!v.trim()) return 'Phone number is required.';
    if (digits.length < 10) return 'Enter at least 10 digits.';
    if (digits.length > 15) return 'Phone number is too long.';
    return null;
  },
  date_of_birth(v) {
    if (!v) return 'Date of birth is required.';
    const dob = new Date(v);
    const today = new Date();
    const age = (today - dob) / (1000 * 60 * 60 * 24 * 365.25);
    if (age < 5) return 'Please enter a valid date of birth.';
    if (age > 120) return 'Date of birth seems incorrect.';
    return null;
  },
  address(v) {
    if (!v.trim()) return 'Address is required.';
    if (v.trim().length < 8) return 'Please enter a complete address.';
    return null;
  },
  city(v) {
    if (!v.trim()) return 'City is required.';
    if (/\d/.test(v)) return 'City name should not contain numbers.';
    return null;
  },
  occupation(v) {
    if (!v.trim()) return 'Occupation is required.';
    if (v.trim().length < 3) return 'Please enter a more descriptive occupation.';
    return null;
  },
  bio(v) {
    if (!v.trim()) return 'Please write a short bio.';
    if (v.trim().length < 20) return 'Bio should be at least 20 characters.';
    if (v.trim().length > 500) return 'Bio should not exceed 500 characters.';
    return null;
  },
};

// ─── UI Helpers ──────────────────────────────────────────────────────────────
function getCsrfToken() {
  const el = document.querySelector('[name=csrfmiddlewaretoken]');
  return el ? el.value : '';
}

function showError(fieldId, message) {
  const el = document.getElementById(fieldId + '_error');
  const input = document.getElementById(fieldId);
  if (el) { el.textContent = message; el.classList.add('show'); }
  if (input) {
    input.classList.remove('is-valid');
    input.classList.add('is-invalid');
  }
  setStatusIcon(fieldId, 'invalid');
}

function clearError(fieldId) {
  const el = document.getElementById(fieldId + '_error');
  const input = document.getElementById(fieldId);
  if (el) el.classList.remove('show');
  if (input) {
    input.classList.remove('is-invalid');
    input.classList.add('is-valid');
  }
  setStatusIcon(fieldId, 'valid');
}

function setStatusIcon(fieldId, state) {
  const icon = document.getElementById(fieldId + '_icon');
  if (!icon) return;
  icon.classList.remove('valid', 'invalid');
  icon.className = `bi field-status-icon ${state === 'valid' ? 'bi-check-circle-fill valid' : 'bi-exclamation-circle-fill invalid'}`;
}

function showAISuggestion(fieldId, text) {
  const box = document.getElementById(fieldId + '_suggestion');
  if (!box) return;
  box.querySelector('.ai-text').textContent = text;
  box.classList.add('show');
  state.suggestions[fieldId] = text;
}

function hideAISuggestion(fieldId) {
  const box = document.getElementById(fieldId + '_suggestion');
  if (box) box.classList.remove('show');
}

function showAILoading(fieldId) {
  const el = document.getElementById(fieldId + '_loading');
  if (el) el.classList.add('show');
}

function hideAILoading(fieldId) {
  const el = document.getElementById(fieldId + '_loading');
  if (el) el.classList.remove('show');
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toastMsg');
  const text = document.getElementById('toastText');
  text.textContent = message;
  toast.classList.toggle('error', isError);
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 4000);
}

function updateProgress() {
  const total = ALL_REQUIRED.length;
  const done = state.validFields.size;
  const pct = Math.round((done / total) * 100);
  document.getElementById('progressBar').style.width = pct + '%';

  ALL_REQUIRED.forEach(field => {
    const step = document.getElementById('step_' + field);
    if (step) step.classList.toggle('done', state.validFields.has(field));
  });
}

// ─── AI Suggestion Fetch ──────────────────────────────────────────────────────
async function fetchAISuggestion(fieldId, value) {
  if (!state.aiEnabled || !value.trim()) return;

  showAILoading(fieldId);
  hideAISuggestion(fieldId);

  // Collect all field values for context
  const allFields = {};
  ALL_REQUIRED.forEach(f => {
    const el = document.getElementById(f);
    if (el) allFields[f] = el.value;
  });

  try {
    const res = await fetch('/ai-suggest/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCsrfToken(),
      },
      body: JSON.stringify({ field: fieldId, value, all_fields: allFields }),
    });

    const data = await res.json();
    hideAILoading(fieldId);

    if (data.suggestion) {
      showAISuggestion(fieldId, data.suggestion);
    }
  } catch (err) {
    hideAILoading(fieldId);
    console.warn('AI suggestion failed:', err);
  }
}

// ─── Validate Single Field ────────────────────────────────────────────────────
function validateField(fieldId) {
  const input = document.getElementById(fieldId);
  if (!input) return false;

  const value = input.value;
  const validator = validators[fieldId];
  if (!validator) return true;

  const error = validator(value);

  if (error) {
    showError(fieldId, error);
    state.validFields.delete(fieldId);
    updateProgress();
    return false;
  } else {
    clearError(fieldId);
    state.validFields.add(fieldId);
    updateProgress();
    return true;
  }
}

// ─── Wire Up Fields ───────────────────────────────────────────────────────────
function setupField(fieldId) {
  const input = document.getElementById(fieldId);
  if (!input) return;

  // Inline validation on input (after first interaction)
  let touched = false;
  input.addEventListener('input', () => {
    if (touched) validateField(fieldId);

    // Bio char counter
    if (fieldId === 'bio') {
      const count = input.value.length;
      const counter = document.getElementById('bioCharCount');
      if (counter) counter.textContent = `${count} / 500 characters`;
    }
  });

  // AI suggestion + validation on blur
  input.addEventListener('blur', () => {
    touched = true;
    const valid = validateField(fieldId);

    if (AI_FIELDS.includes(fieldId) && input.value.trim().length > 2) {
      // Debounce AI calls slightly
      clearTimeout(state.debounceTimers[fieldId]);
      state.debounceTimers[fieldId] = setTimeout(() => {
        fetchAISuggestion(fieldId, input.value);
      }, 300);
    }
  });
}

// ─── Form Submission ──────────────────────────────────────────────────────────
async function handleSubmit(e) {
  e.preventDefault();

  // Validate all fields
  let allValid = true;
  ALL_REQUIRED.forEach(fieldId => {
    const ok = validateField(fieldId);
    if (!ok) allValid = false;
  });

  if (!allValid) {
    showToast('Please fix the highlighted errors before submitting.', true);
    // Scroll to first error
    const firstError = document.querySelector('.form-control.is-invalid');
    if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  // Collect data
  const formData = {};
  ALL_REQUIRED.forEach(f => {
    const el = document.getElementById(f);
    if (el) formData[f] = el.value;
  });

  // Attach all AI suggestions as a combined string
  const suggestionsSummary = Object.entries(state.suggestions)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
  formData.ai_suggestions = suggestionsSummary;

  // Show loading state
  const btn = document.getElementById('submitBtn');
  btn.classList.add('loading');
  btn.disabled = true;

  try {
    const res = await fetch('/submit/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCsrfToken(),
      },
      body: JSON.stringify(formData),
    });

    const data = await res.json();

    if (data.success) {
      showToast('✅ Form submitted successfully!');
      setTimeout(() => {
        window.location.href = '/success/';
      }, 1200);
    } else {
      showToast(data.message || 'Submission failed. Please try again.', true);
      btn.classList.remove('loading');
      btn.disabled = false;
    }
  } catch (err) {
    showToast('Network error. Please check your connection.', true);
    btn.classList.remove('loading');
    btn.disabled = false;
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {

  // Set max date for DOB (today)
  const dobInput = document.getElementById('date_of_birth');
  if (dobInput) dobInput.max = new Date().toISOString().split('T')[0];

  // Setup all fields
  ALL_REQUIRED.forEach(setupField);

  // AI toggle
  const toggle = document.getElementById('aiToggle');
  if (toggle) {
    toggle.addEventListener('change', () => {
      state.aiEnabled = toggle.checked;
      if (!state.aiEnabled) {
        AI_FIELDS.forEach(f => {
          hideAISuggestion(f);
          hideAILoading(f);
        });
      }
    });
  }

  // Form submit
  const form = document.getElementById('aiForm');
  if (form) form.addEventListener('submit', handleSubmit);

  console.log('🤖 AI Form Assistant initialized');
});
