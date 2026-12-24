/**
 * GlyphBill Input & Business-Rule Validation Engine
 * Every billing, customer, catalog, measurement, and admin form uses these shared rules.
 */

export function sanitizeDigits(raw: string, maxLen = 10): string {
  return raw.replace(/\D/g, '').slice(0, maxLen);
}

export function sanitizeMoneyInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 1) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
}

export function blockInvalidNumberKeys(e: React.KeyboardEvent<HTMLInputElement>, allowDecimal = true) {
  const blocked = allowDecimal ? ['e', 'E', '+', '-'] : ['e', 'E', '+', '-', '.'];
  if (blocked.includes(e.key)) {
    e.preventDefault();
  }
}

export function validatePersonName(name: string, fieldLabel = 'Name'): string | null {
  const v = name.trim();
  if (!v) return `${fieldLabel} is required.`;
  if (v.length < 2) return `${fieldLabel} must be at least 2 characters.`;
  if (v.length > 80) return `${fieldLabel} must be under 80 characters.`;
  if (!/[A-Za-z]/.test(v)) return `${fieldLabel} must contain letters.`;
  if (!/^[A-Za-z][A-Za-z\s.'-]*$/.test(v)) {
    return `${fieldLabel} can only contain letters, spaces, dots, hyphens, or apostrophes.`;
  }
  return null;
}

export function validateMobile(mobile: string, required = false): string | null {
  const digits = mobile.replace(/\D/g, '');
  if (!digits) {
    return required ? '10-digit mobile number is required.' : null;
  }
  // Support 10-digit Indian mobile numbers (or 12 digits prefixed with 91)
  const normalized = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (normalized.length !== 10) return 'Mobile number must be exactly 10 digits.';
  if (!/^[6-9]\d{9}$/.test(normalized)) return 'Enter a valid 10-digit Indian mobile number (starts with 6–9).';
  if (/^(\d)\1{9}$/.test(normalized)) return 'Mobile number cannot be all identical digits.';
  return null;
}

export function validateEmail(email: string, required = false): string | null {
  const v = email.trim();
  if (!v) return required ? 'Email address is required.' : null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Enter a valid email address (e.g. name@domain.com).';
  return null;
}

export function validateAge(age: number | string | null | undefined): string | null {
  if (age === null || age === undefined || String(age).trim() === '') return null;
  const n = Number(age);
  if (!Number.isInteger(n) || n < 1 || n > 120) return 'Age must be a whole number between 1 and 120.';
  return null;
}

export function validateUpiId(upi: string): string | null {
  const v = upi.trim();
  if (!v) return null;
  if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(v)) {
    return 'Enter a valid UPI ID (e.g. shopname@okaxis or 8072147037@upi).';
  }
  return null;
}

export function validateGstin(gstin: string): string | null {
  const v = gstin.trim().toUpperCase();
  if (!v) return null;
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) {
    return 'Enter a valid 15-character GSTIN (e.g. 33ABCDE1234F1Z5).';
  }
  return null;
}

export function validateMoney(amount: number, opts?: { min?: number; max?: number; label?: string }): string | null {
  const label = opts?.label || 'Amount';
  const min = opts?.min ?? 0;
  const max = opts?.max ?? 10000000;
  if (!Number.isFinite(amount)) return `${label} must be a valid number.`;
  if (amount < min) return `${label} cannot be less than ${min}.`;
  if (amount > max) return `${label} exceeds maximum limit.`;
  return null;
}

export function validateQuantity(qty: number, wholeOnly = false): string | null {
  if (!Number.isFinite(qty) || qty <= 0) return 'Quantity must be greater than 0.';
  if (wholeOnly && !Number.isInteger(qty)) return 'Quantity must be a whole number.';
  if (qty > 9999) return 'Quantity cannot exceed 9,999.';
  return null;
}

export function validateMeasurementValue(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  // Allow numbers like 14, 14.5, 14.25, or tailoring fractions like "14 1/2" or "14.5"
  if (!/^\d{1,3}(\.\d{1,2})?(\s+\d\/\d)?$/.test(v)) {
    return 'Use numeric inches (e.g. 14, 14.5, or 14 1/2).';
  }
  const lead = parseFloat(v);
  if (lead <= 0 || lead > 120) return 'Measurement must be between 0.5 and 120.';
  return null;
}

export function validatePrefix(prefix: string): string | null {
  const v = prefix.trim().toUpperCase();
  if (!v) return null;
  if (!/^[A-Z0-9]{1,6}$/.test(v)) return 'Prefix must be 1–6 uppercase letters or digits (e.g. BL, CH).';
  return null;
}

export function validateDueDate(dueDate: string | null | undefined, billDate: string): string | null {
  if (!dueDate) return null;
  if (dueDate < billDate) return 'Due date cannot be earlier than the bill date.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) return 'Password must be at least 6 characters.';
  if (password.length > 72) return 'Password must be under 72 characters.';
  return null;
}

export function validateBusinessName(name: string): string | null {
  const v = name.trim();
  if (!v) return 'Business name is required.';
  if (v.length < 2) return 'Business name must be at least 2 characters.';
  if (v.length > 100) return 'Business name must be under 100 characters.';
  return null;
}

export function validatePercent(val: number, max = 100, label = 'Percentage'): string | null {
  if (!Number.isFinite(val)) return `${label} must be a valid number.`;
  if (val < 0 || val > max) return `${label} must be between 0 and ${max}%.`;
  return null;
}

export function validateDateRange(fromDate: string, toDate: string): string | null {
  if (fromDate && toDate && fromDate > toDate) {
    return '"From" date cannot be later than "To" date.';
  }
  return null;
}
