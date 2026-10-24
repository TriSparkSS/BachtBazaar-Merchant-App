import { apiRequest } from './apiClient';

const API_ROOT = 'https://bachatbazaar.tech/api';

export type MerchantFaq = {
  _id: string;
  question: string;
  answer: string;
  videoUrl?: string;
  videoDuration?: string;
  category?: string;
  targetAudience?: string;
  order?: number;
  isActive?: boolean;
  isPublished?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type HelpArticle = {
  _id: string;
  title: string;
  slug: string;
  content?: string;
  summary?: string;
  description?: string;
  category?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

const normalizeFaq = (entry: Record<string, any>): MerchantFaq => ({
  _id: String(entry._id || entry.id || ''),
  question: String(entry.question || entry.title || 'FAQ'),
  answer: String(entry.answer || entry.content || entry.description || ''),
  videoUrl: entry.videoUrl || entry.video_url || undefined,
  videoDuration: entry.videoDuration || entry.video_duration || undefined,
  category: entry.category,
  targetAudience: entry.targetAudience || entry.target_audience,
  order: Number(entry.order ?? entry.sortOrder ?? 0) || undefined,
  isActive: entry.isActive ?? entry.is_active,
  isPublished: entry.isPublished ?? entry.is_published,
  createdAt: entry.createdAt,
  updatedAt: entry.updatedAt,
});

const normalizeHelpArticle = (entry: Record<string, any>): HelpArticle => ({
  _id: String(entry._id || entry.id || ''),
  title: String(entry.title || 'Help Article'),
  slug: String(entry.slug || ''),
  content: entry.content || entry.body,
  summary: entry.summary || entry.description,
  description: entry.description,
  category: entry.category,
  isActive: entry.isActive ?? entry.is_active,
  createdAt: entry.createdAt,
  updatedAt: entry.updatedAt,
});

const extractList = <T>(response: Record<string, any>, mapper: (entry: Record<string, any>) => T): T[] => {
  const raw = Array.isArray(response.data)
    ? response.data
    : Array.isArray(response.docs)
      ? response.docs
      : Array.isArray(response.articles)
        ? response.articles
        : Array.isArray(response.faqs)
          ? response.faqs
          : [];
  return raw.map((entry) => mapper(entry as Record<string, any>));
};

export const fetchMerchantFaqsRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: MerchantFaq[]; faqs?: MerchantFaq[]; count?: number; message?: string }>(
    `${API_ROOT}/faqs/merchant`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: extractList(response as Record<string, any>, normalizeFaq).sort(
      (a, b) => Number(a.order ?? 0) - Number(b.order ?? 0),
    ),
  }));

export const fetchFaqByIdRequest = (token: string, faqId: string) =>
  apiRequest<{ success: boolean; data?: MerchantFaq; faq?: MerchantFaq; message?: string }>(
    `${API_ROOT}/faqs/${encodeURIComponent(faqId)}`,
    { method: 'GET', token },
  ).then((response) => {
    const raw = (response.data || response.faq || response) as Record<string, any>;
    return normalizeFaq(raw);
  });

export const fetchMerchantHelpArticlesRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: HelpArticle[]; articles?: HelpArticle[]; count?: number; message?: string }>(
    `${API_ROOT}/help-articles/merchant`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: extractList(response as Record<string, any>, normalizeHelpArticle),
  }));

export const fetchHelpArticleBySlugRequest = (token: string, slug: string) =>
  apiRequest<{ success: boolean; data?: HelpArticle; article?: HelpArticle; message?: string }>(
    `${API_ROOT}/help-articles/by-slug/${encodeURIComponent(slug)}`,
    { method: 'GET', token },
  ).then((response) => {
    const raw = (response.data || response.article || response) as Record<string, any>;
    return normalizeHelpArticle(raw);
  });

export type MerchantCallbackRequestPayload = {
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  topic: string;
  message: string;
  preferredCallTime: string;
};

export const submitMerchantCallbackRequest = (token: string, payload: MerchantCallbackRequestPayload) =>
  apiRequest<{ success: boolean; message?: string; data?: unknown }>(`${API_ROOT}/callback/merchant`, {
    method: 'POST',
    token,
    body: {
      contactName: payload.contactName.trim(),
      contactPhone: payload.contactPhone.trim(),
      contactEmail: payload.contactEmail.trim(),
      topic: payload.topic.trim(),
      message: payload.message.trim(),
      preferredCallTime: payload.preferredCallTime.trim(),
    },
  });
