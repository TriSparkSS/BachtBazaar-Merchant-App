export type AnalyticsPeriod = 'Today' | 'Weekly' | 'Monthly' | 'Yearly';

export const ANALYTICS_PERIOD_DAYS: Record<AnalyticsPeriod, number> = {
  Today: 1,
  Weekly: 7,
  Monthly: 30,
  Yearly: 365,
};

const getDayOfYear = (now: Date) => {
  const start = new Date(now.getFullYear(), 0, 1);
  return Math.floor((now.getTime() - start.getTime()) / 86400000) + 1;
};

/** Days sent to shop analytics overview: today=1, week=7, month=elapsed days this month, year=elapsed days this year. */
export const getAnalyticsPeriodDays = (period: AnalyticsPeriod, now = new Date()) => {
  if (period === 'Today') return 1;
  if (period === 'Weekly') return 7;
  if (period === 'Monthly') return Math.max(1, now.getDate());
  return Math.max(1, getDayOfYear(now));
};

export const formatMetricCount = (value: number | null | undefined) => {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return '0';
  }
  if (num >= 100000) {
    return `${(num / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  }
  return num.toLocaleString('en-IN');
};
