import { normalizeBusinessDocUiTitle } from './profileDocumentUtils';

export type BusinessDocUploadType = 'GST' | 'PAN' | 'FSSAI' | 'TRADE' | 'SHOP' | 'UDHYAM';

export type BusinessDocVerificationKind = 'gst' | 'pan' | 'fssai' | 'udhyam';

const DOC_TITLE_TO_UPLOAD: Record<string, BusinessDocUploadType> = {
  'GST Certificate': 'GST',
  PAN: 'PAN',
  Udyam: 'UDHYAM',
  Udhyam: 'UDHYAM',
  'FSSAI License': 'FSSAI',
  'Trade License': 'TRADE',
  'Shop Registration': 'SHOP',
};

const DOC_TITLE_TO_VERIFY: Record<string, BusinessDocVerificationKind> = {
  'GST Certificate': 'gst',
  PAN: 'pan',
  Udyam: 'udhyam',
  Udhyam: 'udhyam',
  'FSSAI License': 'fssai',
};

export const resolveBusinessUploadDocumentType = (selectedDocTitle: string): BusinessDocUploadType => {
  const title = normalizeBusinessDocUiTitle(selectedDocTitle);
  return DOC_TITLE_TO_UPLOAD[title] || 'GST';
};

export const getBusinessDocVerificationKind = (selectedDocTitle: string): BusinessDocVerificationKind | null => {
  const title = normalizeBusinessDocUiTitle(selectedDocTitle);
  return DOC_TITLE_TO_VERIFY[title] || null;
};

export const supportsOnlineRegistryVerification = (selectedDocTitle: string): boolean =>
  Boolean(getBusinessDocVerificationKind(selectedDocTitle));

export const isBusinessPanDocSelected = (selectedDocTitle: string): boolean =>
  normalizeBusinessDocUiTitle(selectedDocTitle) === 'PAN';

export const isBusinessUdhyamDocSelected = (selectedDocTitle: string): boolean => {
  const title = normalizeBusinessDocUiTitle(selectedDocTitle);
  return title === 'Udyam' || title === 'Udhyam';
};

export const isPanDobFormatValid = (dob: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(dob.trim());

export const formatPanDobYmd = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const parsePanDobYmd = (dob: string): Date | null => {
  const trimmed = dob.trim();
  if (!isPanDobFormatValid(trimmed)) return null;
  const [year, month, day] = trimmed.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
};

export const verificationKindLabel = (kind: BusinessDocVerificationKind): string => {
  switch (kind) {
    case 'gst':
      return 'GST';
    case 'pan':
      return 'PAN';
    case 'udhyam':
      return 'Udyam';
    case 'fssai':
      return 'FSSAI';
    default:
      return 'document';
  }
};
