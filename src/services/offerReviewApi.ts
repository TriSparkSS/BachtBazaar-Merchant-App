import { apiRequest, createFilePart } from './apiClient';
import { compressImageIfNeeded } from '../helpers/imageCompression';

const API_ROOT = 'https://bachatbazaar.tech/api';

export type OfferReviewPayload = {
  offerId: string;
  rating: number;
  description: string;
  imageUris?: string[];
};

export const submitOfferReviewRequest = async (token: string, payload: OfferReviewPayload) => {
  const formData = new FormData();
  formData.append('offerId', payload.offerId);
  formData.append('rating', String(payload.rating));
  formData.append('description', payload.description.trim());

  for (let index = 0; index < (payload.imageUris || []).length; index += 1) {
    const uri = payload.imageUris?.[index];
    if (!uri) {
      continue;
    }
    const compressed = await compressImageIfNeeded(
      {
        uri,
        type: 'image/jpeg',
        name: `offer-review-${Date.now()}-${index}.jpg`,
      },
      `offer-review-${index}.jpg`,
    );
    formData.append('images', createFilePart(compressed, `offer-review-${index}.jpg`) as any);
  }

  return apiRequest<{ success: boolean; message?: string; data?: Record<string, unknown> }>(
    `${API_ROOT}/offer-reviews`,
    { method: 'POST', token, body: formData, isFormData: true },
  );
};
