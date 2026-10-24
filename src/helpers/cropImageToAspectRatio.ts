import { Platform } from 'react-native';
import ImageResizer from 'react-native-image-resizer';

export type AspectRatioString = `${number}:${number}` | string;

export type CroppedImageFile = {
  uri: string;
  type: string;
  name: string;
  fileSize?: number;
  path?: string;
};

const parseAspectRatio = (ratio: AspectRatioString): { width: number; height: number } => {
  const [wRaw, hRaw] = String(ratio).split(':');
  const w = Number(wRaw);
  const h = Number(hRaw);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return { width: 1, height: 1 };
  }
  return { width: w, height: h };
};

const normalizeSourceUri = (uri: string) => {
  if (!uri) return uri;
  if (uri.startsWith('content://') || uri.startsWith('file://') || /^https?:\/\//i.test(uri)) {
    return uri;
  }
  if (uri.startsWith('/')) {
    return Platform.OS === 'android' ? `file://${uri}` : uri;
  }
  return uri;
};

const toFileUri = (path: string) => {
  if (path.startsWith('file://') || path.startsWith('content://')) {
    return path;
  }
  return Platform.OS === 'android' ? `file://${path}` : path;
};

/**
 * Center-crops and resizes a local image to match template aspect ratio (cover mode).
 */
export const cropImageToAspectRatio = async (
  uri: string,
  aspectRatio: AspectRatioString,
  maxEdge = 1280,
  fallbackName = 'cropped-image.jpg',
): Promise<CroppedImageFile> => {
  const { width: aspectW, height: aspectH } = parseAspectRatio(aspectRatio);
  const targetWidth = aspectW >= aspectH ? maxEdge : Math.round((maxEdge * aspectW) / aspectH);
  const targetHeight = aspectH >= aspectW ? maxEdge : Math.round((maxEdge * aspectH) / aspectW);

  const resized = await ImageResizer.createResizedImage(
    normalizeSourceUri(uri),
    targetWidth,
    targetHeight,
    'JPEG',
    78,
    0,
    undefined,
    false,
    { mode: 'cover' },
  );

  return {
    uri: toFileUri(resized.uri),
    path: resized.path,
    type: 'image/jpeg',
    name: fallbackName,
    fileSize: resized.size,
  };
};
