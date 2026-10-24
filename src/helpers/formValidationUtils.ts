export type FieldCheck = {
  key: string;
  label: string;
  valid: boolean;
  message?: string;
};

export type FieldValidationResult = {
  errors: Record<string, string>;
  missingLabels: string[];
  isValid: boolean;
};

export const validateFieldChecks = (checks: FieldCheck[]): FieldValidationResult => {
  const errors: Record<string, string> = {};
  const missingLabels: string[] = [];

  checks.forEach((check) => {
    if (check.valid) {
      return;
    }
    const label = check.label.trim();
    missingLabels.push(label);
    errors[check.key] = check.message || `${label} is required`;
  });

  return {
    errors,
    missingLabels,
    isValid: missingLabels.length === 0,
  };
};

/** Dialog text listing only fields that failed validation. */
export const formatMissingFieldsAlert = (missingLabels: string[]): string => {
  if (!missingLabels.length) {
    return '';
  }
  return `Please complete: ${missingLabels.join(', ')}.`;
};

export const clearFieldError = (
  errors: Record<string, string>,
  key: string,
): Record<string, string> => {
  if (!errors[key]) {
    return errors;
  }
  const next = { ...errors };
  delete next[key];
  return next;
};

export const FORM_VALIDATION_COLORS = {
  errorBorder: '#EF4444',
  errorText: '#DC2626',
  errorBannerBg: '#FEF2F2',
  errorBannerBorder: '#FECACA',
};
