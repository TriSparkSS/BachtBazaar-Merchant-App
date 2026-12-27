import { apiRequest } from './apiClient';
import { API_HOST, MERCHANT_API_BASE } from '../config/env';

const QR_TEMPLATES_API_BASE = `${MERCHANT_API_BASE}/qr-templates`;

export type QrPlacementConfig = {
  qrBoxPositionX: number;
  qrBoxPositionY: number;
  qrBoxWidth: number;
  qrBoxHeight: number;
  showShopName?: boolean;
  showLogo?: boolean;
};

export type QrTemplate = {
  _id: string;
  title: string;
  description?: string;
  templateImageUrl: string;
  previewThumbnailUrl?: string;
  category?: string;
  qrPlacementConfig: QrPlacementConfig;
  isDefault?: boolean;
};

export const DEFAULT_QR_PLACEMENT: QrPlacementConfig = {
  qrBoxPositionX: 100,
  qrBoxPositionY: 100,
  qrBoxWidth: 200,
  qrBoxHeight: 200,
  showShopName: true,
  showLogo: true,
};

const normalizeTemplate = (entry: Record<string, any>): QrTemplate => ({
  _id: String(entry._id || ''),
  title: String(entry.title || 'Template'),
  description: entry.description,
  templateImageUrl: String(entry.templateImageUrl || entry.previewThumbnailUrl || ''),
  previewThumbnailUrl: entry.previewThumbnailUrl,
  category: entry.category,
  qrPlacementConfig: {
    ...DEFAULT_QR_PLACEMENT,
    ...(entry.qrPlacementConfig || {}),
  },
  isDefault: Boolean(entry.isDefault),
});

export const resolveQrTemplateUrl = (url?: string) => {
  if (!url) return '';
  if (/^(https?:|file:|content:)/i.test(url)) return url;
  return `${API_HOST}${url.startsWith('/') ? '' : '/'}${url}`;
};

export const fetchQrTemplatesRequest = (token: string) =>
  apiRequest<{ success: boolean; count?: number; data?: QrTemplate[]; message?: string }>(
    QR_TEMPLATES_API_BASE,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: Array.isArray(response.data)
      ? response.data.map((entry) => normalizeTemplate(entry as Record<string, any>))
      : [],
  }));

/** Reference coordinate space used by backend qrPlacementConfig values. */
export const QR_PLACEMENT_REFERENCE_SIZE = 400;

export const placementConfigToCanvas = (
  config: QrPlacementConfig,
  canvasWidth: number,
  canvasHeight: number,
  scale = 1,
) => {
  const ref = QR_PLACEMENT_REFERENCE_SIZE;
  const baseSize = (Math.min(config.qrBoxWidth, config.qrBoxHeight) / ref) * canvasWidth;
  const qrSize = baseSize * scale;
  const left = (config.qrBoxPositionX / ref) * canvasWidth;
  const top = (config.qrBoxPositionY / ref) * canvasHeight;

  return {
    left: Math.max(0, Math.min(left, canvasWidth - qrSize)),
    top: Math.max(0, Math.min(top, canvasHeight - qrSize)),
    qrSize,
  };
};

export const placementConfigToEditorLayer = (
  config: QrPlacementConfig,
  canvasWidth: number,
  canvasHeight?: number,
) => {
  const ref = QR_PLACEMENT_REFERENCE_SIZE;
  const shorter = canvasHeight ? Math.min(canvasWidth, canvasHeight) : canvasWidth;
  const boxSize = Math.min(config.qrBoxWidth, config.qrBoxHeight);
  const scaledSize = Math.round((boxSize / ref) * shorter);
  const recommendedMax = Math.round(shorter * 0.5);

  return {
    qrX: Math.max(0, Math.min((config.qrBoxPositionX / ref) * 88, 88)),
    qrY: Math.max(0, Math.min((config.qrBoxPositionY / ref) * 88, 88)),
    qrSize: Math.max(100, Math.min(scaledSize, recommendedMax)),
  };
};

export const canvasToPlacementConfig = (
  left: number,
  top: number,
  qrSize: number,
  canvasWidth: number,
  canvasHeight: number,
  baseConfig: QrPlacementConfig,
): QrPlacementConfig => {
  const ref = QR_PLACEMENT_REFERENCE_SIZE;
  return {
    ...baseConfig,
    qrBoxPositionX: Math.round((left / canvasWidth) * ref),
    qrBoxPositionY: Math.round((top / canvasHeight) * ref),
    qrBoxWidth: Math.round((qrSize / canvasWidth) * ref),
    qrBoxHeight: Math.round((qrSize / canvasWidth) * ref),
  };
};
