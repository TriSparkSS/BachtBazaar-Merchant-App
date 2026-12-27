import { API_HOST } from '../config/env';

export const toAbsoluteMediaUrl = (value?: string | null): string => {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('file:') || trimmed.startsWith('content:')) {
    return trimmed;
  }
  return `${API_HOST}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
};
