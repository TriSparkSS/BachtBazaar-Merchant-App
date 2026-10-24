import { UserRequestRecord } from '../../../../../services/merchantApi';

export const formatCountdown = (expiresAt?: string | null): string => {
  if (!expiresAt) {
    return '--:--';
  }

  const target = new Date(expiresAt).getTime();
  if (!Number.isFinite(target)) {
    return '--:--';
  }

  const diffMs = Math.max(0, target - Date.now());
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const seconds = Math.floor((diffMs % 60000) / 1000);

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export const formatDistance = (distanceKm?: number | null) => {
  if (distanceKm == null || !Number.isFinite(distanceKm)) {
    return null;
  }
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
};

export type OfferValidation = {
  isValid: boolean;
  isBestOffer: boolean;
  isWithinBudget: boolean;
  isCompetitive: boolean;
  headline: string;
  hint?: string;
};

export const validateOfferPrice = (request: UserRequestRecord, offerPrice: number): OfferValidation => {
  if (!Number.isFinite(offerPrice) || offerPrice <= 0) {
    return {
      isValid: false,
      isBestOffer: false,
      isWithinBudget: false,
      isCompetitive: false,
      headline: 'Enter a valid offer price',
    };
  }

  const budget = request.customerBudget;
  const bestOffer = request.currentBestOffer;
  const isWithinBudget = budget == null || offerPrice <= budget;
  const isBestOffer = bestOffer == null || offerPrice < bestOffer;
  const isCompetitive = bestOffer == null || offerPrice <= bestOffer;
  const isValid = isWithinBudget && offerPrice > 0;

  if (isBestOffer && isWithinBudget) {
    return {
      isValid,
      isBestOffer: true,
      isWithinBudget: true,
      isCompetitive: true,
      headline: 'Best Offer!',
      hint: 'You have the lowest price and it is within the customer budget.',
    };
  }

  if (!isWithinBudget) {
    return {
      isValid: false,
      isBestOffer,
      isWithinBudget: false,
      isCompetitive,
      headline: 'Above customer budget',
      hint: budget != null ? `Try staying at or below the customer budget.` : undefined,
    };
  }

  if (!isCompetitive && bestOffer != null) {
    return {
      isValid,
      isBestOffer: false,
      isWithinBudget: true,
      isCompetitive: false,
      headline: 'Not competitive yet',
      hint: `Beat the current best offer to improve your chances.`,
    };
  }

  return {
    isValid,
    isBestOffer,
    isWithinBudget: true,
    isCompetitive: true,
    headline: 'Good offer',
    hint: 'Your price looks competitive.',
  };
};

export const getSuggestedPrice = (request: UserRequestRecord): number | null => {
  if (request.aiSuggestedPrice != null) {
    return request.aiSuggestedPrice;
  }
  if (request.currentBestOffer != null) {
    return Math.max(1, request.currentBestOffer - 1);
  }
  if (request.customerBudget != null) {
    return request.customerBudget;
  }
  if (request.marketPrice != null) {
    return request.marketPrice;
  }
  return null;
};

export const isBidClosable = (status?: string) => {
  const normalized = String(status || '').toLowerCase();
  return ['submitted', 'active', 'pending'].includes(normalized);
};

export const getBidStatusStyle = (status: string) => {
  const normalized = status.toLowerCase();
  if (['accepted', 'won', 'approved'].includes(normalized)) {
    return { bg: '#ECFDF3', text: '#166534', border: '#BBF7D0' };
  }
  if (['rejected', 'declined', 'lost'].includes(normalized)) {
    return { bg: '#FEF2F2', text: '#991B1B', border: '#FECACA' };
  }
  if (['closed', 'withdrawn', 'cancelled', 'canceled'].includes(normalized)) {
    return { bg: '#F1F5F9', text: '#475569', border: '#E2E8F0' };
  }
  return { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' };
};
