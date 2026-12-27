import { toAbsoluteMediaUrl } from './mediaUrl';

export const getDocUploaded = (value: any): boolean =>
  Boolean(
    value?.uploaded ||
      value?.contentType ||
      value?.data ||
      value?.uri ||
      value?.url ||
      (typeof value === 'string' && value.trim().length),
  );

const bytesToBase64 = (bytes: number[]): string => {
  if (!bytes.length) {
    return '';
  }
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  if (typeof globalThis.btoa === 'function') {
    return globalThis.btoa(binary);
  }
  return '';
};

/** Resolve merchant profile image fields (URL, base64 string, or Mongo Buffer). */
export const resolveProfileImageUri = (value: any): string => {
  if (!value) {
    return '';
  }
  if (value?.img && typeof value.img === 'object') {
    const nested = resolveProfileImageUri(value.img);
    if (nested) {
      return nested;
    }
  }
  if (typeof value === 'string') {
    return toAbsoluteMediaUrl(value);
  }
  if (typeof value?.url === 'string') {
    return toAbsoluteMediaUrl(value.url);
  }
  if (typeof value?.uri === 'string') {
    return value.uri;
  }

  const contentType = value.contentType || 'image/jpeg';
  if (typeof value?.data === 'string' && value.data.length > 0) {
    return `data:${contentType};base64,${value.data}`;
  }

  const bufferBytes = value?.data?.data;
  if (value?.data?.type === 'Buffer' && Array.isArray(bufferBytes)) {
    const base64 = bytesToBase64(bufferBytes);
    return base64 ? `data:${contentType};base64,${base64}` : '';
  }

  return '';
};

export type BusinessDocOptionId = 'gst' | 'udhyam' | 'trade' | 'shop' | 'fssai';

export type BusinessDocUiOption = {
  id: BusinessDocOptionId;
  title: string;
  subtitle: string;
  icon: string;
};

export const BUSINESS_DOC_UI_OPTIONS: BusinessDocUiOption[] = [
  { id: 'gst', title: 'GST Certificate', subtitle: 'Max image size 1MB (PDF or JPG)', icon: 'file-document-outline' },
  { id: 'udhyam', title: 'Udyam', subtitle: 'Udyam image for registry verification', icon: 'certificate-outline' },
  { id: 'trade', title: 'Trade License', subtitle: 'Valid till current year', icon: 'file-certificate-outline' },
  { id: 'shop', title: 'Shop Registration', subtitle: 'Gumasta or equivalent', icon: 'storefront-outline' },
  { id: 'fssai', title: 'FSSAI License', subtitle: 'Required for food merchants', icon: 'silverware-variant' },
];

const hasBusinessDocNumber = (value: unknown): boolean =>
  typeof value === 'string' ? value.trim().length > 0 : value != null && String(value).trim().length > 0;

export const isBusinessDocTypeOnProfile = (
  businessDocuments: Record<string, any> | null | undefined,
  docId: BusinessDocOptionId,
): boolean => {
  const business = businessDocuments || {};
  switch (docId) {
    case 'gst':
      return getDocUploaded(business.gstImage) || hasBusinessDocNumber(business.gstNumber);
    case 'udhyam':
      return (
        getDocUploaded(business.udhyamImage) ||
        getDocUploaded(business.udyamImage) ||
        hasBusinessDocNumber(business.udhyamNumber) ||
        hasBusinessDocNumber(business.uamNumber)
      );
    case 'trade':
      return getDocUploaded(business.tradeLicenseImage) || hasBusinessDocNumber(business.tradeLicenseNumber);
    case 'shop':
      return getDocUploaded(business.shopRegistrationImage) || hasBusinessDocNumber(business.shopRegistrationNumber);
    case 'fssai':
      return getDocUploaded(business.fssaiImage) || hasBusinessDocNumber(business.fssaiNumber);
    default:
      return false;
  }
};

export const getMissingBusinessDocOptions = (
  businessDocuments: Record<string, any> | null | undefined,
): BusinessDocUiOption[] =>
  BUSINESS_DOC_UI_OPTIONS.filter((option) => !isBusinessDocTypeOnProfile(businessDocuments, option.id));

export const hasAnyBusinessDocumentOnProfile = (businessDocuments: Record<string, any> | null | undefined): boolean =>
  BUSINESS_DOC_UI_OPTIONS.some((option) => isBusinessDocTypeOnProfile(businessDocuments, option.id));

const UPLOAD_CODE_TO_DOC_TITLE: Record<string, string> = {
  GST: 'GST Certificate',
  PAN: 'PAN',
  UDHYAM: 'Udyam',
  UDYAM: 'Udyam',
  TRADE: 'Trade License',
  SHOP: 'Shop Registration',
  FSSAI: 'FSSAI License',
};

/** Map API/upload codes and legacy draft values to a canonical UI title. */
export const normalizeBusinessDocUiTitle = (value: string | null | undefined): string => {
  const trimmed = (value || '').trim();
  if (!trimmed) {
    return '';
  }
  const byExactTitle = BUSINESS_DOC_UI_OPTIONS.find((option) => option.title === trimmed);
  if (byExactTitle) {
    return byExactTitle.title;
  }
  const lowered = trimmed.toLowerCase();
  const byId = BUSINESS_DOC_UI_OPTIONS.find((option) => option.id === lowered);
  if (byId) {
    return byId.title;
  }
  const byUploadCode = UPLOAD_CODE_TO_DOC_TITLE[trimmed.toUpperCase()];
  if (byUploadCode) {
    return byUploadCode;
  }
  const byCaseInsensitiveTitle = BUSINESS_DOC_UI_OPTIONS.find(
    (option) => option.title.toLowerCase() === lowered,
  );
  return byCaseInsensitiveTitle?.title || trimmed;
};

export const isBusinessDocTitleInOptions = (
  selectedTitle: string,
  options: BusinessDocUiOption[],
): boolean => options.some((option) => option.title === selectedTitle);

/** Prefer current selection when still valid; otherwise first missing doc on profile. */
export const resolveBusinessDocTypeSelection = (
  options: BusinessDocUiOption[],
  currentTitle: string | null | undefined,
): string => {
  if (!options.length) {
    return '';
  }
  const normalized = normalizeBusinessDocUiTitle(currentTitle);
  if (normalized && isBusinessDocTitleInOptions(normalized, options)) {
    return normalized;
  }
  return options[0].title;
};

export const getBusinessDocNumberForType = (
  businessDocuments: Record<string, any> | null | undefined,
  docId: BusinessDocOptionId,
): string => {
  const business = businessDocuments || {};
  switch (docId) {
    case 'gst':
      return String(business.gstNumber ?? '').trim();
    case 'udhyam':
      return String(business.udhyamNumber ?? business.uamNumber ?? '').trim();
    case 'trade':
      return String(business.tradeLicenseNumber ?? '').trim();
    case 'shop':
      return String(business.shopRegistrationNumber ?? '').trim();
    case 'fssai':
      return String(business.fssaiNumber ?? '').trim();
    default:
      return '';
  }
};

export const resolveShopStoreFrontMedia = (shop: Record<string, any> | null | undefined) => {
  const raw = shop?.storeFront || shop?.storeFrontImage || shop?.store_front_image;
  const uri = resolveProfileImageUri(raw);
  return {
    raw,
    uri,
    uploaded: getDocUploaded(raw),
  };
};

export const hasShopStoreFrontOnProfile = (shop: Record<string, any> | null | undefined): boolean =>
  resolveShopStoreFrontMedia(shop).uploaded;
