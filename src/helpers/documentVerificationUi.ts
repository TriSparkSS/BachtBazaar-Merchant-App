export type VerificationDocumentKind =
  | 'aadhaar'
  | 'pan'
  | 'gst'
  | 'trade_license'
  | 'udyam'
  | 'fssai'
  | 'shop_registration';

export type VerificationUiStatus = 'verifying' | 'success' | 'failure';

export type VerificationDetailRow = {
  label: string;
  value: string;
};

export const DOCUMENT_KIND_LABELS: Record<VerificationDocumentKind, string> = {
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card',
  gst: 'GST Certificate',
  trade_license: 'Trade License',
  udyam: 'Udyam Certificate',
  fssai: 'FSSAI License',
  shop_registration: 'Shop Registration',
};

export const resolveVerificationDocumentKind = (
  value?: string | null,
): VerificationDocumentKind | null => {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ');

  if (!normalized) {
    return null;
  }
  if (normalized.includes('aadhaar') || normalized.includes('aadhar')) {
    return 'aadhaar';
  }
  if (normalized === 'pan' || normalized.includes('pan card')) {
    return 'pan';
  }
  if (normalized.includes('gst')) {
    return 'gst';
  }
  if (normalized.includes('trade')) {
    return 'trade_license';
  }
  if (normalized.includes('udyam') || normalized.includes('udhyam')) {
    return 'udyam';
  }
  if (normalized.includes('fssai')) {
    return 'fssai';
  }
  if (normalized.includes('shop')) {
    return 'shop_registration';
  }
  return null;
};

export const maskDocumentNumber = (value?: string | null): string => {
  const raw = String(value || '').trim();
  if (!raw) {
    return '';
  }
  if (raw.length <= 4) {
    return raw;
  }
  return `${'X'.repeat(Math.max(raw.length - 4, 0))}${raw.slice(-4)}`;
};

export const verifyingLabel = (kind: VerificationDocumentKind): string =>
  `Verifying your ${DOCUMENT_KIND_LABELS[kind]}...`;
