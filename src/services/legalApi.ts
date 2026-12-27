import { apiRequest } from './apiClient';
import { API_ROOT } from '../config/env';

const LEGAL_API_BASE = `${API_ROOT}/legal`;

export type LegalDocument = {
  _id: string;
  title: string;
  slug: string;
  content: string;
  type?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
};

export const LEGAL_SLUGS = {
  terms: 'terms-and-condition',
  privacy: 'privacy-policy',
} as const;

export const fetchLegalDocumentsRequest = () =>
  apiRequest<{ success: boolean; count?: number; docs?: LegalDocument[]; data?: LegalDocument[] }>(
    LEGAL_API_BASE,
    { method: 'GET' },
  ).then((response) => {
    const docs = Array.isArray(response.docs)
      ? response.docs
      : Array.isArray(response.data)
        ? response.data
        : [];
    return {
      ...response,
      docs,
    };
  });

export const fetchLegalDocumentBySlugRequest = async (slug: string) => {
  const response = await fetchLegalDocumentsRequest();
  const doc = response.docs.find((entry) => entry.slug === slug);
  if (!doc) {
    throw new Error('Document not found.');
  }
  return doc;
};
