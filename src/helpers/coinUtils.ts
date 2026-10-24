export const formatCoins = (value: number | string | null | undefined) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN');
};

export const getCoinSourceLabel = (source?: string) => {
  const normalized = String(source || '').toUpperCase();
  const labels: Record<string, string> = {
    MERCHANT_TASK: 'Merchant Task',
    MERCHANT_LEAGUE_REWARD: 'League Reward',
    PROMOTIONAL_BONUS: 'Promotional Bonus',
    QUEST_REWARD: 'Quest Reward',
    OFFER_REWARD: 'Offer Reward',
    ADMIN_CREDIT: 'Admin Credit',
    REDEMPTION: 'Redemption',
  };
  return labels[normalized] || normalized.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
};

export const getCoinTypeLabel = (type?: string) => {
  const normalized = String(type || '').toUpperCase();
  if (normalized === 'EARNED') return 'Earned';
  if (normalized === 'SPENT') return 'Spent';
  if (normalized === 'EXPIRED') return 'Expired';
  return normalized.replace(/_/g, ' ').toLowerCase();
};

export const getCoinSourceIcon = (source?: string) => {
  const normalized = String(source || '').toUpperCase();
  if (normalized === 'MERCHANT_TASK') return 'check-decagram-outline';
  if (normalized === 'MERCHANT_LEAGUE_REWARD') return 'shield-star-outline';
  if (normalized === 'PROMOTIONAL_BONUS') return 'gift-outline';
  if (normalized === 'QUEST_REWARD') return 'bullseye-arrow';
  if (normalized === 'REDEMPTION') return 'cart-outline';
  return 'circle-multiple-outline';
};

export const getCoinTypeColor = (type?: string) => {
  const normalized = String(type || '').toUpperCase();
  if (normalized === 'EARNED') return { text: '#16A34A', bg: '#ECFDF3' };
  if (normalized === 'SPENT') return { text: '#DC2626', bg: '#FEF2F2' };
  if (normalized === 'EXPIRED') return { text: '#64748B', bg: '#F1F5F9' };
  return { text: '#2563EB', bg: '#EFF6FF' };
};

export const formatCoinDate = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const formatCoinDateShort = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const getExpiryLabel = (expiresAt?: string) => {
  if (!expiresAt) return '';

  const expiry = new Date(expiresAt);
  if (Number.isNaN(expiry.getTime())) return '';

  const diffMs = expiry.getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (days <= 0) return 'Expired';
  if (days === 1) return 'Expires tomorrow';
  if (days <= 7) return `Expires in ${days} days`;
  return `Expires ${formatCoinDateShort(expiresAt)}`;
};

export const isExpiringSoon = (expiresAt?: string, withinDays = 7) => {
  if (!expiresAt) return false;
  const expiry = new Date(expiresAt);
  if (Number.isNaN(expiry.getTime())) return false;
  const diffMs = expiry.getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return days >= 0 && days <= withinDays;
};

export const getSignedCoinAmount = (type: string | undefined, amount: number) => {
  const normalized = String(type || '').toUpperCase();
  if (normalized === 'SPENT' || normalized === 'EXPIRED') return `-${formatCoins(amount)}`;
  return `+${formatCoins(amount)}`;
};
