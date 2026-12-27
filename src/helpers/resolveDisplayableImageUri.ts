import { Image, Platform } from 'react-native';
import RNFetchBlob from 'react-native-blob-util';
import ImageResizer from 'react-native-image-resizer';
import { toAbsoluteMediaUrl } from './mediaUrl';
import { TRUSTED_MEDIA_HOSTS } from '../config/env';

const uriCache = new Map<string, string>();

const toFileUri = (path: string) => {
  if (path.startsWith('file://')) return path;
  return Platform.OS === 'android' ? `file://${path}` : path;
};

const needsRasterConversion = (uri: string) => /\.(avif|webp)$/i.test(uri.split('?')[0]);

const normalizeHttps = (uri: string) => uri.replace(/^http:\/\//i, 'https://');

/**
 * React Native Image cannot render AVIF/WebP on many devices. For our CDN uploads,
 * serve a JPEG through a public rasterizer proxy (only trusted hosts).
 */
export const buildRasterDisplayUrl = (rawUri: string): string => {
  const absolute = normalizeHttps(toAbsoluteMediaUrl(rawUri));
  if (!absolute) return '';

  if (/^(file:|content:|data:)/i.test(absolute)) {
    return absolute;
  }

  if (!needsRasterConversion(absolute)) {
    return absolute;
  }

  try {
    const { hostname } = new URL(absolute);
    if (!TRUSTED_MEDIA_HOSTS.has(hostname)) {
      return absolute;
    }
  } catch {
    return absolute;
  }

  return `https://wsrv.nl/?url=${encodeURIComponent(absolute)}&output=jpg&q=88`;
};

const convertLocalImageToJpeg = async (uri: string): Promise<string> => {
  const extensionMatch = uri.split('?')[0].match(/\.([a-z0-9]+)$/i);
  const extension = extensionMatch?.[1]?.toLowerCase() || 'img';
  const localPath = `${RNFetchBlob.fs.dirs.CacheDir}/display_${Date.now()}.${extension}`;
  const sourcePath = uri.replace(/^file:\/\//i, '');

  let inputPath = sourcePath;
  if (/^https?:\/\//i.test(uri)) {
    const response = await RNFetchBlob.config({ path: localPath, fileCache: true }).fetch('GET', uri);
    inputPath = response.path();
  }

  const resized = await ImageResizer.createResizedImage(
    toFileUri(inputPath),
    1600,
    1600,
    'JPEG',
    90,
    0,
    undefined,
    false,
    { mode: 'contain' },
  );

  return resized.uri;
};

export const resolveDisplayableImageUri = async (uri: string): Promise<string> => {
  if (!uri) return '';

  const cached = uriCache.get(uri);
  if (cached) return cached;

  if (/^(file:|content:)/i.test(uri)) {
    if (needsRasterConversion(uri)) {
      try {
        const converted = await convertLocalImageToJpeg(uri);
        uriCache.set(uri, converted);
        return converted;
      } catch {
        uriCache.set(uri, uri);
        return uri;
      }
    }
    uriCache.set(uri, uri);
    return uri;
  }

  const absolute = normalizeHttps(toAbsoluteMediaUrl(uri));
  const displayUrl = buildRasterDisplayUrl(absolute || uri);

  if (!needsRasterConversion(absolute || uri)) {
    uriCache.set(uri, displayUrl);
    return displayUrl;
  }

  try {
    await new Promise<void>((resolve, reject) => {
      Image.getSize(displayUrl, () => resolve(), reject);
    });
    uriCache.set(uri, displayUrl);
    return displayUrl;
  } catch {
    try {
      const converted = await convertLocalImageToJpeg(absolute || uri);
      uriCache.set(uri, converted);
      return converted;
    } catch {
      uriCache.set(uri, displayUrl);
      return displayUrl;
    }
  }
};
