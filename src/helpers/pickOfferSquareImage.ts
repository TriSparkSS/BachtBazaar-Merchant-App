import { Image, Platform } from 'react-native';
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

  const rawPath = picked.path;
  const width = picked.width || 0;
  const height = picked.height || 0;
  const dimensions =
    width > 0 && height > 0 ? { width, height } : await getImageDimensions(normalizeFileUri(rawPath));

  let cropped: CroppedImageFile;
  if (isNearlySquare(dimensions.width, dimensions.height)) {
    cropped = await cropImageToAspectRatio(
      rawPath,
      MERCHANT_TEMPLATE_ASPECT_OFFER,
      OFFER_IMAGE_CROP_MAX_EDGE,
      fallbackName,
    );
  } else {
    try {
      cropped = await openRequiredSquareCropper(rawPath, fallbackName);
    } catch (error) {
      if (isPickerCancelled(error)) {
        throw new OfferImagePickCancelledError();
      }
      throw error;
    }
  }

  const compressed = await compressImageIfNeeded(cropped, fallbackName);
  return {
    ...cropped,
    uri: compressed.uri,
    path: compressed.path || cropped.path,
    type: compressed.type || cropped.type,
    name: compressed.name || cropped.name,
    fileSize: compressed.fileSize ?? compressed.size ?? cropped.fileSize,
  };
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
