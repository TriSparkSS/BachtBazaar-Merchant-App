import { formatMetricCount } from './analytics';

export const INSIGHTS_PERIOD_OPTIONS = [
  { label: '7 Days', days: 7 },
  { label: '14 Days', days: 14 },
  { label: '30 Days', days: 30 },
] as const;

export const formatInsightDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export const resolveHighestClaimedOfferLabel = (
  value?: string | { title?: string; name?: string } | null,
) => {
  if (!value) return '—';
  if (typeof value === 'string') return value;
  return value.title || value.name || '—';
};

export const formatOverviewLabel = (key: string) => {
  const labels: Record<string, string> = {
    BANNER_VIEWS: 'Banner Views',
    CUSTOMER_VISITS: 'Customer Visits',
    NEW_CUSTOMERS: 'New Customers',
    REPEAT_CUSTOMERS: 'Repeat Customers',
  };
  return labels[key] || key.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
};

export const resolveOfferClaimsScore = (item: {
  totalClaims?: number;
  metrics?: { claimsCount?: number };
  totalClicks?: number;
  clicks?: number;
}) => Number(item.totalClaims ?? item.metrics?.claimsCount ?? item.totalClicks ?? item.clicks ?? 0);

export const resolveOfferRedemptionScore = (item: {
  totalRedeems?: number;
  redeems?: number;
  redemptions?: number;
  redemptionCount?: number;
  count?: number;
  metrics?: { redemptionsCount?: number };
}) =>
  Number(
    item.totalRedeems ??
      item.metrics?.redemptionsCount ??
      item.redeems ??
      item.redemptions ??
      item.redemptionCount ??
      item.count ??
      0,
  );

/** @deprecated Prefer resolveOfferClaimsScore or resolveOfferRedemptionScore */
export const resolveOfferRankScore = resolveOfferRedemptionScore;

export { formatMetricCount };
