/** Minimum quiet zone (modules) — required for reliable camera scanning. */
export const QR_SCAN_QUIET_ZONE = 4;

/** Minimum QR side length on canvas (px). */
export const QR_SCAN_MIN_SIZE = 100;

/** Default QR as a fraction of the shorter canvas edge. */
export const QR_SCAN_DEFAULT_RATIO = 0.34;

/** Max QR size slider cap as a fraction of the shorter canvas edge. */
export const QR_SCAN_MAX_RATIO = 0.5;

export const computeRecommendedQrSize = (canvasWidth: number, canvasHeight: number) => {
  const shorter = Math.min(canvasWidth, canvasHeight);
  const target = Math.round(shorter * QR_SCAN_DEFAULT_RATIO);
  return Math.max(QR_SCAN_MIN_SIZE, Math.min(target, Math.round(shorter * QR_SCAN_MAX_RATIO)));
};

export const computeQrSliderMax = (canvasWidth: number, canvasHeight: number) =>
  Math.round(Math.min(canvasWidth, canvasHeight) * QR_SCAN_MAX_RATIO);

export const computeQrRenderSize = (layerSize: number) =>
  Math.max(QR_SCAN_MIN_SIZE, Math.round(layerSize));

/** Error correction: compact payloads scan better with M (less dense modules). */
export const QR_DISPLAY_ERROR_CORRECTION = 'M' as const;

/** Scale factor for PNG export so downloaded posters stay scannable. */
export const QR_EXPORT_CAPTURE_SCALE = 2;
