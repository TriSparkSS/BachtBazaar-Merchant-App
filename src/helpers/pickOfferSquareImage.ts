import { Image, Platform } from 'react-native';
import RNFetchBlob from 'react-native-blob-util';
import ImageCropPicker, { Image as PickerImage } from 'react-native-image-crop-picker';
import { cropImageToAspectRatio, CroppedImageFile } from './cropImageToAspectRatio';
import { compressImageIfNeeded, requestAndroidCameraPermission } from './imageCompression';
import { MERCHANT_TEMPLATE_ASPECT_OFFER } from '../services/merchantApi';

export const OFFER_IMAGE_CROP_MAX_EDGE = 1280;
/** Within ~1.5% of square we auto-center-crop without opening the crop UI. */
const SQUARE_RATIO_TOLERANCE = 0.015;

export class OfferImagePickCancelledError extends Error {
  constructor() {
    super('Offer image pick cancelled');
    this.name = 'OfferImagePickCancelledError';
  }
}

const isPickerCancelled = (error: unknown): boolean =>
  (error as { code?: string })?.code === 'E_PICKER_CANCELLED';

const normalizeFileUri = (path: string): string => {
  if (!path) {
    return path;
  }
  if (path.startsWith('file://') || path.startsWith('content://')) {
    return path;
  }
  return Platform.OS === 'android' ? `file://${path}` : path;
};

const getImageDimensions = (uri: string): Promise<{ width: number; height: number }> =>
  new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });

const isNearlySquare = (width: number, height: number): boolean => {
  if (width <= 0 || height <= 0) {
    return false;
  }
  const ratio = width / height;
  return Math.abs(ratio - 1) <= SQUARE_RATIO_TOLERANCE;
};

const pickerImageToFile = (image: PickerImage, fallbackName: string): CroppedImageFile => ({
  uri: normalizeFileUri(image.path),
  path: image.path,
  type: image.mime || 'image/jpeg',
  name: fallbackName,
  fileSize: image.size,
});

const pickRawImage = async (source: 'camera' | 'gallery'): Promise<PickerImage> => {
  const base = {
    mediaType: 'photo' as const,
    compressImageQuality: 0.92,
    forceJpg: true,
    includeExif: false,
  };

  if (source === 'camera') {
    const allowed = await requestAndroidCameraPermission();
    if (!allowed) {
      throw new OfferImagePickCancelledError();
    }
    return ImageCropPicker.openCamera({
      ...base,
      cropping: false,
    });
  }

  return ImageCropPicker.openPicker({
    ...base,
    cropping: false,
  });
};

const openRequiredSquareCropper = async (path: string, fallbackName: string): Promise<CroppedImageFile> => {
  const cropped = await ImageCropPicker.openCropper({
    path,
    width: OFFER_IMAGE_CROP_MAX_EDGE,
    height: OFFER_IMAGE_CROP_MAX_EDGE,
    cropping: true,
    freeStyleCropEnabled: false,
    compressImageQuality: 0.85,
    forceJpg: true,
    cropperToolbarTitle: 'Crop offer image (1:1)',
    cropperChooseText: 'Use photo',
    cropperCancelText: 'Cancel',
  });
  return pickerImageToFile(cropped, fallbackName);
};

const toLocalImageUri = async (uri: string) => {
  if (!/^https?:\/\//i.test(uri)) {
    return normalizeFileUri(uri);
  }
  const downloaded = await RNFetchBlob.config({ fileCache: true, appendExt: 'jpg' }).fetch('GET', uri);
  return normalizeFileUri(downloaded.path());
};

/** A unique file per crop so the next product does not reuse the previous cropper result. */
const prepareCropSource = async (uri: string) => {
  const localUri = await toLocalImageUri(uri);
  const stripped = localUri.replace(/^file:\/\//, '');
  if (!stripped || stripped.startsWith('content://') || /^https?:\/\//i.test(stripped)) {
    return localUri;
  }
  try {
    const dest = `${RNFetchBlob.fs.dirs.CacheDir}/offer-crop-${Date.now()}-${Math.floor(Math.random() * 1e6)}.jpg`;
    await RNFetchBlob.fs.cp(stripped, dest);
    return normalizeFileUri(dest);
  } catch {
    return localUri;
  }
};

const waitForNextCropper = () => new Promise((resolve) => setTimeout(resolve, 400));

const finishSquareFile = async (file: CroppedImageFile, fallbackName: string) => {
  const compressed = await compressImageIfNeeded(file, fallbackName);
  return {
    ...file,
    uri: compressed.uri,
    path: compressed.path || file.path,
    type: compressed.type || file.type,
    name: compressed.name || file.name,
    fileSize: compressed.fileSize ?? compressed.size ?? file.fileSize,
  };
};

const cropperPathVariants = (uri: string): string[] => {
  const stripped = uri.replace(/^file:\/\//, '');
  const withScheme =
    stripped.startsWith('content://') || /^https?:\/\//i.test(stripped) ? stripped : `file://${stripped}`;
  return Array.from(new Set([stripped, withScheme, uri].filter(Boolean)));
};

/**
 * Makes an existing photo 1:1.
 * Square photos are resized without the crop screen.
 * Any other photo opens the 1:1 cropper. Cancel returns null.
 */
export const squareOfferImageFromUri = async (
  uri: string,
  fallbackName = 'offer-image.jpg',
): Promise<CroppedImageFile | null> => {
  if (!uri) return null;
  const localUri = await prepareCropSource(uri);
  let nearlySquare = false;
  try {
    const dimensions = await getImageDimensions(localUri);
    nearlySquare = isNearlySquare(dimensions.width, dimensions.height);
  } catch {
    nearlySquare = false;
  }
  if (nearlySquare) {
    const cropped = await cropImageToAspectRatio(
      localUri,
      MERCHANT_TEMPLATE_ASPECT_OFFER,
      OFFER_IMAGE_CROP_MAX_EDGE,
      fallbackName,
    );
    return finishSquareFile(cropped, fallbackName);
  }
  let lastError: unknown;
  for (const path of cropperPathVariants(localUri)) {
    try {
      const cropped = await openRequiredSquareCropper(path, fallbackName);
      const file = await finishSquareFile(cropped, fallbackName);
      await waitForNextCropper();
      return file;
    } catch (error) {
      if (isPickerCancelled(error)) {
        await waitForNextCropper();
        return null;
      }
      lastError = error;
    }
  }
  throw lastError ?? new Error('Unable to open the photo cropper.');
};

/**
 * Picks an offer image from camera or gallery.
 * - Already square: auto center-crops to 1:1.
 * - Not square: opens crop UI (1:1 locked); user must confirm or cancel.
 */
export const pickOfferSquareImage = async (
  source: 'camera' | 'gallery',
  fallbackName = 'offer-banner.jpg',
): Promise<CroppedImageFile> => {
  let picked: PickerImage;
  try {
    picked = await pickRawImage(source);
  } catch (error) {
    if (isPickerCancelled(error)) {
      throw new OfferImagePickCancelledError();
    }
    throw error;
  }

  const prepared = await squareOfferImageFromUri(normalizeFileUri(picked.path), fallbackName);
  if (!prepared) {
    throw new OfferImagePickCancelledError();
  }
  return prepared;
};

/** Alert action helper — returns null when user cancels. */
export const pickOfferSquareImageOrNull = async (
  source: 'camera' | 'gallery',
  fallbackName = 'offer-banner.jpg',
): Promise<CroppedImageFile | null> => {
  try {
    return await pickOfferSquareImage(source, fallbackName);
  } catch (error) {
    if (error instanceof OfferImagePickCancelledError) {
      return null;
    }
    throw error;
  }
};
