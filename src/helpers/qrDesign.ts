export const APP_LOGO = require('../assets/bachatbazaar-logo.png');

export type QrDesignStyle =
  | 'classic'
  | 'rounded'
  | 'premium'
  | 'minimal'
  | 'elegant'
  | 'corporate'
  | 'boutique'
  | 'neon'
  | 'ticket'
  | 'storefront'
  | 'midnight'
  | 'marble';

export type QrDesignConfig = {
  cardRadius: number;
  borderWidth: number;
  borderColor: string;
  showGradient: boolean;
  gradientColors: string[];
  padding: number;
  shadow: boolean;
  headerBar?: boolean;
  headerColor?: string;
  dashedBorder?: boolean;
  accentColor?: string;
  qrFrameBg?: string;
  defaultBackground?: string;
  defaultQrColor?: string;
};

export const QR_COLOR_PRESETS = [
  { id: 'dark', label: 'Dark', value: '#0F172A' },
  { id: 'blue', label: 'Blue', value: '#2563EB' },
  { id: 'green', label: 'Green', value: '#16A34A' },
  { id: 'purple', label: 'Purple', value: '#7C3AED' },
  { id: 'orange', label: 'Orange', value: '#EA580C' },
  { id: 'red', label: 'Red', value: '#DC2626' },
  { id: 'gold', label: 'Gold', value: '#B45309' },
  { id: 'teal', label: 'Teal', value: '#0D9488' },
];

export const QR_BACKGROUND_PRESETS = [
  { id: 'transparent', label: 'None', value: 'transparent' },
  { id: 'white', label: 'White', value: '#FFFFFF' },
  { id: 'light', label: 'Light', value: '#F8FAFC' },
  { id: 'sky', label: 'Sky', value: '#EFF6FF' },
  { id: 'mint', label: 'Mint', value: '#F0FDF4' },
  { id: 'cream', label: 'Cream', value: '#FFF7ED' },
  { id: 'rose', label: 'Rose', value: '#FFF1F2' },
  { id: 'lavender', label: 'Lavender', value: '#F5F3FF' },
  { id: 'yellow', label: 'Yellow', value: '#FEF08A' },
  { id: 'pink', label: 'Pink', value: '#FBCFE8' },
  { id: 'coral', label: 'Coral', value: '#FECACA' },
  { id: 'cyan', label: 'Cyan', value: '#A5F3FC' },
  { id: 'indigo', label: 'Indigo', value: '#C7D2FE' },
  { id: 'lime', label: 'Lime', value: '#D9F99D' },
  { id: 'peach', label: 'Peach', value: '#FED7AA' },
];

export const QR_BG_TRANSPARENT = 'transparent';

/** True when QR should have no background (shows template underneath). */
export const isQrBackgroundTransparent = (backgroundColor?: string) =>
  !backgroundColor ||
  backgroundColor === QR_BG_TRANSPARENT ||
  backgroundColor === 'rgba(0,0,0,0)' ||
  backgroundColor === 'rgba(255,255,255,0)';

/** SVG fill value — react-native-qrcode-svg needs rgba, not the string "transparent". */
export const resolveQrSvgBackground = (backgroundColor?: string) =>
  isQrBackgroundTransparent(backgroundColor) ? 'rgba(255,255,255,0)' : backgroundColor!;

export const QR_DESIGN_STYLES: Array<{
  id: QrDesignStyle;
  label: string;
  description: string;
}> = [
  { id: 'classic', label: 'Classic', description: 'Clean white card with soft border' },
  { id: 'rounded', label: 'Rounded', description: 'Soft corners with blue accent frame' },
  { id: 'premium', label: 'Premium', description: 'Blue-purple gradient frame' },
  { id: 'elegant', label: 'Elegant', description: 'Gold accent border for premium stores' },
  { id: 'corporate', label: 'Corporate', description: 'Professional header with bold branding' },
  { id: 'boutique', label: 'Boutique', description: 'Soft rose tones for lifestyle brands' },
  { id: 'neon', label: 'Neon', description: 'Vibrant gradient for high visibility' },
  { id: 'ticket', label: 'Ticket', description: 'Event-style dashed coupon layout' },
  { id: 'storefront', label: 'Storefront', description: 'Store banner strip with brand color' },
  { id: 'midnight', label: 'Midnight', description: 'Dark card with bright QR contrast' },
  { id: 'marble', label: 'Marble', description: 'Double-border refined presentation' },
  { id: 'minimal', label: 'Minimal', description: 'Simple QR on light background' },
];

export const QR_DESIGN_CONFIG: Record<QrDesignStyle, QrDesignConfig> = {
  classic: {
    cardRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    showGradient: false,
    gradientColors: ['#2563EB', '#7C3AED'],
    padding: 20,
    shadow: true,
  },
  rounded: {
    cardRadius: 28,
    borderWidth: 2,
    borderColor: '#BFDBFE',
    showGradient: false,
    gradientColors: ['#2563EB', '#7C3AED'],
    padding: 24,
    shadow: true,
  },
  premium: {
    cardRadius: 22,
    borderWidth: 0,
    borderColor: 'transparent',
    showGradient: true,
    gradientColors: ['#2563EB', '#7C3AED'],
    padding: 22,
    shadow: true,
  },
  elegant: {
    cardRadius: 18,
    borderWidth: 2,
    borderColor: '#F59E0B',
    showGradient: false,
    gradientColors: ['#F59E0B', '#D97706'],
    padding: 22,
    shadow: true,
    accentColor: '#B45309',
    defaultBackground: '#FFFBEB',
    defaultQrColor: '#92400E',
  },
  corporate: {
    cardRadius: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    showGradient: false,
    gradientColors: ['#1E3A8A', '#2563EB'],
    padding: 18,
    shadow: true,
    headerBar: true,
    headerColor: '#1E3A8A',
    defaultBackground: '#FFFFFF',
    defaultQrColor: '#0F172A',
  },
  boutique: {
    cardRadius: 24,
    borderWidth: 2,
    borderColor: '#FECDD3',
    showGradient: false,
    gradientColors: ['#FB7185', '#F472B6'],
    padding: 22,
    shadow: true,
    accentColor: '#E11D48',
    defaultBackground: '#FFF1F2',
    defaultQrColor: '#BE123C',
  },
  neon: {
    cardRadius: 20,
    borderWidth: 0,
    borderColor: 'transparent',
    showGradient: true,
    gradientColors: ['#06B6D4', '#EC4899'],
    padding: 20,
    shadow: true,
    defaultBackground: '#FFFFFF',
    defaultQrColor: '#0F172A',
  },
  ticket: {
    cardRadius: 14,
    borderWidth: 2,
    borderColor: '#94A3B8',
    showGradient: false,
    gradientColors: ['#64748B', '#334155'],
    padding: 20,
    shadow: false,
    dashedBorder: true,
    defaultBackground: '#FFFFFF',
    defaultQrColor: '#334155',
  },
  storefront: {
    cardRadius: 18,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    showGradient: false,
    gradientColors: ['#2563EB', '#1D4ED8'],
    padding: 18,
    shadow: true,
    headerBar: true,
    headerColor: '#2563EB',
    defaultBackground: '#FFFFFF',
    defaultQrColor: '#1E3A8A',
  },
  midnight: {
    cardRadius: 20,
    borderWidth: 0,
    borderColor: 'transparent',
    showGradient: false,
    gradientColors: ['#0F172A', '#1E293B'],
    padding: 22,
    shadow: true,
    defaultBackground: '#0F172A',
    defaultQrColor: '#FFFFFF',
    qrFrameBg: '#FFFFFF',
  },
  marble: {
    cardRadius: 20,
    borderWidth: 3,
    borderColor: '#E2E8F0',
    showGradient: false,
    gradientColors: ['#CBD5E1', '#94A3B8'],
    padding: 24,
    shadow: true,
    accentColor: '#64748B',
    defaultBackground: '#FFFFFF',
    defaultQrColor: '#334155',
  },
  minimal: {
    cardRadius: 12,
    borderWidth: 0,
    borderColor: 'transparent',
    showGradient: false,
    gradientColors: ['#2563EB', '#7C3AED'],
    padding: 16,
    shadow: false,
  },
};

export const getQrDesignConfig = (style: QrDesignStyle) => QR_DESIGN_CONFIG[style];
