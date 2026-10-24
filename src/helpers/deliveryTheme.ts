import { colors } from './styles';

/** Shared design tokens for delivery screens — aligned with app primary blue + delivery green. */
export const deliveryTheme = {
  bg: '#F4F7FB',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  borderLight: '#EEF2F7',
  text: '#0F172A',
  textMuted: '#64748B',
  textSoft: '#94A3B8',
  primary: colors.primary,
  primaryDark: colors.primaryDark,
  primaryLight: '#EFF6FF',
  accent: colors.orange,
  accentLight: colors.pastelOrange,
  success: '#16A34A',
  successDark: '#15803D',
  successLight: '#F0FDF4',
  successBorder: '#BBF7D0',
  warning: '#F59E0B',
  warningLight: '#FFFBEB',
  danger: '#DC2626',
  dangerLight: '#FEE2E2',
  shadow: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  cardRadius: 18,
  btnRadius: 14,
};

export const deliverySteps = [
  { key: 'pending', label: 'New', icon: 'bell-ring-outline' },
  { key: 'preparing', label: 'Prepare', icon: 'package-variant-closed' },
  { key: 'dispatched', label: 'Dispatch', icon: 'truck-fast-outline' },
  { key: 'delivered', label: 'Delivered', icon: 'check-circle-outline' },
] as const;

export type DeliveryStepKey = (typeof deliverySteps)[number]['key'];

export const resolveDeliveryStepIndex = (status?: string): number => {
  const normalized = String(status || 'pending').toLowerCase();
  if (['pending', 'new', 'requested', 'awaiting_response'].includes(normalized)) return 0;
  if (['accepted', 'preparing', 'confirmed'].includes(normalized)) return 1;
  if (['out_for_delivery', 'ready_for_delivery', 'dispatched', 'on_the_way'].includes(normalized)) return 2;
  if (['delivered', 'completed'].includes(normalized)) return 3;
  if (normalized.includes('cancel') || ['declined', 'rejected'].includes(normalized)) return -1;
  return 0;
};
