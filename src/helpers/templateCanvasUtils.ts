import { Image } from 'react-native';

export type ImageOrientation = 'portrait' | 'landscape' | 'square';

export type CanvasSize = {
  width: number;
  height: number;
  orientation: ImageOrientation;
};

export const getImageDimensions = (
  uri: string,
): Promise<{ width: number; height: number }> =>
  new Promise((resolve) => {
    if (!uri) {
      resolve({ width: 0, height: 0 });
      return;
    }
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => resolve({ width: 0, height: 0 }),
    );
  });

export const getImageOrientation = (
  imageWidth: number,
  imageHeight: number,
): ImageOrientation => {
  if (!imageWidth || !imageHeight) return 'landscape';
  const aspect = imageWidth / imageHeight;
  if (aspect < 0.95) return 'portrait';
  if (aspect > 1.05) return 'landscape';
  return 'square';
};

/** Fit image aspect ratio inside max bounds — full image visible, no crop. */
export const computeCanvasSize = (
  imageWidth: number,
  imageHeight: number,
  maxWidth: number,
  maxHeight: number,
): CanvasSize => {
  const orientation = getImageOrientation(imageWidth, imageHeight);

  if (!imageWidth || !imageHeight) {
    return {
      width: maxWidth,
      height: Math.round(maxWidth * 0.56),
      orientation: 'landscape',
    };
  }

  const aspect = imageWidth / imageHeight;
  let width = maxWidth;
  let height = width / aspect;

  if (height > maxHeight) {
    height = maxHeight;
    width = height * aspect;
  }

  return {
    width: Math.round(width),
    height: Math.round(height),
    orientation,
  };
};

/** Thumbnail sizing for template picker cards. */
export const computeThumbnailSize = (
  imageWidth: number,
  imageHeight: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } => {
  const { width, height } = computeCanvasSize(
    imageWidth,
    imageHeight,
    maxWidth,
    maxHeight,
  );
  return { width, height };
};
