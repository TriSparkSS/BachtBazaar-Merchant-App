import { apiRequest, createFilePart } from './apiClient';
import { compressImageIfNeeded } from '../helpers/imageCompression';
import { API_ROOT } from '../config/env';

const CUSTOMER_JOURNAL_API_BASE = `${API_ROOT}/customerjournal`;

export type JournalPaymentStatus = 'PAID' | 'DUE' | 'UPI' | 'CASH';
export type JournalItemType = 'CUSTOM' | 'SERVICE' | 'PRODUCT';

export type JournalItem = {
  _id?: string;
  itemType: JournalItemType;
  referenceId?: string | null;
  itemModel?: string | null;
  title: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
};

export type JournalCustomerRef = {
  _id: string;
  email?: string;
  name?: string;
  phone?: string;
};

export type CustomerJournalEntry = {
  _id: string;
  merchantId?: string;
  shopId?: string;
  customerId?: string | JournalCustomerRef;
  customerName: string;
  phoneNumber?: string;
  service?: string;
  items?: JournalItem[];
  amountCharged: number;
  paymentStatus: JournalPaymentStatus;
  notes?: string;
  visitDate: string;
  images?: string[];
  voiceNote?: string | null;
  isDeleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type JournalFinancialSummary = {
  totalCollected: number;
  totalDue: number;
  totalUpi: number;
  totalCash: number;
  totalOverall: number;
};

export type JournalListResponse = {
  success: boolean;
  financialSummary: JournalFinancialSummary;
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasMore: boolean;
  };
  data: CustomerJournalEntry[];
};

export type JournalEntryResponse = {
  success: boolean;
  data: CustomerJournalEntry;
  message?: string;
};

export type JournalDeleteResponse = {
  success: boolean;
  message?: string;
};

/** Plain-text multipart payload matching backend curl API. */
export type JournalFormPayload = {
  customerName: string;
  phoneNumber?: string;
  amountCharged: number;
  paymentStatus?: JournalPaymentStatus;
  notes?: string;
  visitDate: string;
  shopId?: string;
  /** Required service description sent to backend. */
  service: string;
  /** Optional catalog / product label. */
  items?: string;
  imageUris?: string[];
  voiceNoteUri?: string | null;
  keepExistingImages?: string[];
};

const appendLocalFile = async (
  formData: FormData,
  key: string,
  uri: string,
  fallbackName: string,
  mimeType?: string,
) => {
  if (!uri || /^https?:\/\//i.test(uri)) {
    return;
  }

  const isVoice = key === 'voiceNote';
  const filePayload = {
    uri,
    type: mimeType || (isVoice ? 'audio/mpeg' : 'image/jpeg'),
    name: fallbackName,
  };
  const prepared = isVoice ? filePayload : await compressImageIfNeeded(filePayload, fallbackName);

  formData.append(key, createFilePart(prepared, fallbackName) as any);
};

const buildJournalFormData = async (payload: JournalFormPayload) => {
  const formData = new FormData();
  formData.append('customerName', payload.customerName.trim());
  if (payload.phoneNumber?.trim()) {
    formData.append('phoneNumber', payload.phoneNumber.trim());
  }
  if (payload.shopId?.trim()) {
    formData.append('shopId', payload.shopId.trim());
  }
  formData.append('service', payload.service.trim());
  if (payload.items?.trim()) {
    formData.append('items', payload.items.trim());
  }
  formData.append('amountCharged', String(payload.amountCharged));
  if (payload.paymentStatus) {
    formData.append('paymentStatus', payload.paymentStatus);
  }
  if (payload.notes?.trim()) {
    formData.append('notes', payload.notes.trim());
  }
  formData.append('visitDate', payload.visitDate);

  (payload.keepExistingImages || []).forEach((url) => {
    if (url) {
      formData.append('existingImages', url);
    }
  });

  for (let index = 0; index < (payload.imageUris || []).length; index += 1) {
    const uri = payload.imageUris?.[index];
    if (!uri) {
      continue;
    }
    await appendLocalFile(formData, 'images', uri, `journal-image-${index + 1}.jpg`, 'image/jpeg');
  }

  if (payload.voiceNoteUri) {
    const voiceUri = payload.voiceNoteUri.toLowerCase();
    const voiceMime = voiceUri.endsWith('.m4a') || voiceUri.endsWith('.mp4')
      ? 'audio/mp4'
      : 'audio/mpeg';
    const voiceName = voiceUri.endsWith('.m4a') || voiceUri.endsWith('.mp4')
      ? 'journal-voice-note.m4a'
      : 'journal-voice-note.mp3';
    await appendLocalFile(formData, 'voiceNote', payload.voiceNoteUri, voiceName, voiceMime);
  }

  return formData;
};

export const fetchCustomerJournalListRequest = (token: string) =>
  apiRequest<JournalListResponse>(CUSTOMER_JOURNAL_API_BASE, {
    method: 'GET',
    token,
  });

export const fetchCustomerJournalEntryRequest = (token: string, entryId: string) =>
  apiRequest<JournalEntryResponse>(`${CUSTOMER_JOURNAL_API_BASE}/${entryId}`, {
    method: 'GET',
    token,
  });

export const createCustomerJournalEntryRequest = async (token: string, payload: JournalFormPayload) =>
  apiRequest<JournalEntryResponse>(CUSTOMER_JOURNAL_API_BASE, {
    method: 'POST',
    token,
    body: await buildJournalFormData(payload),
    isFormData: true,
  });

export const updateCustomerJournalEntryRequest = async (
  token: string,
  entryId: string,
  payload: Partial<JournalFormPayload>,
) => {
  const formData = new FormData();
  if (payload.customerName !== undefined) {
    formData.append('customerName', payload.customerName.trim());
  }
  if (payload.phoneNumber !== undefined) {
    formData.append('phoneNumber', payload.phoneNumber.trim());
  }
  if (payload.shopId?.trim()) {
    formData.append('shopId', payload.shopId.trim());
  }
  if (payload.service?.trim()) {
    formData.append('service', payload.service.trim());
  }
  if (payload.items?.trim()) {
    formData.append('items', payload.items.trim());
  }
  if (payload.amountCharged !== undefined) {
    formData.append('amountCharged', String(payload.amountCharged));
  }
  if (payload.paymentStatus) {
    formData.append('paymentStatus', payload.paymentStatus);
  }
  if (payload.notes !== undefined) {
    formData.append('notes', payload.notes.trim());
  }
  if (payload.visitDate) {
    formData.append('visitDate', payload.visitDate);
  }

  (payload.keepExistingImages || []).forEach((url) => {
    if (url) {
      formData.append('existingImages', url);
    }
  });

  for (let index = 0; index < (payload.imageUris || []).length; index += 1) {
    const uri = payload.imageUris?.[index];
    if (!uri) {
      continue;
    }
    await appendLocalFile(formData, 'images', uri, `journal-image-${index + 1}.jpg`, 'image/jpeg');
  }

  if (payload.voiceNoteUri) {
    const voiceUri = payload.voiceNoteUri.toLowerCase();
    const voiceMime = voiceUri.endsWith('.m4a') || voiceUri.endsWith('.mp4')
      ? 'audio/mp4'
      : 'audio/mpeg';
    const voiceName = voiceUri.endsWith('.m4a') || voiceUri.endsWith('.mp4')
      ? 'journal-voice-note.m4a'
      : 'journal-voice-note.mp3';
    await appendLocalFile(formData, 'voiceNote', payload.voiceNoteUri, voiceName, voiceMime);
  }

  return apiRequest<JournalEntryResponse>(`${CUSTOMER_JOURNAL_API_BASE}/${entryId}`, {
    method: 'PATCH',
    token,
    body: formData,
    isFormData: true,
  });
};

export const markCustomerJournalPaidRequest = (token: string, entryId: string) =>
  updateCustomerJournalEntryRequest(token, entryId, { paymentStatus: 'PAID' });

export const deleteCustomerJournalEntryRequest = (token: string, entryId: string) =>
  apiRequest<JournalDeleteResponse>(`${CUSTOMER_JOURNAL_API_BASE}/${entryId}`, {
    method: 'DELETE',
    token,
  });
