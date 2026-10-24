import { PermissionsAndroid, Platform } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import ImageResizer from 'react-native-image-resizer';
import { createFilePart } from '../services/apiClient';
import { getFileSizeBytes, isImageFile, ONE_MB_IN_BYTES } from './fileValidation';

export type CompressedImageFile = {
  uri: string;
  type: string;
  name: string;
  fileSize?: number;
  size?: number;
  path?: string;
};

const COMPRESS_STEPS = [
  { size: 1600, quality: 78 },
  { size: 1280, quality: 70 },
  { size: 1024, quality: 62 },
  { size: 900, quality: 54 },
  { size: 800, quality: 48 },
  { size: 720, quality: 42 },
  { size: 640, quality: 36 },
  { size: 512, quality: 30 },
];

const normalizeLocalImageUri = (uri: string): string => {
  if (!uri) return uri;
  if (uri.startsWith('content://') || uri.startsWith('file://') || /^https?:\/\//i.test(uri)) {
    return uri;
  }
  if (uri.startsWith('/')) {
    return Platform.OS === 'android' ? `file://${uri}` : uri;
  }
  return uri;
};

const resizeLocalImage = async (
  uri: string,
  maxWidth: number,
  maxHeight: number,
  quality: number,
  mode: 'contain' | 'cover' | 'stretch' = 'contain',
) => {
  const resized = await ImageResizer.createResizedImage(
    normalizeLocalImageUri(uri),
    maxWidth,
    maxHeight,
    'JPEG',
    quality,
    0,
    undefined,
    false,
    { mode },
  );
  return {
    uri: normalizeLocalImageUri(resized.uri),
    path: resized.path,
    size: resized.size,
    name: resized.name,
  };
};

/** Compress local images until they are under 1MB for multipart upload. */
export const compressImageIfNeeded = async (file: any, fallbackName: string) => {
  if (!file?.uri) {
    return file;
  }

  const isRemoteFile = /^https?:\/\//i.test(file.uri);
  if (!isImageFile(file) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(String(file.uri))) {
    return file;
  }
  if (isRemoteFile) {
    return file;
  }

  try {
    let currentUri = file.uri;
    let resized = {
      uri: normalizeLocalImageUri(currentUri),
      path: file.path,
      size: file.size ?? file.fileSize,
      name: file.name || fallbackName,
    };

    for (const step of COMPRESS_STEPS) {
      resized = await resizeLocalImage(currentUri, step.size, step.size, step.quality, 'contain');
      currentUri = resized.uri;
      const sizeBytes = getFileSizeBytes({ fileSize: resized.size, size: resized.size });
      if (sizeBytes == null || sizeBytes <= ONE_MB_IN_BYTES) {
        break;
      }
    }

    return {
      ...file,
      uri: resized.uri,
      path: resized.path,
      size: resized.size,
      fileSize: resized.size,
      name: file?.name || resized.name || fallbackName,
      type: 'image/jpeg',
    };
  } catch {
    return {
      ...file,
      uri: normalizeLocalImageUri(file.uri),
      name: file?.name || fallbackName,
      type: file?.type || 'image/jpeg',
    };
  }
};

export const requestAndroidCameraPermission = async () => {
  if (Platform.OS !== 'android') {
    return true;
  }
  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
    title: 'Camera permission',
    message: 'Allow camera access to take photos.',
    buttonPositive: 'Allow',
    buttonNegative: 'Cancel',
  });
  return granted === PermissionsAndroid.RESULTS.GRANTED;
};

const requestAndroidGalleryPermission = async () => {
  if (Platform.OS !== 'android' || Platform.Version >= 33) {
    return true;
  }
  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE, {
    title: 'Photos permission',
    message: 'Allow access to choose a photo from your gallery.',
    buttonPositive: 'Allow',
    buttonNegative: 'Cancel',
  });
  return granted === PermissionsAndroid.RESULTS.GRANTED;
};

export const pickCompressedImage = async (
  source: 'camera' | 'gallery',
  fallbackName = 'image.jpg',
): Promise<CompressedImageFile | null> => {
  if (source === 'camera') {
    const allowed = await requestAndroidCameraPermission();
    if (!allowed) {
      return null;
    }
  } else {
    const allowed = await requestAndroidGalleryPermission();
    if (!allowed) {
      return null;
    }
  }
  const pickerFn = source === 'camera' ? launchCamera : launchImageLibrary;
  const result = await pickerFn({
    mediaType: 'photo',
    selectionLimit: 1,
    quality: 0.9,
    includeBase64: false,
    saveToPhotos: false,
  });
  if (result.didCancel) {
    return null;
  }
  const asset = result.assets?.[0];
  if (!asset?.uri) {
    return null;
  }
  return compressImageIfNeeded(
    {
      uri: asset.uri,
      type: asset.type || 'image/jpeg',
      name: asset.fileName || fallbackName,
      fileSize: asset.fileSize,
    },
    fallbackName,
  );
};

export const preparePickedFileUnderOneMb = async (file: any, fallbackName: string) => {
  if (!file?.uri) {
    return file;
  }
  const type = String(file?.type || '').toLowerCase();
  const name = String(file?.name || file?.fileName || '').toLowerCase();
  const isPdf = type.includes('pdf') || name.endsWith('.pdf');
  if (isPdf) {
    return file;
  }
  if (!isImageFile(file) && type && !type.startsWith('image/')) {
    return file;
  }
  return compressImageIfNeeded({ ...file, type: file?.type || 'image/jpeg' }, fallbackName);
};

export const compressPickedImageAssets = async (
  assets: Array<{ uri?: string; type?: string; fileName?: string; fileSize?: number }>,
  fallbackPrefix = 'image',
) => {
  const files: CompressedImageFile[] = [];
  for (let index = 0; index < assets.length; index += 1) {
    const asset = assets[index];
    if (!asset?.uri) {
      continue;
    }
    const compressed = await compressImageIfNeeded(
      {
        uri: asset.uri,
        type: asset.type || 'image/jpeg',
        name: asset.fileName || `${fallbackPrefix}-${Date.now()}-${index}.jpg`,
        fileSize: asset.fileSize,
      },
      `${fallbackPrefix}-${Date.now()}-${index}.jpg`,
    );
    if (compressed?.uri) {
      files.push(compressed);
    }
  }
  return files;
};

const toFilePayload = (input: string | { uri?: string; type?: string; name?: string }, fallbackName: string) => {
  if (typeof input === 'string') {
    return { uri: input, type: 'image/jpeg', name: fallbackName };
  }
  return {
    uri: input?.uri,
    type: input?.type || 'image/jpeg',
    name: input?.name || fallbackName,
  };
};

/** Compress local images, then append to multipart FormData (skips remote http URLs as text). */
export const appendCompressedImageField = async (
  formData: FormData,
  key: string,
  input: string | { uri?: string; type?: string; name?: string } | null | undefined,
  fallbackName: string,
) => {
  if (!input) {
    return;
  }

  const file = toFilePayload(input, fallbackName);
  if (!file.uri) {
    return;
  }

  if (/^https?:\/\//i.test(file.uri)) {
    formData.append(key, file.uri);
    return;
  }

  const compressed = await compressImageIfNeeded(file, fallbackName);
  const part = createFilePart(compressed, fallbackName);
  if (!part.uri) {
    throw new Error('Offer image file is missing. Please pick the image again and retry.');
  }
  formData.append(key, part as any);
};

export const appendCompressedImageArrayField = async (
  formData: FormData,
  key: string,
  images: Array<string | { uri?: string; type?: string; name?: string }>,
) => {
  for (let index = 0; index < images.length; index += 1) {
    const image = images[index];
    if (!image) {
      continue;
    }
    await appendCompressedImageField(formData, key, image, `${key}-${Date.now()}-${index}.jpg`);
  }
};
