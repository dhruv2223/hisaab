import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api.js';

const GENERIC_ERROR = 'Something went wrong. Please try again.';

/**
 * Splits a failed submit into errors under fields and one message for the form.
 * VALIDATION_ERROR details whose path names a field go under that field; every
 * other error (EMAIL_TAKEN, INVALID_CREDENTIALS, RATE_LIMITED, NETWORK_ERROR...)
 * becomes the form message.
 */
function mapSubmitError(err, fields, labels) {
  if (!(err instanceof ApiError)) {
    return { fieldErrors: {}, formError: GENERIC_ERROR };
  }

  const fieldErrors = {};
  let unmatched = false;
  if (err.code === 'VALIDATION_ERROR' && err.details.length) {
    for (const { path, message } of err.details) {
      if (fields.includes(path)) {
        // The server says "must be at least 8 characters"; prefix the field's label.
        fieldErrors[path] ??= `${labels[path]} ${message}`;
      } else {
        unmatched = true;
      }
    }
  }

  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  const formError = hasFieldErrors && !unmatched ? null : err.message || GENERIC_ERROR;
  return { fieldErrors, formError };
}

/**
 * Form state shared by the log-in and register pages.
 *
 * Errors show for a field once it has been blurred, and for every field after a
 * submit. A submit with client-side errors never calls the API. After a failed
 * submit, focus moves to the first field (in `fields` order) that has an error.
 */
export function useAuthForm({ formId, fields, labels, validate }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f, ''])));
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // A new object per failed submit, so focusing the same field twice still runs.
  const [focusTarget, setFocusTarget] = useState(null);

  const fieldId = (name) => `${formId}-${name}`;

  useEffect(() => {
    if (focusTarget) {
      document.getElementById(`${formId}-${focusTarget.field}`)?.focus();
    }
  }, [focusTarget, formId]);

  const clientErrors = validate(values);
  const errorFor = (name) =>
    serverErrors[name] ?? (touched[name] || submitted ? clientErrors[name] : undefined);

  function field(name) {
    return {
      id: fieldId(name),
      name,
      value: values[name],
      error: errorFor(name),
      onChange: (event) => {
        const { value } = event.target;
        setValues((prev) => ({ ...prev, [name]: value }));
        setServerErrors((prev) => {
          if (!(name in prev)) return prev;
          const next = { ...prev };
          delete next[name];
          return next;
        });
      },
      onBlur: () => setTouched((prev) => (prev[name] ? prev : { ...prev, [name]: true })),
    };
  }

  function handleSubmit(action) {
    return async (event) => {
      event.preventDefault();
      if (isSubmitting) return;

      setSubmitted(true);
      setFormError(null);
      setServerErrors({});

      const errors = validate(values);
      const firstInvalid = fields.find((f) => errors[f]);
      if (firstInvalid) {
        setFocusTarget({ field: firstInvalid });
        return;
      }

      setIsSubmitting(true);
      try {
        await action(values);
        // On success the page is about to redirect: leave the button busy, so it
        // can't flicker back on and send a second request.
      } catch (err) {
        const mapped = mapSubmitError(err, fields, labels);
        setServerErrors(mapped.fieldErrors);
        setFormError(mapped.formError);
        setIsSubmitting(false);
        // The busy button was disabled, which drops focus to <body>. Bring it back
        // to the first invalid field, or the first field for a form-level error.
        const first = fields.find((f) => mapped.fieldErrors[f]) ?? fields[0];
        setFocusTarget({ field: first });
      }
    };
  }

  return { field, handleSubmit, formError, isSubmitting };
}
