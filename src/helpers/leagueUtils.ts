import { LeagueTask, LeagueTier, MerchantLeagueDashboard } from '../services/leagueApi';

const API_HOST = 'https://bachatbazaar.tech';

export const resolveLeagueBadgeUri = (badgeIcon?: string): string | null => {
  if (!badgeIcon) return null;
  if (badgeIcon.startsWith('http') || badgeIcon.startsWith('data:')) return badgeIcon;
  return `${API_HOST}${badgeIcon.startsWith('/') ? badgeIcon : `/${badgeIcon}`}`;
};

export const calcTaskProgressPercent = (tasks: LeagueTask[]) => {
  if (!tasks.length) return 0;
  const ratio = tasks.reduce((sum, task) => {
    const target = Math.max(task.targetValue || 1, 1);
    return sum + Math.min(task.currentCount / target, 1);
  }, 0);
  return Math.round((ratio / tasks.length) * 100);
};

export const countRemainingTasks = (tasks: LeagueTask[]) => tasks.filter((task) => !task.isCompleted).length;

export const calcDaysUntil = (endDate?: string | null) => {
  if (!endDate) return null;
  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return null;
  const diffMs = end.getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
};

export type LeagueTierStatus = 'completed' | 'current' | 'locked';

export const resolveTierStatus = (
  tier: LeagueTier,
  currentLeague?: LeagueTier | null,
): LeagueTierStatus => {
  if (!currentLeague) return 'locked';
  if (tier._id === currentLeague._id) return 'current';
  if (Number(tier.tierRank) < Number(currentLeague.tierRank)) return 'completed';
  if (Number(tier.tierRank) > Number(currentLeague.tierRank)) return 'locked';
  return 'current';
};

export const resolveTierProgressPercent = (
  tier: LeagueTier,
  dashboard?: MerchantLeagueDashboard | null,
) => {
  const status = resolveTierStatus(tier, dashboard?.currentLeague);
  if (status === 'completed') return 100;
  if (status === 'locked') return 0;
  return calcTaskProgressPercent(dashboard?.tasks || []);
};

export const buildFallbackTiers = (dashboard?: MerchantLeagueDashboard | null): LeagueTier[] => {
  const tiers: LeagueTier[] = [];
  if (dashboard?.currentLeague) tiers.push(dashboard.currentLeague);
  if (dashboard?.nextLeague && dashboard.nextLeague._id !== dashboard.currentLeague?._id) {
    tiers.push(dashboard.nextLeague);
  }
  return tiers.sort((a, b) => Number(a.tierRank) - Number(b.tierRank));
};

export type LeagueCrownStyle = {
  color: string;
  bg: string;
  border: string;
  ring: string;
  icon: string;
};

export const resolveLeagueCrownStyle = (leagueName?: string, themeColor?: string): LeagueCrownStyle => {
  const name = (leagueName || '').toLowerCase();
  if (name.includes('diamond') || name.includes('dimond')) {
    return { color: '#6D28D9', bg: '#EDE9FE', border: '#C4B5FD', ring: '#A78BFA', icon: 'diamond-stone' };
  }
  if (name.includes('platinum')) {
    return { color: '#334155', bg: '#F1F5F9', border: '#CBD5E1', ring: '#94A3B8', icon: 'crown' };
  }
  if (name.includes('gold')) {
    return { color: '#B45309', bg: '#FEF3C7', border: '#FCD34D', ring: '#F59E0B', icon: 'crown' };
  }
  if (name.includes('silver')) {
    return { color: '#475569', bg: '#F8FAFC', border: '#CBD5E1', ring: '#94A3B8', icon: 'crown-circle' };
  }
  if (name.includes('bronze')) {
    return { color: '#9A3412', bg: '#FFEDD5', border: '#FDBA74', ring: '#EA580C', icon: 'crown' };
  }
  const fallback = themeColor || '#2563EB';
  return { color: fallback, bg: `${fallback}14`, border: `${fallback}44`, ring: fallback, icon: 'crown' };
};

export type LeagueTierTheme = {
  color: string;
  gradient: [string, string];
  glow: string;
  icon: string;
  gameTag: string;
};

export const resolveLeagueTierTheme = (tier: { name: string; themeColor?: string }): LeagueTierTheme => {
  const name = tier.name.toLowerCase();
  if (name.includes('diamond') || name.includes('dimond')) {
    return { color: '#7C3AED', gradient: ['#F5F3FF', '#FFFFFF'], glow: '#C4B5FD', icon: 'diamond-stone', gameTag: 'ELITE' };
  }
  if (name.includes('platinum')) {
    return { color: '#475569', gradient: ['#F8FAFC', '#FFFFFF'], glow: '#94A3B8', icon: 'trophy', gameTag: 'PRO' };
  }
  if (name.includes('gold')) {
    return { color: '#D97706', gradient: ['#FFFBEB', '#FFFFFF'], glow: '#FCD34D', icon: 'medal', gameTag: 'GOLD' };
  }
  if (name.includes('silver')) {
    return { color: '#64748B', gradient: ['#F8FAFC', '#FFFFFF'], glow: '#CBD5E1', icon: 'medal-outline', gameTag: 'SILVER' };
  }
  if (name.includes('bronze')) {
    return { color: '#B45309', gradient: ['#FFF7ED', '#FFFFFF'], glow: '#FDBA74', icon: 'star-circle', gameTag: 'START' };
  }
  const fallback = tier.themeColor || '#2563EB';
  return { color: fallback, gradient: ['#EFF6FF', '#FFFFFF'], glow: `${fallback}55`, icon: 'shield-star', gameTag: 'TIER' };
};

export const formatLeagueMetricLabel = (metricType?: string) => {
  const labels: Record<string, string> = {
    PRODUCTS_CREATED: 'Products created',
    SERVICES_CREATED: 'Services created',
    OFFERS_CREATED: 'Offers created',
    REDEMPTIONS_COMPLETED: 'Redemptions completed',
    CLAIMS_HANDLED: 'Claims handled',
    STORE_VIEWS: 'Store views',
  };
  if (!metricType) return 'Progress';
  return labels[metricType] || metricType.replace(/_/g, ' ').toLowerCase();
};
